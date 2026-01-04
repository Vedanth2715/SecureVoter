import React, { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './FaceCapture.css';

/**
 * FaceCapture Component - Phone camera-like interface for face capture
 * Features:
 * - Real-time face detection with visual feedback
 * - Face quality analysis and positioning guide
 * - Camera controls similar to phone camera
 * - Proper error handling and loading states
 * - Accessibility features
 */
const FaceCapture = ({ 
  onCapture, 
  onError, 
  autoCapture = false, 
  captureDelay = 3,
  showPreview = true,
  className = '',
  ...props 
}) => {
  // Camera and capture state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [showCapturedPreview, setShowCapturedPreview] = useState(false);
  
  // Face detection state
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceQuality, setFaceQuality] = useState(null);
  const [facePosition, setFacePosition] = useState(null);
  const [detectionActive, setDetectionActive] = useState(false);
  
  // UI state
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [cameraPermission, setCameraPermission] = useState('prompt'); // 'prompt', 'granted', 'denied'
  
  // Refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const detectionIntervalRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const isMountedRef = useRef(true);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  // Start face detection when camera becomes active
  useEffect(() => {
    if (cameraActive && cameraReady && !detectionActive) {
      // Start face detection after a short delay to ensure video is ready
      const timer = setTimeout(() => {
        if (isMountedRef.current && cameraActive && cameraReady) {
          setDetectionActive(true);
          startFaceDetectionInterval();
        }
      }, 500);
      
      return () => clearTimeout(timer);
    }
  }, [cameraActive, cameraReady, detectionActive]);
  
  const clearIntervals = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const startFaceDetectionInterval = useCallback(() => {
    // Comprehensive check to prevent multiple intervals
    if (detectionIntervalRef.current) {
      console.warn('Face detection interval already running');
      return;
    }
    
    console.log('Starting face detection interval');
    detectionIntervalRef.current = setInterval(async () => {
      // Enhanced safety checks
      if (!isMountedRef.current || !cameraActive || !videoRef.current || !canvasRef.current || loading) {
        return;
      }
      
      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        
        if (!video || !canvas || video.readyState < 2) return;
        if (!video.videoWidth || !video.videoHeight) return;
        
        // Validate video dimensions before capture
        if (!video.videoWidth || !video.videoHeight || video.videoWidth < 50 || video.videoHeight < 50) {
          return;
        }
        
        // Capture current frame with validation
        const context = canvas.getContext('2d');
        const width = Math.max(video.videoWidth, 200);
        const height = Math.max(video.videoHeight, 200);
        canvas.width = width;
        canvas.height = height;
        
        // Clear canvas and draw frame
        context.clearRect(0, 0, width, height);
        context.drawImage(video, 0, 0, width, height);
        
        // Validate canvas has image data
        const imageDataArray = context.getImageData(0, 0, width, height);
        if (imageDataArray.data.every(pixel => pixel === 0)) {
          return; // Skip if canvas is empty
        }
        
        const imageData = canvas.toDataURL('image/jpeg', 0.8);
        
        // Call face detection API
        const response = await axios.post(
          API_CONFIG.getUrl('/api/biometric/detect-faces'),
          { imageData },
          {
            ...API_CONFIG.getAuthConfig(),
            timeout: 5000
          }
        );
        
        if (response.data.success) {
          const { face_count, face_detected, quality_analysis } = response.data;
          
          setFaceDetected(face_detected);
          setFaceQuality(quality_analysis);
          
          if (face_detected && quality_analysis?.face_bounds) {
            setFacePosition(quality_analysis.face_bounds);
          } else {
            setFacePosition(null);
          }
          
          // Auto capture if enabled and quality is good
          if (autoCapture && face_detected && quality_analysis?.score >= 0.8 && !isCapturing) {
            startAutoCapture();
          }
        }
      } catch (error) {
        if (error.code !== 'ECONNABORTED') {
          console.warn('Face detection error:', error);
        }
      }
    }, 1000);
  }, [cameraActive, autoCapture, isCapturing]);

  const startAutoCapture = useCallback(() => {
    // Prevent multiple concurrent captures with comprehensive checks
    if (isCapturing || countdownIntervalRef.current || loading || !isMountedRef.current) {
      console.warn('Auto capture already in progress or component unmounted, skipping');
      return;
    }
    
    console.log('Starting auto capture countdown');
    setIsCapturing(true);
    setCountdown(captureDelay);
    
    // Use a local countdown variable to avoid state race conditions
    let currentCountdown = captureDelay;
    let intervalCleared = false;
    
    const clearCountdownInterval = () => {
      if (!intervalCleared && countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
        intervalCleared = true;
      }
    };
    
    countdownIntervalRef.current = setInterval(() => {
      // Double-check if interval was already cleared
      if (intervalCleared || !isMountedRef.current) {
        clearCountdownInterval();
        return;
      }
      
      currentCountdown--;
      
      // Check if component is still mounted before updating state
      if (!isMountedRef.current) {
        clearCountdownInterval();
        return;
      }
      
      setCountdown(currentCountdown);
      
      if (currentCountdown <= 0) {
        // Clear interval first to prevent race condition
        clearCountdownInterval();
        
        // Only capture if still mounted and not already loading
        if (isMountedRef.current && !loading) {
          // Use setTimeout to prevent blocking the interval cleanup
          setTimeout(() => {
            if (isMountedRef.current && !loading) {
              capturePhoto();
            } else {
              console.warn('Capture cancelled - component state changed');
              setIsCapturing(false);
            }
          }, 0);
        } else {
          console.warn('Capture cancelled - component unmounted or already loading');
          setIsCapturing(false);
        }
      }
    }, 1000);
  }, [captureDelay, isCapturing, loading]);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) {
      setError('Camera not ready for capture');
      return;
    }
    
    try {
      setLoading(true);
      setIsCapturing(false);
      clearIntervals();
      
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      // Ensure we have valid video dimensions
      if (!video.videoWidth || !video.videoHeight || video.videoWidth < 50 || video.videoHeight < 50) {
        throw new Error('Video dimensions are invalid. Please restart the camera.');
      }
      
      // Capture high quality image with minimum dimensions
      const width = Math.max(video.videoWidth, 200);
      const height = Math.max(video.videoHeight, 200);
      canvas.width = width;
      canvas.height = height;
      
      // Clear canvas and draw frame
      context.clearRect(0, 0, width, height);
      context.drawImage(video, 0, 0, width, height);
      
      // Validate canvas has actual image data
      const imageDataArray = context.getImageData(0, 0, width, height);
      if (imageDataArray.data.every(pixel => pixel === 0)) {
        throw new Error('Captured image is empty. Please ensure camera is working.');
      }
      
      const imageData = canvas.toDataURL('image/jpeg', 0.95);
      
      setCapturedImage(imageData);
      
      if (showPreview) {
        setShowCapturedPreview(true);
      }
      
      // Call the onCapture callback with the captured image
      if (onCapture) {
        onCapture({
          imageData: imageData,
          timestamp: new Date().toISOString(),
          quality: faceQuality,
          dimensions: {
            width: video.videoWidth,
            height: video.videoHeight
          }
        });
      }
      
      console.log('Photo captured successfully');
      
    } catch (error) {
      console.error('Photo capture error:', error);
      const errorMessage = 'Failed to capture photo. Please try again.';
      setError(errorMessage);
      if (onError) {
        onError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  }, [onCapture, onError, faceQuality, showPreview, clearIntervals]);
  
  const startCamera = useCallback(async () => {
    try {
      setError('');
      setLoading(true);
      setCameraPermission('prompt');
      
      console.log('Requesting camera access...');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          facingMode: 'user',
          frameRate: { ideal: 30, min: 15 }
        },
        audio: false
      });
      
      if (!isMountedRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      
      streamRef.current = stream;
      setCameraPermission('granted');
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        // Wait for video to be ready
        const onVideoReady = () => {
          if (!isMountedRef.current) return;
          setCameraActive(true);
          setCameraReady(true);
          console.log('Camera ready - starting face detection');
        };
        
        videoRef.current.onloadedmetadata = onVideoReady;
        
        // Fallback if metadata doesn't load
        setTimeout(() => {
          if (!cameraReady && videoRef.current && videoRef.current.videoWidth > 0) {
            onVideoReady();
          }
        }, 2000);
        
        // Start video playback
        try {
          await videoRef.current.play();
        } catch (playError) {
          console.warn('Video autoplay blocked, user interaction required');
        }
      }
      
    } catch (err) {
      console.error('Camera access error:', err);
      setCameraPermission('denied');
      
      let errorMessage = 'Unable to access camera. ';
      
      switch (err.name) {
        case 'NotAllowedError':
          errorMessage += 'Please allow camera access in your browser settings and refresh the page.';
          break;
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          errorMessage += 'No camera device found. Please ensure a camera is connected.';
          break;
        case 'NotReadableError':
        case 'TrackStartError':
          errorMessage += 'Camera is being used by another application. Please close other camera apps.';
          break;
        case 'OverconstrainedError':
          errorMessage += 'Camera does not support the required resolution. Trying with lower quality...';
          // Try with lower constraints
          setTimeout(() => startCameraLowRes(), 1000);
          return;
        default:
          errorMessage += 'Please check your camera permissions and try again.';
      }
      
      setError(errorMessage);
      if (onError) {
        onError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  }, [onError, cameraReady]);

  const startCameraLowRes = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      
      if (videoRef.current && isMountedRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraActive(true);
        setCameraReady(true);
      }
    } catch (fallbackError) {
      setError('Camera initialization failed. Please try refreshing the page.');
      if (onError) {
        onError('Camera initialization failed');
      }
    }
  }, [onError]);
  
  const stopCamera = useCallback(() => {
    clearIntervals();
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setCameraActive(false);
    setCameraReady(false);
    setDetectionActive(false);
    setFaceDetected(false);
    setFaceQuality(null);
    setFacePosition(null);
  }, [clearIntervals]);

  const retakePhoto = useCallback(() => {
    setCapturedImage(null);
    setShowCapturedPreview(false);
    setError('');
    
    if (cameraActive) {
      startFaceDetectionInterval();
    } else {
      startCamera();
    }
  }, [cameraActive, startCamera, startFaceDetectionInterval]);
  
  // Handle manual capture button
  const handleManualCapture = useCallback(() => {
    if (!faceDetected) {
      setError('Please position your face clearly in the camera view before capturing.');
      return;
    }
    
    if (faceQuality?.score < 0.6) {
      setError('Face quality is too low. Please follow the positioning recommendations.');
      return;
    }
    
    capturePhoto();
  }, [faceDetected, faceQuality, capturePhoto]);
  
  // Get face detection overlay style
  const getFaceOverlayStyle = useCallback(() => {
    if (!facePosition || !videoRef.current) return {};
    
    const video = videoRef.current;
    const videoRect = video.getBoundingClientRect();
    
    // Calculate scale factors
    const scaleX = videoRect.width / video.videoWidth;
    const scaleY = videoRect.height / video.videoHeight;
    
    return {
      position: 'absolute',
      left: `${facePosition.x * scaleX}px`,
      top: `${facePosition.y * scaleY}px`,
      width: `${facePosition.width * scaleX}px`,
      height: `${facePosition.height * scaleY}px`,
      border: `3px solid ${faceDetected ? '#4CAF50' : '#FF5722'}`,
      borderRadius: '8px',
      pointerEvents: 'none',
      transition: 'all 0.3s ease'
    };
  }, [facePosition, faceDetected]);
  
  return (
    <div className={`face-capture-container ${className}`} {...props}>
      {/* Debug Information */}
      {process.env.NODE_ENV === 'development' && (
        <div style={{ 
          background: '#f0f0f0', 
          padding: '10px', 
          fontSize: '12px', 
          borderBottom: '1px solid #ccc' 
        }}>
          <strong>Debug Info:</strong><br/>
          Camera Active: {cameraActive ? 'Yes' : 'No'}<br/>
          Camera Ready: {cameraReady ? 'Yes' : 'No'}<br/>
          Loading: {loading ? 'Yes' : 'No'}<br/>
          Permission: {cameraPermission}<br/>
          Face Detected: {faceDetected ? 'Yes' : 'No'}<br/>
          Video Width: {videoRef.current?.videoWidth || 'N/A'}<br/>
          Video Height: {videoRef.current?.videoHeight || 'N/A'}
        </div>
      )}
      
      {/* Camera View */}
      <div className="camera-viewport">
        {!cameraActive ? (
          <div className="camera-placeholder">
            <div className="placeholder-content">
              <div className="camera-icon">📷</div>
              <h3>Camera Access Required</h3>
              <p>
                {cameraPermission === 'denied' 
                  ? 'Camera access was denied. Please enable camera permissions in your browser settings.'
                  : 'Click "Start Camera" to begin face capture'
                }
              </p>
              <button 
                onClick={startCamera} 
                disabled={loading || cameraPermission === 'denied'}
                className="start-camera-button"
              >
                {loading ? '🔄 Initializing...' : '📷 Start Camera'}
              </button>
            </div>
          </div>
        ) : (
          <div className="camera-view">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="camera-video"
              style={{ 
                width: '100%', 
                height: '100%', 
                objectFit: 'cover',
                transform: 'scaleX(-1)',
                display: 'block',
                backgroundColor: '#000'
              }}
            />
            
            {/* Real-time Face Detection Indicator - Center Circle */}
            <div className="face-detection-indicator">
              <div className={`face-indicator-circle ${
                faceDetected && faceQuality?.score >= 0.6 ? 'face-detected-good' : 
                faceDetected ? 'face-detected-fair' : 'no-face-detected'
              }`}>
                <div className="indicator-inner">
                  {faceDetected && faceQuality?.score >= 0.6 ? (
                    <>
                      <div className="indicator-icon">✓</div>
                      <div className="indicator-text">Ready</div>
                    </>
                  ) : faceDetected ? (
                    <>
                      <div className="indicator-icon">⚠</div>
                      <div className="indicator-text">Adjust</div>
                    </>
                  ) : (
                    <>
                      <div className="indicator-icon">👤</div>
                      <div className="indicator-text">Position Face</div>
                    </>
                  )}
                </div>
              </div>
              
              {/* Quality Score Display */}
              {faceQuality && faceDetected && (
                <div className="quality-score-display">
                  <div className="quality-percentage">
                    {Math.round((faceQuality.score || 0) * 100)}%
                  </div>
                </div>
              )}
            </div>
            
            {/* Face Detection Overlay - Rectangle around face */}
            {detectionActive && facePosition && (
              <div 
                className="face-overlay"
                style={getFaceOverlayStyle()}
              />
            )}
            
            {/* Face Quality Indicator */}
            {detectionActive && faceQuality && (
              <div className="quality-indicator">
                <div className="quality-score">
                  Quality: {Math.round(faceQuality.score * 100)}%
                </div>
                <div className="quality-bar">
                  <div 
                    className="quality-fill"
                    style={{ width: `${faceQuality.score * 100}%` }}
                  />
                </div>
                <div className="quality-status">
                  {faceDetected ? '✅ Face Detected' : '❌ No Face Detected'}
                </div>
              </div>
            )}
            
            {/* Countdown Display */}
            {isCapturing && countdown > 0 && (
              <div className="countdown-display">
                <div className="countdown-number">{countdown}</div>
                <div className="countdown-text">Capturing in...</div>
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Camera Controls */}
      <div className="camera-controls">
        {cameraActive && !showCapturedPreview && (
          <>
            <button 
              onClick={stopCamera}
              className="control-button stop-button"
              title="Stop Camera"
            >
              ⏹️
            </button>
            
            <button 
              onClick={handleManualCapture}
              disabled={loading || isCapturing || !cameraReady}
              className={`control-button capture-button ${faceDetected && faceQuality?.score >= 0.6 ? 'ready' : 'not-ready'}`}
              title="Capture Photo"
            >
              📸
            </button>
            
            <button 
              onClick={() => startCamera()}
              className="control-button refresh-button"
              title="Refresh Camera"
            >
              🔄
            </button>
          </>
        )}
        
        {showCapturedPreview && capturedImage && (
          <>
            <button 
              onClick={retakePhoto}
              className="control-button retake-button"
              title="Retake Photo"
            >
              🔄 Retake
            </button>
            
            <button 
              onClick={() => setShowCapturedPreview(false)}
              className="control-button confirm-button"
              title="Use This Photo"
            >
              ✅ Use Photo
            </button>
          </>
        )}
      </div>
      
      {/* Captured Photo Preview */}
      {showCapturedPreview && capturedImage && (
        <div className="captured-preview">
          <div className="preview-header">
            <h3>📸 Captured Photo</h3>
            <div className="preview-quality">
              Quality: {faceQuality?.score ? `${Math.round(faceQuality.score * 100)}%` : 'Unknown'}
            </div>
          </div>
          <div className="preview-image">
            <img src={capturedImage} alt="Captured face" />
          </div>
        </div>
      )}
      
      {/* Error Display */}
      {error && (
        <div className="error-display">
          <div className="error-icon">⚠️</div>
          <div className="error-message">{error}</div>
        </div>
      )}
      
      {/* Help Text */}
      <div className="help-text">
        <div className="help-item">
          <span className="help-icon">💡</span>
          <span>Position your face clearly in the camera view for best results</span>
        </div>
        <div className="help-item">
          <span className="help-icon">🔆</span>
          <span>Ensure good lighting - avoid shadows or bright backlighting</span>
        </div>
        <div className="help-item">
          <span className="help-icon">👤</span>
          <span>Only one person should be visible in the frame</span>
        </div>
      </div>
      
      {/* Hidden canvas for image processing */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

FaceCapture.propTypes = {
  onCapture: PropTypes.func,
  onError: PropTypes.func,
  autoCapture: PropTypes.bool,
  captureDelay: PropTypes.number,
  showPreview: PropTypes.bool,
  className: PropTypes.string
};

export default FaceCapture;

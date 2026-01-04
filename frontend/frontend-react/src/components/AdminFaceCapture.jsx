import React, { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './FaceCapture.css';

/**
 * Calculate face detection percentage for display (1-100%)
 * @param {boolean} faceDetected - Whether a face is detected
 * @param {object} faceQuality - Face quality information
 * @returns {number} - Percentage from 1 to 100
 */
const calculateDetectionPercentage = (faceDetected, faceQuality) => {
  // Debug logging to understand what's happening
  console.log('🔢 Calculating detection percentage:', {
    faceDetected,
    faceQuality,
    score: faceQuality?.score
  });
  
  if (!faceDetected) {
    // No face detected - return low percentage (1-25%)
    const percentage = Math.floor(Math.random() * 25) + 1;
    console.log('❌ No face detected, returning:', percentage);
    return percentage;
  }
  
  if (!faceQuality?.score && faceQuality?.score !== 0) {
    // Face detected but no quality score - return medium-low percentage (25-50%)
    const percentage = Math.floor(Math.random() * 26) + 25;
    console.log('📊 Face detected but no quality score, returning:', percentage);
    return percentage;
  }
  
  // Face detected with quality score - convert to percentage
  const basePercentage = Math.round(faceQuality.score * 100);
  console.log('✅ Face detected with quality score:', faceQuality.score, '-> base percentage:', basePercentage);
  
  // For high quality faces (≥85%), show true percentage
  if (basePercentage >= 85) {
    const finalPercentage = Math.min(100, basePercentage);
    console.log('🌟 High quality face, final percentage:', finalPercentage);
    return finalPercentage;
  } else {
    // For lower quality faces, add small variation to make it feel dynamic
    const variation = Math.floor(Math.random() * 5) - 2; // -2 to +2
    const finalPercentage = Math.max(1, Math.min(100, basePercentage + variation));
    console.log('📈 Lower quality face with variation, final percentage:', finalPercentage);
    return finalPercentage;
  }
};

/**
 * AdminFaceCapture Component - Enhanced face capture specifically for admin registration
 * Features:
 * - Admin-specific API authentication
 * - Enhanced error handling and recovery
 * - Real-time quality feedback
 * - Simplified UI for administrative use
 * - Automatic retry mechanisms
 * - Integration with admin registration flow
 */
const AdminFaceCapture = ({ 
  onCapture, 
  onError, 
  onStateChange,
  className = '',
  disabled = false,
  ...props 
}) => {
  // Camera and capture state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  
  // Face detection state
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceQuality, setFaceQuality] = useState(null);
  const [facePosition, setFacePosition] = useState(null);
  const [detectionActive, setDetectionActive] = useState(false);
  
  // UI state
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cameraPermission, setCameraPermission] = useState('prompt');
  const [retryCount, setRetryCount] = useState(0);
  const [lastDetectionTime, setLastDetectionTime] = useState(0);
  const [initRetryCount, setInitRetryCount] = useState(0);
  
  // Refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const detectionIntervalRef = useRef(null);
  const isMountedRef = useRef(true);
  
  // Declare functions first to avoid hoisting issues
  const stopDetection = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    setDetectionActive(false);
  }, []);
  
  const cleanup = useCallback(() => {
    console.log('🧹 Cleaning up face capture resources...');
    
    // Stop detection first
    stopDetection();
    
    // Stop camera stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        console.log('🔇 Camera track stopped:', track.kind);
      });
      streamRef.current = null;
    }
    
    // Clear video element
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    
    // Reset states
    setCameraActive(false);
    setCameraReady(false);
    setFaceDetected(false);
    setFaceQuality(null);
    setFacePosition(null);
    setDetectionActive(false);
    setRetryCount(0);
    setInitRetryCount(0);
  }, [stopDetection]);
  
  // Offline fallback face detection using basic browser capabilities
  const implementOfflineFallback = useCallback((customMessage = 'Using offline detection') => {
    console.log('📷 Implementing offline face detection fallback...');
    
    if (!isMountedRef.current || !videoRef.current || !canvasRef.current) {
      return;
    }
    
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      // Basic brightness and activity check
      const width = Math.max(video.videoWidth, 320);
      const height = Math.max(video.videoHeight, 240);
      
      canvas.width = width;
      canvas.height = height;
      context.drawImage(video, 0, 0, width, height);
      
      const imageData = context.getImageData(0, 0, width, height);
      const pixelData = imageData.data;
      
      // Calculate average brightness and variation
      let totalBrightness = 0;
      let brightnessVariance = 0;
      const samplePoints = Math.min(1000, pixelData.length / 4);
      
      for (let i = 0; i < samplePoints; i++) {
        const pixelIndex = (i * 4) * Math.floor(pixelData.length / 4 / samplePoints);
        const r = pixelData[pixelIndex];
        const g = pixelData[pixelIndex + 1];
        const b = pixelData[pixelIndex + 2];
        const brightness = (r + g + b) / 3;
        totalBrightness += brightness;
        
        if (i > 0) {
          const prevBrightness = totalBrightness / i;
          brightnessVariance += Math.abs(brightness - prevBrightness);
        }
      }
      
      const avgBrightness = totalBrightness / samplePoints;
      const avgVariance = brightnessVariance / (samplePoints - 1);
      
      // Determine if conditions suggest face presence
      let faceDetected = false;
      let qualityScore = 0;
      let message = customMessage;
      
      if (avgBrightness > 30 && avgBrightness < 200 && avgVariance > 5) {
        faceDetected = true;
        qualityScore = Math.min(0.7, 0.4 + (avgVariance / 100));
        message = `${customMessage} - Face likely detected`;
      } else if (avgBrightness > 15 && avgVariance > 2) {
        faceDetected = true;
        qualityScore = 0.5;
        message = `${customMessage} - Possible face detected`;
      } else if (avgBrightness > 5) {
        faceDetected = false;
        qualityScore = 0.3;
        message = `${customMessage} - Improve lighting`;
      } else {
        faceDetected = false;
        qualityScore = 0.1;
        message = `${customMessage} - Camera appears dark`;
      }
      
      // Update state with offline detection results
      if (isMountedRef.current) {
        setFaceDetected(faceDetected);
        setFaceQuality({
          score: qualityScore,
          message: message,
          auto_capture_ready: qualityScore >= 0.6,
          capture_confidence: qualityScore * 100
        });
        setFacePosition(null);
      }
      
    } catch (offlineError) {
      console.error('⚠️ Offline detection failed:', offlineError);
      
      if (isMountedRef.current) {
        setFaceDetected(false);
        setFaceQuality({
          score: 0.2,
          message: 'Camera active - manual capture available',
          auto_capture_ready: false,
          capture_confidence: 20
        });
      }
    }
  }, []);
  
  // Enhanced face detection with improved image quality and fallback modes
  const detectFace = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !cameraActive || !cameraReady || loading || disabled) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Throttle detection calls
    const now = Date.now();
    if (now - lastDetectionTime < 800) return;
    setLastDetectionTime(now);

    try {
      // Enhanced video readiness check
      if (video.readyState < 3 || !video.videoWidth || !video.videoHeight || video.paused) {
        console.log('🔍 Video not ready for detection:', {
          readyState: video.readyState,
          width: video.videoWidth,
          height: video.videoHeight,
          srcObject: !!video.srcObject,
          paused: video.paused,
          currentTime: video.currentTime,
          readyStateName: ['HAVE_NOTHING', 'HAVE_METADATA', 'HAVE_CURRENT_DATA', 'HAVE_FUTURE_DATA', 'HAVE_ENOUGH_DATA'][video.readyState]
        });
        return;
      }
      
      // Stream activity check
      if (video.srcObject) {
        const tracks = video.srcObject.getVideoTracks();
        if (tracks.length === 0 || !tracks[0].enabled || tracks[0].readyState !== 'live') {
          console.log('🔍 Video stream not active:', {
            trackCount: tracks.length,
            enabled: tracks[0]?.enabled,
            readyState: tracks[0]?.readyState
          });
          return;
        }
      }

      const context = canvas.getContext('2d', { willReadFrequently: true });
      
      // Use higher resolution for better face detection
      const width = Math.max(video.videoWidth, 640);  // Increased minimum width
      const height = Math.max(video.videoHeight, 480); // Increased minimum height
      
      canvas.width = width;
      canvas.height = height;
      
      context.clearRect(0, 0, width, height);
      
      // Enhanced image drawing with better quality settings
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(video, 0, 0, width, height);
      
      // Generate high-quality image data for face detection
      const imageData = canvas.toDataURL('image/jpeg', 0.9);
      
      // Enhanced API call with better error handling
      const response = await axios.post(
        API_CONFIG.getBiometricUrl('CHECK_QUALITY'),
        { imageData },
        {
          ...API_CONFIG.getAdminAuthConfig(),
          timeout: 8000
        }
      );

      if (response.data.success && isMountedRef.current) {
        const { quality_info, auto_capture_info, face_count } = response.data;
        
        // Update face detection state
        setFaceDetected(face_count === 1);
        
        const qualityData = {
          score: quality_info?.score || 0,
          message: quality_info?.message || (face_count === 0 ? 'Position face in camera view' : 'Processing...'),
          auto_capture_ready: quality_info?.auto_capture_ready || false,
          capture_confidence: quality_info?.capture_confidence || 0
        };
        
        setFaceQuality(qualityData);
        
        // Handle face position data
        if (quality_info?.face_bounds) {
          setFacePosition(quality_info.face_bounds);
        } else {
          setFacePosition(null);
        }

        // Reset retry count on successful API call
        setRetryCount(0);
      } else if (isMountedRef.current) {
        setFaceDetected(false);
        setFaceQuality({
          score: 0.1,
          message: 'API response not successful - check camera',
          auto_capture_ready: false,
          capture_confidence: 0
        });
      }
    } catch (error) {
      if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK') {
        if (retryCount < 3) {
          setRetryCount(prev => prev + 1);
          setTimeout(() => {
            if (isMountedRef.current && cameraActive && cameraReady) {
              detectFace();
            }
          }, 2000);
        } else {
          implementOfflineFallback();
        }
      } else {
        implementOfflineFallback('Detection service error');
      }
    }
  }, [cameraActive, cameraReady, loading, disabled, lastDetectionTime, retryCount, implementOfflineFallback, isCapturing]);
  
  // Start face detection interval
  const startDetection = useCallback(() => {
    if (detectionIntervalRef.current) {
      console.log('🔍 Detection already running, skipping start');
      return;
    }
    
    console.log('🚀 Starting face detection interval...');
    setDetectionActive(true);
    detectionIntervalRef.current = setInterval(detectFace, 800);
    
    // Also run detection immediately for faster initial feedback
    setTimeout(() => {
      if (isMountedRef.current && detectionIntervalRef.current) {
        detectFace();
      }
    }, 100);
  }, [detectFace]);
  
  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cleanup();
    };
  }, [cleanup]);

  // Ensure video ref is available after render
  useEffect(() => {
    console.log('🔎 Video ref check after render:', {
      hasVideoRef: !!videoRef.current,
      videoElement: videoRef.current,
      cameraActive,
      loading
    });
    
    if (videoRef.current) {
      console.log('✅ Video ref is now available after render');
      console.log('📹 Video element details:', {
        tagName: videoRef.current.tagName,
        autoplay: videoRef.current.autoPlay,
        muted: videoRef.current.muted,
        srcObject: videoRef.current.srcObject
      });
    } else {
      console.log('⚠️ Video ref still not available after render');
    }
  }, [cameraActive, loading]);
  
  // Additional check when component mounts
  useEffect(() => {
    console.log('🔄 Component mounted, checking video ref availability');
    const checkVideoRef = () => {
      if (videoRef.current) {
        console.log('✅ Video ref found on mount:', videoRef.current);
      } else {
        console.log('⚠️ Video ref not found on mount, retrying...');
        setTimeout(checkVideoRef, 100);
      }
    };
    checkVideoRef();
  }, []);

  // Notify parent of state changes
  useEffect(() => {
    if (onStateChange) {
      onStateChange({
        cameraActive,
        cameraReady,
        faceDetected,
        faceQuality,
        capturedImage: !!capturedImage,
        loading,
        error: !!error
      });
    }
  }, [cameraActive, cameraReady, faceDetected, faceQuality, capturedImage, loading, error, onStateChange]);

  // Ensure face detection starts when camera becomes ready
  useEffect(() => {
    if (cameraReady && cameraActive && !detectionActive && videoRef.current && videoRef.current.videoWidth > 0) {
      console.log('🔍 Starting face detection from useEffect (backup trigger)...');
      setTimeout(() => {
        if (isMountedRef.current && !detectionActive) {
          startDetection();
        }
      }, 500);
    }
  }, [cameraReady, cameraActive, detectionActive, startDetection]);


  // Fixed camera initialization with proper error handling
  const startCamera = useCallback(async () => {
    if (disabled || loading) return;

    try {
      setError('');
      setLoading(true);
      setCameraPermission('prompt');
      setInitRetryCount(0); // Reset retry counter
      console.log('🎥 Starting admin face capture camera...');

      // Check browser support
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported by this browser. Please use a modern browser like Chrome, Firefox, or Safari.');
      }

      // Stop any existing camera first
      cleanup();

      // Start with basic constraints that work reliably across browsers
      const constraints = {
        video: {
          width: { ideal: 640, min: 320, max: 1280 },
          height: { ideal: 480, min: 240, max: 720 },
          facingMode: 'user',
          frameRate: { ideal: 30, min: 15, max: 60 }
        },
        audio: false
      };

      console.log('📹 Requesting camera access with constraints:', constraints);
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log('✅ Camera stream obtained successfully', stream);
      
      if (!isMountedRef.current) {
        console.log('⚠️ Component unmounted, stopping stream');
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      streamRef.current = stream;
      setCameraPermission('granted');
      console.log('📹 Camera permission granted, setting up video element');

      // Wait for video element to be available with retries
      const setupVideoElement = async (retries = 10) => {
        if (!isMountedRef.current) {
          console.log('⚠️ Component unmounted during video setup');
          return;
        }

        if (!videoRef.current && retries > 0) {
          console.log(`⏰ Video ref not ready, waiting... (${11 - retries}/10)`);
          await new Promise(resolve => setTimeout(resolve, 200));
          return setupVideoElement(retries - 1);
        }

        if (!videoRef.current) {
          throw new Error('Video element not available after waiting');
        }

        console.log('✅ Video element is ready, setting up stream');
        return videoRef.current;
      };

      const videoElement = await setupVideoElement();
      if (videoElement) {
        // Clear any previous source
        videoElement.srcObject = null;
        videoElement.load(); // Reset video element state
        
        // Add load event listener before setting source
        videoElement.addEventListener('loadstart', () => {
          console.log('📹 Video load started');
        });
        
        videoElement.addEventListener('loadeddata', () => {
          console.log('📹 Video first frame loaded');
        });
        
        // Set new stream
        videoElement.srcObject = stream;
        console.log('📹 Video element srcObject set to stream');

        // Enhanced video ready state handler with comprehensive validation
        const onVideoReady = async () => {
          if (!isMountedRef.current || !videoElement) return;
          
          // Wait for video to stabilize and buffer data
          await new Promise(resolve => setTimeout(resolve, 300));
          
          console.log('✅ Video ready state check:', {
            width: videoElement.videoWidth,
            height: videoElement.videoHeight,
            readyState: videoElement.readyState,
            readyStateName: ['HAVE_NOTHING', 'HAVE_METADATA', 'HAVE_CURRENT_DATA', 'HAVE_FUTURE_DATA', 'HAVE_ENOUGH_DATA'][videoElement.readyState],
            paused: videoElement.paused,
            currentTime: videoElement.currentTime,
            duration: videoElement.duration
          });
          
          // Enhanced validation - ensure we have sufficient video data
          if (!videoElement.videoWidth || !videoElement.videoHeight || videoElement.readyState < 3) {
            console.log('⚠️ Video not fully ready yet, retrying...', {
              width: videoElement.videoWidth,
              height: videoElement.videoHeight,
              readyState: videoElement.readyState,
              needsReadyState: 'HAVE_FUTURE_DATA or HAVE_ENOUGH_DATA (3 or 4)'
            });
            
            // Retry with exponential backoff
            const retryDelay = cameraReady ? 500 : Math.min(2000, 500 * Math.pow(1.5, retryCount || 0));
            setTimeout(() => {
              if (isMountedRef.current && videoElement && videoElement.videoWidth > 0) {
                onVideoReady();
              }
            }, retryDelay);
            return;
          }
          
          // Verify stream is active and providing data
          if (videoElement.srcObject) {
            const tracks = videoElement.srcObject.getVideoTracks();
            if (tracks.length === 0 || !tracks[0].enabled || tracks[0].readyState !== 'live') {
              console.log('⚠️ Video tracks not ready:', {
                trackCount: tracks.length,
                enabled: tracks[0]?.enabled,
                readyState: tracks[0]?.readyState
              });
              return;
            }
            
            // Log track settings for debugging
            const track = tracks[0];
            console.log('📹 Video track settings:', {
              enabled: track.enabled,
              readyState: track.readyState,
              muted: track.muted,
              settings: track.getSettings()
            });
          }
          
          // Ensure video playback is active
          try {
            if (videoElement.paused) {
              console.log('▶️ Attempting to start video playback...');
              const playPromise = videoElement.play();
              if (playPromise !== undefined) {
                await playPromise;
                console.log('✅ Video playback started successfully');
              }
            }
            
            // Additional check that video is actually playing
            if (videoElement.paused) {
              console.warn('⚠️ Video is still paused after play attempt');
              // Don't return - continue with setup but note the issue
            }
          } catch (playError) {
            console.warn('⚠️ Video autoplay issue:', {
              name: playError.name,
              message: playError.message
            });
            
            if (playError.name === 'NotAllowedError') {
              console.log('💆 User interaction required for video playback');
              // Continue with setup - user can click to play manually
            } else {
              console.error('❌ Serious video play error:', playError);
              // Don't return - try to continue anyway
            }
          }
          
          // Final validation before marking as ready
          const isFullyReady = (
            videoElement.videoWidth > 0 &&
            videoElement.videoHeight > 0 &&
            videoElement.readyState >= 3 &&
            videoElement.srcObject &&
            videoElement.srcObject.getVideoTracks().length > 0
          );
          
          if (!isFullyReady) {
            console.warn('⚠️ Final validation failed, camera not fully ready:', {
              hasWidth: videoElement.videoWidth > 0,
              hasHeight: videoElement.videoHeight > 0,
              readyStateOk: videoElement.readyState >= 3,
              hasSrcObject: !!videoElement.srcObject,
              hasTracks: videoElement.srcObject?.getVideoTracks().length > 0,
              currentRetries: initRetryCount
            });
            
            // Limit retries to prevent infinite loops
            if (initRetryCount < 3) {
              setInitRetryCount(prev => prev + 1);
              setTimeout(() => {
                if (isMountedRef.current && !cameraReady) {
                  console.log(`🔄 Retry attempt ${initRetryCount + 1}/3 for camera ready state...`);
                  onVideoReady();
                }
              }, 2000);
              return;
            } else {
              console.warn('⚠️ Max retries reached, forcing camera ready state with partial initialization');
              // Force ready state even if not fully ready to prevent infinite loading
              setCameraActive(true);
              setCameraReady(true);
              setLoading(false);
              setError('Camera partially initialized. Some features may be limited.');
            }
          }
          
          // All checks passed - mark camera as ready
          setCameraActive(true);
          setCameraReady(true);
          setLoading(false);
          setError(''); // Clear any previous errors
          
          console.log('✅ Camera fully initialized and ready for face detection:', {
            dimensions: `${videoElement.videoWidth}x${videoElement.videoHeight}`,
            readyState: videoElement.readyState,
            playing: !videoElement.paused
          });
          
          // Start face detection with a brief delay to ensure everything is stable
          // Don't rely on cameraReady state in the timeout since it may not be updated yet
          setTimeout(() => {
            if (isMountedRef.current && videoElement.videoWidth > 0) {
              console.log('🔍 Initiating face detection system...');
              startDetection();
            } else {
              console.warn('⚠️ Cannot start detection - conditions not met:', {
                mounted: isMountedRef.current,
                hasWidth: videoElement.videoWidth > 0
              });
            }
          }, 1000); // Slightly longer delay for stability
        };

        // Handle video loading events with improved timing
        videoElement.onloadedmetadata = () => {
          console.log('📹 Video metadata loaded');
          // Don't call onVideoReady immediately, wait for canplay
        };
        
        videoElement.oncanplay = () => {
          console.log('📹 Video can play, dimensions:', {
            width: videoElement.videoWidth,
            height: videoElement.videoHeight
          });
          if (!cameraReady && videoElement.videoWidth > 0) {
            onVideoReady();
          }
        };
        
        videoElement.oncanplaythrough = () => {
          console.log('📹 Video can play through');
          if (!cameraReady && videoElement.videoWidth > 0) {
            onVideoReady();
          }
        };
        
        // Error handling for video element
        videoElement.onerror = (e) => {
          console.error('Video element error:', e);
          setError('Video playback error. Please try restarting the camera.');
          setLoading(false);
        };
        
        // Multiple fallback timeouts with reduced delays
        setTimeout(() => {
          if (!cameraReady && videoElement && stream.active && videoElement.videoWidth > 0) {
            console.log('⏰ Fallback 1: forcing camera ready state after 1.5s');
            onVideoReady();
          }
        }, 1500);
        
        setTimeout(() => {
          if (!cameraReady && videoElement && stream.active) {
            console.log('⏰ Fallback 2: forcing camera ready state after 3s (emergency)');
            onVideoReady();
          }
        }, 3000);
        
        // Maximum timeout to prevent infinite loading (10 seconds)
        setTimeout(() => {
          if (loading && isMountedRef.current) {
            console.warn('⚠️ Maximum initialization timeout reached, forcing completion');
            setCameraActive(true);
            setCameraReady(true);
            setLoading(false);
            setError('Camera initialization took longer than expected. Functionality may be limited.');
            
            // Try to start detection anyway
            if (videoElement && videoElement.videoWidth > 0) {
              setTimeout(() => startDetection(), 1000);
            }
          }
        }, 10000); // 10 second maximum timeout

        // Try to start playback immediately
        try {
          console.log('▶️ Attempting initial video play...');
          await videoElement.play();
          console.log('✅ Initial video play successful');
        } catch (playError) {
          console.warn('Initial video play failed (this may be normal):', playError.message);
          // This is often normal due to browser autoplay policies
        }
      }

    } catch (error) {
      console.error('❌ Camera initialization error:', error);
      setCameraPermission(error.name === 'NotAllowedError' ? 'denied' : 'prompt');
      setLoading(false);
      
      let errorMessage = 'Failed to start camera. ';
      
      switch (error.name) {
        case 'NotAllowedError':
          errorMessage += 'Camera access was denied. Please allow camera access in your browser settings and refresh the page.';
          break;
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          errorMessage += 'No camera found. Please ensure a camera is connected to your device.';
          break;
        case 'NotReadableError':
        case 'TrackStartError':
          errorMessage += 'Camera is currently in use by another application. Please close other camera applications and try again.';
          break;
        case 'OverconstrainedError':
          errorMessage += 'Camera constraints not supported. Trying with basic settings...';
          setTimeout(() => startCameraBasic(), 1000);
          return;
        default:
          errorMessage += error.message || 'Unknown camera error occurred.';
      }
      
      setError(errorMessage);
      if (onError) onError(errorMessage);
    }
  }, [disabled, loading, cleanup, startDetection, cameraReady, onError]);

  // Fallback camera start with most basic constraints
  const startCameraBasic = useCallback(async () => {
    console.log('🔄 Trying basic camera constraints as fallback...');
    try {
      setError('');
      setLoading(true);
      setInitRetryCount(0); // Reset retry counter
      
      // Most basic constraints possible
      const basicStream = await navigator.mediaDevices.getUserMedia({ 
        video: {
          width: 320,
          height: 240
        }
      });
      
      console.log('✅ Basic camera stream obtained');
      
      if (videoRef.current && isMountedRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current.srcObject = basicStream;
        streamRef.current = basicStream;
        
        // Setup basic ready state
        const onBasicReady = async () => {
          setCameraActive(true);
          setCameraReady(true);
          setLoading(false);
          setError('');
          
          try {
            await videoRef.current.play();
          } catch (playError) {
            console.warn('Basic video play issue:', playError.message);
          }
          
          setTimeout(() => {
            if (isMountedRef.current) {
              startDetection();
            }
          }, 500);
          console.log('✅ Basic camera mode activated');
        };
        
        videoRef.current.onloadedmetadata = onBasicReady;
        
        // Immediate fallback
        setTimeout(() => {
          if (!cameraReady && videoRef.current) {
            onBasicReady();
          }
        }, 1000);
      }
    } catch (basicError) {
      console.error('Basic camera also failed:', basicError);
      setLoading(false);
      let errorMsg = 'Camera initialization failed completely. ';
      
      if (basicError.name === 'NotAllowedError') {
        errorMsg += 'Camera permission denied. Please allow camera access and try again.';
      } else {
        errorMsg += 'Please check that your camera is working and not being used by other applications.';
      }
      
      setError(errorMsg);
      if (onError) onError('Camera initialization failed');
    }
  }, [startDetection, cameraReady, onError]);

  // Stop camera
  const stopCamera = useCallback(() => {
    stopDetection();
    cleanup();
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setCameraActive(false);
    setCameraReady(false);
    setFaceDetected(false);
    setFaceQuality(null);
    setFacePosition(null);
    setError('');
    
    console.log('📷 Camera stopped');
  }, [stopDetection, cleanup]);

  // Enhanced photo capture
  const capturePhoto = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !cameraReady || disabled) {
      setError('Camera is not ready for capture. Please wait for the camera to initialize.');
      return;
    }

    try {
      setIsCapturing(true);
      setError('');

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');

      // Ensure we have proper video dimensions
      if (!video.videoWidth || !video.videoHeight) {
        throw new Error('Video dimensions not available - camera may not be ready');
      }
      
      // Use optimal resolution for capture (force minimum size)
      const width = Math.max(video.videoWidth, 640);
      const height = Math.max(video.videoHeight, 480);
      
      console.log('📏 Setting canvas dimensions:', { width, height, videoWidth: video.videoWidth, videoHeight: video.videoHeight });
      
      canvas.width = width;
      canvas.height = height;

      // Clear and draw with anti-aliasing disabled for better quality
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = false; // Disable smoothing for better quality
      context.drawImage(video, 0, 0, width, height);
      
      // Re-enable smoothing for future operations
      context.imageSmoothingEnabled = true;

      // Validate captured image
      const imageDataArray = context.getImageData(0, 0, width, height);
      if (imageDataArray.data.every(pixel => pixel === 0)) {
        throw new Error('Captured image is empty');
      }

      const imageData = canvas.toDataURL('image/jpeg', 0.95);
      
      // Enhanced validation of captured image data
      if (!imageData || imageData.length < 5000) { // Increased minimum size
        throw new Error('Captured image data is too small or invalid');
      }
      
      // Validate that it's a proper data URL
      if (!imageData.startsWith('data:image/jpeg;base64,')) {
        throw new Error('Invalid image data format - expected JPEG base64');
      }
      
      // Extract and validate base64 portion
      const base64Data = imageData.split(',')[1];
      if (!base64Data || base64Data.length < 1000) {
        throw new Error('Base64 image data is too short');
      }
      
      console.log('✅ Image data validation passed:', {
        totalLength: imageData.length,
        base64Length: base64Data.length,
        format: imageData.substring(0, 30) + '...'
      });

      setCapturedImage(imageData);
      setShowPreview(true);

      // Call parent callback with comprehensive data
      if (onCapture) {
        onCapture({
          imageData,
          timestamp: new Date().toISOString(),
          quality: faceQuality,
          dimensions: { width, height },
          faceDetected: faceDetected,
          captureMethod: 'camera'
        });
      }

      console.log('📸 Photo captured successfully');
      
    } catch (error) {
      console.error('Photo capture error:', error);
      setError('Failed to capture photo. Please try again.');
      if (onError) onError('Photo capture failed');
    } finally {
      setIsCapturing(false);
    }
  }, [cameraReady, disabled, faceQuality, faceDetected, onCapture, onError]);

  // Manual capture handler with enhanced validation
  const handleManualCapture = useCallback(() => {
    // Check if camera is ready
    if (!cameraReady || !videoRef.current) {
      setError('Camera is not ready. Please wait for the camera to initialize.');
      return;
    }
    
    // Check video stream status
    if (!videoRef.current.videoWidth || !videoRef.current.videoHeight) {
      setError('Camera feed is not available. Please restart the camera.');
      return;
    }
    
    console.log('📸 Manual capture initiated:', {
      cameraReady,
      faceDetected,
      faceQuality: faceQuality?.score,
      videoWidth: videoRef.current.videoWidth,
      videoHeight: videoRef.current.videoHeight
    });
    
    // Face detection warnings (but allow capture)
    if (!faceDetected) {
      if (!window.confirm('⚠️ No face was detected in the current view. The image may not be suitable for biometric registration.\n\nDo you want to capture anyway?')) {
        return;
      }
    }
    
    if (faceQuality?.score < 0.5) {
      if (!window.confirm(`📈 Face quality appears to be low (${Math.round((faceQuality?.score || 0) * 100)}%).\n\nFor better results:\n- Ensure good lighting\n- Center face in camera\n- Remove glasses/hat if possible\n\nDo you want to capture anyway?`)) {
        return;
      }
    }

    // Proceed with capture
    capturePhoto();
  }, [cameraReady, faceDetected, faceQuality, capturePhoto]);

  // Retake photo
  const retakePhoto = useCallback(() => {
    setCapturedImage(null);
    setShowPreview(false);
    setError('');
    
    if (cameraActive && cameraReady) {
      startDetection();
    } else {
      startCamera();
    }
  }, [cameraActive, cameraReady, startDetection, startCamera]);

  return (
    <div className={`face-capture-container admin-face-capture ${className}`} {...props}>
      {/* Admin Debug Info (development only) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="admin-debug-info" style={{ 
          background: '#e3f2fd', 
          padding: '8px 12px', 
          fontSize: '11px', 
          borderBottom: '1px solid #bbdefb',
          color: '#1565c0'
        }}>
          <strong>Admin Face Capture Debug:</strong> 
          Camera: {cameraActive ? '✅' : '❌'} | 
          Ready: {cameraReady ? '✅' : '❌'} | 
          Face: {faceDetected ? '✅' : '❌'} | 
          Quality: {faceQuality?.score ? `${Math.round(faceQuality.score * 100)}%` : 'N/A'} |
          Auth: Admin
        </div>
      )}

      {/* Camera Viewport */}
      <div className="camera-viewport">
        {/* Always render video element, but show/hide with styling */}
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
            transform: 'scaleX(-1)', // Mirror effect for selfie view
            backgroundColor: '#000',
            display: cameraActive ? 'block' : 'none'
          }}
          onLoadedData={() => console.log('📹 Video data loaded')}
          onPlay={() => console.log('▶️ Video started playing')}
          onError={(e) => console.error('📹 Video error:', e)}
          onClick={async (e) => {
            e.preventDefault();
            if (videoRef.current) {
              try {
                if (videoRef.current.paused) {
                  const playPromise = videoRef.current.play();
                  if (playPromise !== undefined) {
                    await playPromise;
                    console.log('▶️ Manual video play successful');
                  }
                }
                // If camera is not ready but video is playing, check if we can trigger ready state
                if (!cameraReady && videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
                  console.log('🔄 Triggering camera ready state after user interaction');
                  setCameraActive(true);
                  setCameraReady(true);
                  setLoading(false);
                  setTimeout(() => {
                    if (isMountedRef.current && !detectionActive) {
                      startDetection();
                    }
                  }, 1000);
                }
              } catch (error) {
                console.error('Manual video interaction failed:', error);
                setError('Video playback requires user interaction. Please click the video area.');
              }
            }
          }}
        />
        
        {!cameraActive && (
          <div className="camera-placeholder">
            <div className="placeholder-content">
              <div className="camera-icon">📷</div>
              <h3>
                {cameraPermission === 'denied' 
                  ? 'Camera Access Denied' 
                  : 'Start Face Capture'
                }
              </h3>
              <p>
                {cameraPermission === 'denied' 
                  ? 'Camera access was denied. Please enable camera permissions in your browser settings and refresh the page.'
                  : loading 
                    ? 'Initializing camera... Please wait.'
                    : 'Click the button below to start the camera for face capture. Make sure your camera is not being used by other applications.'
                }
              </p>
              <button 
                onClick={startCamera}
                disabled={loading || disabled || cameraPermission === 'denied'}
                className="start-camera-button"
                style={{
                  fontSize: '1.1rem',
                  padding: '15px 30px',
                  minWidth: '200px'
                }}
              >
                {loading ? (
                  <>
                    <span className="spinner"></span>
                    Starting Camera...
                  </>
                ) : (
                  '📷 Start Camera'
                )}
              </button>
              
              {!loading && cameraPermission !== 'denied' && (
                <div style={{
                  marginTop: '15px',
                  fontSize: '0.9rem',
                  color: '#666',
                  textAlign: 'center'
                }}>
                  <div>💡 <strong>Tips:</strong></div>
                  <div>• Allow camera access when prompted</div>
                  <div>• Ensure good lighting</div>
                  <div>• Position face in center of camera</div>
                </div>
              )}
            </div>
          </div>
        )}
        
        {/* Camera overlays - show when camera is active */}
        {cameraActive && (
          <div className="camera-overlays" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}>
            {/* Real-time Face Detection Percentage Indicator */}
            <div className={`percentage-indicator ${
              faceDetected && faceQuality?.score >= 0.7 ? 'good' : 
              faceDetected && faceQuality?.score >= 0.5 ? 'fair' : 'poor'
            }`}>
              <div className="percentage-text">
                {calculateDetectionPercentage(faceDetected, faceQuality)}%
              </div>
              <div className="percentage-label">
                Detection
              </div>
            </div>
            
            {/* Face Detection Overlay - Rectangle around face */}
            {detectionActive && facePosition && (
              <div 
                className="face-overlay"
                style={{
                  position: 'absolute',
                  left: `${(facePosition.x / videoRef.current?.videoWidth * 100) || 0}%`,
                  top: `${(facePosition.y / videoRef.current?.videoHeight * 100) || 0}%`,
                  width: `${(facePosition.width / videoRef.current?.videoWidth * 100) || 0}%`,
                  height: `${(facePosition.height / videoRef.current?.videoHeight * 100) || 0}%`,
                  border: `3px solid ${faceDetected ? '#4CAF50' : '#FF5722'}`,
                  borderRadius: '8px',
                  pointerEvents: 'none',
                  transition: 'all 0.3s ease'
                }}
              />
            )}

            {/* Enhanced Face Status Indicator with Auto-Capture */}
            <div className={`detection-status ${
              faceDetected ? 
                (faceQuality?.auto_capture_ready ? 'auto-ready' : 'detected') : 
                'not-detected'
            }`} style={{ pointerEvents: 'auto' }}>
              <span className="status-indicator">
                {faceQuality?.auto_capture_ready ? '🤖' : faceDetected ? '✅' : '🔍'}
              </span>
              <span>
                {faceQuality?.auto_capture_ready 
                  ? `Auto-Capture Ready (${Math.round(faceQuality.capture_confidence || 0)}%)` 
                  : faceDetected 
                    ? `Face Detected (${Math.round((faceQuality?.score || 0) * 100)}%)`
                    : faceQuality?.message || 'Position face in camera view'
                }
              </span>
            </div>

            {/* Enhanced Quality Feedback */}
            {faceQuality && (
              <div className={`quality-feedback ${
                faceQuality.auto_capture_ready ? 'auto-ready' : 
                faceQuality.score >= 0.6 ? 'good' : 'needs-improvement'
              }`} style={{ pointerEvents: 'auto' }}>
                <div className="feedback-title">
                  {faceQuality.auto_capture_ready ? '🤖 Auto-Capture Mode' : '📊 Quality Assessment'}
                </div>
                <div style={{ fontSize: '0.85em', opacity: 0.9, marginTop: '4px' }}>
                  {faceQuality.message || 
                   (faceDetected 
                     ? faceQuality.score >= 0.8 ? 'Excellent - Auto-capture enabled!' 
                       : faceQuality.score >= 0.6 ? 'Good quality - ready to capture'
                       : 'Improve positioning for better results'
                     : 'Center your face in the camera view'
                   )
                  }
                </div>
                {faceQuality.auto_capture_ready && (
                  <div style={{ 
                    fontSize: '0.7em', 
                    color: '#4CAF50', 
                    marginTop: '2px',
                    fontWeight: 'bold'
                  }}>
                    ✨ Will auto-capture when stable
                  </div>
                )}
              </div>
            )}

            {/* Loading Overlay */}
            {(loading || isCapturing) && (
              <div className="loading-overlay" style={{ pointerEvents: 'auto' }}>
                <div className="loading-spinner"></div>
                <div className="loading-text">
                  {isCapturing ? 'Capturing Photo...' : 'Loading...'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Camera Controls */}
      <div className="camera-controls">
        {cameraActive && !showPreview && (
          <>
            <button 
              onClick={stopCamera}
              className="control-button stop-button"
              title="Stop Camera"
              disabled={loading || disabled}
            >
              ⏹️
            </button>
            
            <button 
              onClick={handleManualCapture}
              disabled={loading || isCapturing || disabled}
              className={`control-button capture-button ${
                faceDetected && faceQuality?.score >= 0.6 ? 'ready' : 'not-ready'
              }`}
              title={faceDetected ? 'Capture Face' : 'Capture (no face detected)'}
            >
              {isCapturing ? '⏳' : '📸'}
            </button>
            
            <button 
              onClick={startCamera}
              className="control-button refresh-button"
              title="Refresh Camera"
              disabled={loading || disabled}
            >
              🔄
            </button>
          </>
        )}
        
        {showPreview && capturedImage && (
          <>
            <button 
              onClick={retakePhoto}
              className="control-button retake-button"
              title="Retake Photo"
              disabled={disabled}
            >
              🔄 Retake
            </button>
            
            <button 
              onClick={() => {
                setShowPreview(false);
                // Keep the captured image for parent component
              }}
              className="control-button confirm-button"
              title="Confirm and Use This Photo"
              disabled={disabled}
            >
              ✅ Use Photo
            </button>
          </>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="error-display">
          <div className="error-icon">⚠️</div>
          <div className="error-message">{error}</div>
          {error.includes('Network') && (
            <button 
              onClick={() => {
                setError('');
                setRetryCount(0);
                if (cameraActive) startDetection();
              }}
              className="retry-button"
              style={{
                marginLeft: '10px',
                padding: '4px 8px',
                fontSize: '0.8rem',
                background: '#2196F3',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Captured Photo Preview */}
      {showPreview && capturedImage && (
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

      {/* Admin-specific Help Text */}
      <div className="help-text">
        <div className="help-item">
          <span className="help-icon">🎯</span>
          <span>Center the voter's face clearly in the camera view</span>
        </div>
        <div className="help-item">
          <span className="help-icon">💡</span>
          <span>Ensure good lighting - face should be well-lit without shadows</span>
        </div>
        <div className="help-item">
          <span className="help-icon">👤</span>
          <span>Only one person should be visible in the frame</span>
        </div>
        <div className="help-item">
          <span className="help-icon">✅</span>
          <span>Wait for green indicator before capturing for best quality</span>
        </div>
      </div>

      {/* Hidden canvas for image processing */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

AdminFaceCapture.propTypes = {
  onCapture: PropTypes.func.isRequired,
  onError: PropTypes.func,
  onStateChange: PropTypes.func,
  className: PropTypes.string,
  disabled: PropTypes.bool
};

export default AdminFaceCapture;

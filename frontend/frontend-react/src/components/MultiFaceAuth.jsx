import React, { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import FaceVerificationErrorDisplay from './FaceVerificationErrorDisplay';
import './MultiFaceAuth.css';

/**
 * MultiFaceAuth (hardened version)
 * - Robust camera start/stop with permission and readiness checks
 * - Guards against duplicate requests and race conditions
 * - Safe countdown -> capture flow
 * - Resilient API error handling & malformed-response handling
 * - Prevents state updates after unmount
 * - Ensures challenges are selected safely even when exhausted
 * - Validates video dimensions before capturing
 */
const MultiFaceAuth = ({ onAuthComplete, requiredFaces = 3, sessionId, voterId }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [verifiedFaces, setVerifiedFaces] = useState([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState('');
  const [errorType, setErrorType] = useState(null);
  const [success, setSuccess] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);
  const [challenge, setChallenge] = useState(null);
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const isMountedRef = useRef(true);
  const countdownTimerRef = useRef(null);
  const delayedNextTimerRef = useRef(null);
  const requestInProgressRef = useRef(false);

  const challenges = [
    { type: 'blink', instruction: 'Please blink your eyes naturally', duration: 3 },
    { type: 'turn_head', instruction: 'Please turn your head slightly left, then right', duration: 4 },
    { type: 'smile', instruction: 'Please smile naturally', duration: 3 },
    { type: 'nod', instruction: 'Please nod your head up and down', duration: 3 },
    { type: 'look_up', instruction: 'Please look up, then back at the camera', duration: 3 }
  ];

  // Helper: resolve API base
  const apiURL = useCallback((path) => {
    const trimmed = path.startsWith('/') ? path : `/${path}`;
    // Use API_CONFIG.BASE_URL as the base URL
    return `${API_CONFIG.BASE_URL}${trimmed}`;
  }, []);

  // Start camera on mount
  useEffect(() => {
    isMountedRef.current = true;
    startCamera();
    return () => {
      isMountedRef.current = false;
      stopCamera();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearTimers = () => {
    if (countdownTimerRef.current) {
      clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (delayedNextTimerRef.current) {
      clearTimeout(delayedNextTimerRef.current);
      delayedNextTimerRef.current = null;
    }
  };

  const onVideoLoaded = () => {
    // video metadata loaded -> dimensions ready
    if (!isMountedRef.current) return;
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setCameraReady(true);
    }
  };

  const startCamera = async () => {
    try {
      setError('');
      setCameraReady(false);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user'
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Some browsers require play() to resume
        const playPromise = videoRef.current.play?.();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.catch(() => {/* ignore autoplay blocks */});
        }
      } else {
        setError('Unable to access video element.');
      }
    } catch (err) {
      setError('Camera access denied or unavailable. Please enable camera permissions and refresh.');
    }
  };

  const stopCamera = () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    } catch (_) {
      // ignore
    }
  };

  const getRandomChallenge = () => {
    const available = challenges.filter((c) => !verifiedFaces.some((f) => f.challenge === c.type));
    const pool = available.length > 0 ? available : challenges; // allow reuse if exhausted
    
    let idx;
    if (window.crypto && window.crypto.getRandomValues) {
      // Use Web Crypto API for secure random selection
      const array = new Uint32Array(1);
      window.crypto.getRandomValues(array);
      idx = array[0] % pool.length;
    } else {
      // Fallback to Math.random (less secure but functional)
      idx = Math.floor(Math.random() * pool.length);
    }
    
    return pool[idx];
  };

  const safeSetState = (setter) => {
    if (!isMountedRef.current) return;
    setter();
  };

  const startVerification = () => {
    if (isCapturing || isLoading) return; // prevent double-starts
    if (!cameraReady) {
      setError('Camera not ready yet. Please wait a moment.');
      return;
    }

    setError('');
    setErrorType(null);
    setSuccess('');
    const newChallenge = getRandomChallenge();
    setChallenge(newChallenge);
    setIsCapturing(true);
    setCountdown(5);

    // Tick down once per second
    const tick = () => {
      countdownTimerRef.current = setTimeout(() => {
        if (!isMountedRef.current || isLoading || requestInProgressRef.current) return; // Don't continue countdown if already loading or processing
        setCountdown((prev) => {
          const next = prev - 1;
          if (next <= 0) {
            // trigger capture below in a separate effect-like callback
            if (!isLoading && !requestInProgressRef.current) { // Double check we're not already processing
              performCapture();
            }
            return 0;
          }
          if (!isLoading && !requestInProgressRef.current) { // Only continue countdown if not loading or processing
            countdownTimerRef.current = setTimeout(tick, 1000);
          }
          return next;
        });
      }, 1000);
    };

    // Initialize to exactly 5 -> show 5, then tick after 1s
    clearTimers();
    countdownTimerRef.current = setTimeout(tick, 1000);
  };

  const ensureVideoReady = () => {
    const video = videoRef.current;
    if (!video) {
      setError('Video element not available.');
      return false;
    }
    if (!video.videoWidth || !video.videoHeight) {
      setError('Camera not ready. Please wait a moment and try again.');
      return false;
    }
    return true;
  };

  const captureImage = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return null;
    if (!video.videoWidth || !video.videoHeight) return null;
    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    try {
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch (_) {
      return null;
    }
  };

  const captureFrames = async (n = 3, gapMs = 200) => {
    const frames = [];
    for (let i = 0; i < n; i++) {
      // wait a bit then capture
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, gapMs));
      const frame = captureImage();
      if (frame) frames.push(frame);
    }
    return frames;
  };

  const safeParseNumber = (val) => (typeof val === 'number' && !Number.isNaN(val) ? val : null);

  const performCapture = async () => {
    // Robust duplicate request prevention
    if (requestInProgressRef.current) {
      console.log('🚫 Request already in progress, skipping duplicate');
      return;
    }
    if (isLoading) return; // avoid duplicates if countdown hits multiple times
    if (isCapturing) return; // prevent multiple concurrent captures
    if (!ensureVideoReady()) {
      requestInProgressRef.current = false;
      setIsCapturing(false);
      setCountdown(0);
      clearTimers();
      return;
    }
    
    // Validate sessionId
    if (!sessionId || sessionId.length !== 64) {
      requestInProgressRef.current = false;
      setError('Invalid session. Please refresh and try again.');
      setIsCapturing(false);
      setCountdown(0);
      clearTimers();
      return;
    }
    
    // Validate voter ID
    if (!voterId) {
      requestInProgressRef.current = false;
      setError('Voter ID is required. Please login again.');
      setIsCapturing(false);
      setCountdown(0);
      clearTimers();
      return;
    }

    // Set request in progress flag immediately
    requestInProgressRef.current = true;
    
    setIsLoading(true);
    setIsCapturing(false);
    clearTimers();

    try {
      const imageData = captureImage();
      if (!imageData) throw new Error('Failed to capture image.');

      const frames = await captureFrames(3, 200);

      // 1) Multiple faces pre-check
      const faceCountResponse = await axios.post(
        apiURL('/api/biometric/detect-faces'),
        { imageData },
        { timeout: 15000 }
      );

      const faceCount = safeParseNumber(faceCountResponse?.data?.faceCount);
      if (faceCount === null) {
        throw new Error('Invalid response from face detection service.');
      }

      if (faceCount > 1) {
        if (retryCount < maxRetries) {
          setError(`Multiple faces detected. Please ensure only you are visible in the camera. Attempt ${retryCount + 1} of ${maxRetries}.`);
          setRetryCount(prev => prev + 1);
          // Give user time to adjust, then automatically retry
          setTimeout(() => {
            if (isMountedRef.current) {
              setError('');
              setCountdown(3); // Start another countdown
            }
          }, 3000);
          return;
        } else {
          // Only terminate after max retries
          requestInProgressRef.current = false;
          stopCamera();
          onAuthComplete?.({
            success: false,
            error: 'MULTIPLE_FACES_DETECTED',
            message: 'Voting session terminated: Multiple face detection after maximum attempts'
          });
          setError('Multiple faces detected repeatedly. Session terminated for security.');
          return;
        }
      }

      // 2) Full verification - ensure challenge type is valid
      const challengeType = challenge?.type || 'blink'; // fallback to 'blink' if no challenge set
      
      console.log('🔍 Making multi-face-verify request:', {
        sessionId: sessionId?.substring(0, 8) + '...', // log partial session ID
        challengeType,
        stepNumber: currentStep + 1,
        hasImageData: !!imageData,
        framesCount: frames.length,
        voterId: voterId ? voterId.substring(0, 8) + '...' : 'not provided'
      });
      
      const verifyResponse = await axios.post(
        apiURL('/api/biometric/multi-face-verify'),
        {
          sessionId,
          imageData,
          frames,
          challengeType,
          stepNumber: currentStep + 1,
          voterId,
          previousFaces: verifiedFaces.map((f) => f.faceId)
        },
        { timeout: 20000 }
      );

      const data = verifyResponse?.data || {};
      const { success: ok } = data;
      
      // Handle new backend response format where data is nested
      const responseData = data.data || data;
      const { isLive, isUnique, faceMatch, faceId, faceConfidence, otpSent, nextStep } = responseData;
      const confidence = faceConfidence || responseData.confidence;

      // SECURITY FIX: Only proceed to OTP if face verification actually passed
      // MULTI-METHOD VERIFICATION: Majority consensus with practical thresholds
      if (ok && otpSent && nextStep === 'otp_verification' && 
          responseData.faceMatch === true && 
          confidence >= 40 && // Practical security threshold (matches backend 40%)
          responseData.isLive === true) {
        console.log('✅ Face verification PASSED - OTP has been sent');
        requestInProgressRef.current = false;
        stopCamera();
        onAuthComplete?.({ 
          success: true, 
          requiresOTP: true,
          sessionId,
          message: data.message || 'Face verification successful! Please enter the OTP sent to your phone.',
          data: responseData
        });
        return;
      }

      if (ok && isLive && isUnique && faceMatch && faceId) {
        const conf = safeParseNumber(confidence) ?? 0;
        const newVerifiedFace = {
          faceId,
          challenge: challenge?.type || 'unknown',
          timestamp: new Date().toISOString(),
          confidence: conf
        };

        const updatedFaces = [...verifiedFaces, newVerifiedFace];
        setVerifiedFaces(updatedFaces);
        setSuccess(`Face ${currentStep + 1} verified successfully! Confidence: ${conf}%`);
        setRetryCount(0); // Reset retry count on successful verification

        if (updatedFaces.length >= requiredFaces) {
          delayedNextTimerRef.current = setTimeout(() => {
            onAuthComplete?.({ success: true, verifiedFaces: updatedFaces, sessionId });
          }, 1200);
        } else {
          delayedNextTimerRef.current = setTimeout(() => {
            if (!isMountedRef.current) return;
            setCurrentStep((s) => s + 1);
            setSuccess('');
            setChallenge(null);
          }, 1200);
        }
      } else if (ok && responseData.faceMatch === false) {
        // SECURITY: Explicit face verification failure - block access
        console.log('❌ SECURITY: Face verification FAILED - Access DENIED');
        console.log('🚨 SECURITY ALERT: Unauthorized access attempt detected', {
          voterId: voterId?.substring(0, 8) + '...',
          confidence: confidence,
          faceMatch: responseData.faceMatch,
          timestamp: new Date().toISOString()
        });
        const errorData = {
          step: 'face_recognition',
          message: 'Your face does not match the registered voter profile.',
          confidence: confidence || 0
        };
        setError(errorData);
        setErrorType('FACE_VERIFICATION_FAILED');
        setRetryCount(prev => prev + 1);
      } else if (ok && isUnique === false) {
        const errorData = {
          step: 'uniqueness_check',
          message: 'This face has already been verified. Please use a different person.'
        };
        setError(errorData);
        setErrorType('DUPLICATE_FACE');
      } else if (ok && isLive === false) {
        const errorData = {
          step: 'liveness_detection',
          message: 'Liveness check failed. Please perform the requested action naturally.',
          livenessScore: responseData.livenessScore || 0
        };
        setError(errorData);
        setErrorType('LIVENESS_FAILED');
        setRetryCount(prev => prev + 1);
      } else {
        // SECURITY: Any other case should be treated as failure
        console.log('❌ SECURITY: Unhandled verification response - treating as FAILURE');
        console.log('Response data:', { ok, responseData, faceMatch: responseData?.faceMatch, otpSent });
        
        const errorMsg = data?.message || 'Face verification failed. Please try again.';
        if (retryCount < maxRetries) {
          setError(`${errorMsg} Attempt ${retryCount + 1} of ${maxRetries}.`);
          setRetryCount(prev => prev + 1);
          setTimeout(() => {
            if (isMountedRef.current) {
              setError('');
              setCountdown(3);
            }
          }, 3000);
        } else {
          setError(`${errorMsg} Maximum attempts reached. Session terminated for security.`);
        }
      }
    } catch (err) {
      console.error('😨 MultiFaceAuth error:', {
        status: err?.response?.status,
        statusText: err?.response?.statusText,
        responseData: err?.response?.data,
        message: err?.message,
        code: err?.code
      });
      
      // Create structured error data based on the error type
      let errorData = {};
      let errorType = 'NETWORK_ERROR';
      
      // EMERGENCY LOCKDOWN HANDLING
      if (err?.response?.status === 403) {
        const backendError = err.response.data;
        if (backendError?.lockdown === true) {
          console.log('🚨 EMERGENCY LOCKDOWN: System is in maximum security mode');
          errorData = {
            message: '🚨 Emergency Security Mode Active\n\nBiometric verification is temporarily restricted for security reasons. Please contact the administrator for assistance.',
            step: 'emergency_lockdown',
            lockdown: true,
            isEmergency: true
          };
          errorType = 'EMERGENCY_LOCKDOWN';
          // Stop camera and disable further attempts
          stopCamera();
        } else {
          errorData = {
            message: 'Access denied. Please ensure you are an authorized voter.',
            step: 'access_denied'
          };
          errorType = 'ACCESS_DENIED';
        }
      } else if (err?.response?.data) {
        const backendError = err.response.data;
        errorData = backendError;
        
        // Categorize the error based on backend response
        if (backendError.step) {
          errorType = backendError.step.toUpperCase();
        } else if (backendError.message) {
          const message = backendError.message.toLowerCase();
          if (message.includes('no face')) {
            errorType = 'NO_FACE_DETECTED';
          } else if (message.includes('multiple face')) {
            errorType = 'MULTIPLE_FACES';
          } else if (message.includes('liveness')) {
            errorType = 'LIVENESS_FAILED';
          } else if (message.includes('face verification failed') || message.includes('match')) {
            errorType = 'FACE_VERIFICATION_FAILED';
          }
        }
      } else if (err?.response?.status === 400) {
        errorData = {
          message: 'Verification failed. Please ensure good lighting and camera positioning.',
          step: 'general_error'
        };
        errorType = 'GENERAL_ERROR';
      } else if (err?.code === 'ERR_NETWORK') {
        errorData = {
          message: 'Network connection failed. Please check your internet connection.',
          step: 'network_error'
        };
        errorType = 'NETWORK_ERROR';
      } else {
        errorData = {
          message: err?.message || 'An unexpected error occurred during verification.',
          step: 'service_error'
        };
        errorType = 'SERVICE_ERROR';
      }
      
      setError(errorData);
      setErrorType(errorType);
    } finally {
      // Clear request in progress flag
      requestInProgressRef.current = false;
      
      if (!isMountedRef.current) return;
      setIsLoading(false);
      setCountdown(0);
      setIsCapturing(false);
    }
  };

  const resetVerification = () => {
    clearTimers();
    setVerifiedFaces([]);
    setCurrentStep(0);
    setError('');
    setErrorType(null);
    setSuccess('');
    setChallenge(null);
    setIsCapturing(false);
    setCountdown(0);
    if (!streamRef.current) startCamera();
  };

  const skipCurrentFace = () => {
    if (verifiedFaces.length === 0) return;
    if (currentStep + 1 >= requiredFaces) return; // don't overshoot last step
    setCurrentStep((s) => s + 1);
    setChallenge(null);
    setError('');
    setErrorType(null);
    setSuccess('');
  };

  // Pause/resume camera on tab visibility changes (saves CPU, avoids weird states)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        // do not fully stop (to avoid re-prompt); just pause the video element
        try { videoRef.current?.pause?.(); } catch (_) {}
      } else {
        try { videoRef.current?.play?.(); } catch (_) {}
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div className="multi-face-auth">
      <div className="auth-header">
        <h2>Multi-Face Authentication</h2>
        <p>
          Secure voting requires verification of {requiredFaces} unique face{requiredFaces > 1 ? 's' : ''}
        </p>

        <div className="progress-indicator" aria-label="Verification progress">
          {Array.from({ length: requiredFaces }, (_, index) => (
            <div
              key={index}
              className={`progress-step ${
                index < verifiedFaces.length ? 'completed' : index === currentStep ? 'active' : 'pending'
              }`}
            >
              {index < verifiedFaces.length ? '✓' : index + 1}
            </div>
          ))}
        </div>
      </div>

      {error && (
        <FaceVerificationErrorDisplay
          error={error}
          errorType={errorType}
          challengeType={challenge?.type}
          onRetry={() => {
            setError('');
            if (retryCount < maxRetries) {
              setTimeout(() => startVerification(), 1000);
            }
          }}
          onCancel={() => {
            setError('');
            resetVerification();
          }}
          onRefresh={() => window.location.reload()}
          onContactSupport={() => {
            // You can implement contact support functionality here
            alert('Please contact support at support@securevoter.com');
          }}
          retryCount={retryCount}
          maxRetries={maxRetries}
        />
      )}
      {success && <div className="success-message" role="status">{success}</div>}

      <div className="camera-section">
        <div className="camera-container">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={onVideoLoaded}
            className="camera-feed"
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {countdown > 0 && (
            <div className="countdown-overlay" aria-live="polite">
              <div className="countdown-number">{countdown}</div>
              <div className="countdown-text">Get ready...</div>
            </div>
          )}

          {isLoading && (
            <div className="loading-overlay" aria-live="polite">
              <div className="loading-spinner"></div>
              <div className="loading-text">Verifying face...</div>
            </div>
          )}

          {!cameraReady && !error && (
            <div className="loading-overlay" aria-live="polite">
              <div className="loading-text">Initializing camera…</div>
            </div>
          )}
        </div>

        {challenge && !isLoading && (
          <div className="challenge-instruction">
            <h3>Step {currentStep + 1} of {requiredFaces}</h3>
            <p>{challenge.instruction}</p>
            <div className="challenge-timer">Duration: {challenge.duration} seconds</div>
          </div>
        )}
      </div>

      <div className="verification-controls">
        {!challenge && !isLoading && currentStep < requiredFaces && (
          <button
            onClick={startVerification}
            className="start-verification-btn"
            disabled={!cameraReady || isCapturing}
          >
            {currentStep === 0 ? 'Start Verification' : `Verify Face ${currentStep + 1}`}
          </button>
        )}

        {verifiedFaces.length < requiredFaces && (
          <div className="control-buttons">
            <button onClick={resetVerification} className="reset-btn" disabled={isLoading}>Reset All</button>
            {verifiedFaces.length > 0 && (
              <button onClick={skipCurrentFace} className="skip-btn" disabled={isLoading}>Skip Current</button>
            )}
          </div>
        )}
      </div>

      {verifiedFaces.length > 0 && (
        <div className="verified-faces">
          <h3>Verified Faces ({verifiedFaces.length}/{requiredFaces})</h3>
          <div className="faces-list">
            {verifiedFaces.map((face, index) => (
              <div key={face.faceId || `${face.timestamp}-${index}`} className="verified-face-item">
                <div className="face-info">
                  <span className="face-number">Face {index + 1}</span>
                  <span className="face-confidence">{face.confidence}% confidence</span>
                </div>
                <div className="face-details">
                  <span className="challenge-type">{face.challenge}</span>
                  <span className="timestamp">{new Date(face.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {verifiedFaces.length >= requiredFaces && (
        <div className="completion-message">
          <div className="success-icon" aria-hidden>🎉</div>
          <h3>All Faces Verified Successfully!</h3>
          <p>Proceeding to voting interface...</p>
        </div>
      )}
    </div>
  );
};

MultiFaceAuth.propTypes = {
  onAuthComplete: PropTypes.func,
  requiredFaces: PropTypes.number,
  sessionId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  /** Optional: base URL for your API, e.g. "http://localhost:5001" */
  apiBase: PropTypes.string
};

export default MultiFaceAuth;

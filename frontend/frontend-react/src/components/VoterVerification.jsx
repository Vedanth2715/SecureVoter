import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import { verifyFaceWithSecurity, checkLivenessWithSecurity } from '../services/securityService';
import { sendOTP, verifyOTP, getOTPRemainingTime } from '../services/authService';
import { dataURLtoBlob } from '../utils/base64Utils';
import FaceVerificationErrorDisplay from './FaceVerificationErrorDisplay';
import './VoterVerification.css';

const VoterVerification = ({ voterId, onVerificationComplete }) => {
  const [step, setStep] = useState('face-verification'); // face-verification, liveness-check, otp-verification
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorType, setErrorType] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);
  const [otpValue, setOtpValue] = useState('');
  const [remainingTime, setRemainingTime] = useState(60); // 60 seconds for OTP
  const [livenessChallenge, setLivenessChallenge] = useState('smile'); // smile, blink, turn-head
  const [mobileNumber, setMobileNumber] = useState('');
  
  const webcamRef = useRef(null);
  const timerRef = useRef(null);
  
  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);
  
  // Start OTP timer
  const startOtpTimer = () => {
    // Clear any existing timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    
    setRemainingTime(60);
    
    timerRef.current = setInterval(() => {
      setRemainingTime(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };
  
  // Handle face verification
  const handleFaceVerification = async () => {
    if (!webcamRef.current) {
      setError('Webcam not available');
      return;
    }
    
    try {
      setIsLoading(true);
      setError('');
      setErrorType(null);
      
      const imageSrc = webcamRef.current.getScreenshot();
      
      // Convert base64 to blob using CSP-compliant utility
      const blob = dataURLtoBlob(imageSrc);
      const imageFile = new File([blob], 'face-verification.jpg', { type: 'image/jpeg' });
      
      // Verify face with security checks
      const result = await verifyFaceWithSecurity(voterId, imageFile);
      
      if (result.success && result.match) {
        // Reset retry count on success
        setRetryCount(0);
        // Move to liveness check
        setStep('liveness-check');
        // Randomly select a liveness challenge
        const challenges = ['smile', 'blink', 'turn-head'];
        setLivenessChallenge(challenges[Math.floor(Math.random() * challenges.length)]);
      } else {
        // Create structured error data
        const errorData = {
          step: 'face_verification',
          message: result.message || 'Face verification failed. Please try again.',
          confidence: result.confidence || 0
        };
        setError(errorData);
        setErrorType('FACE_VERIFICATION_FAILED');
        setRetryCount(prev => prev + 1);
      }
    } catch (error) {
      // Handle different types of errors
      let errorData = {};
      let errorType = 'GENERAL_ERROR';
      
      if (error.response?.data) {
        errorData = error.response.data;
        if (error.response.data.step) {
          errorType = error.response.data.step.toUpperCase();
        }
      } else {
        errorData = {
          step: 'network_error',
          message: error.message || 'Face verification failed due to a technical error.'
        };
        errorType = 'NETWORK_ERROR';
      }
      
      setError(errorData);
      setErrorType(errorType);
      setRetryCount(prev => prev + 1);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle liveness check
  const handleLivenessCheck = async () => {
    if (!webcamRef.current) {
      setError('Webcam not available');
      return;
    }
    
    try {
      setIsLoading(true);
      setError('');
      
      const imageSrc = webcamRef.current.getScreenshot();
      
      // Convert base64 to blob using CSP-compliant utility
      const blob = dataURLtoBlob(imageSrc);
      const imageFile = new File([blob], 'liveness-check.jpg', { type: 'image/jpeg' });
      
      // Check liveness with security
      const result = await checkLivenessWithSecurity(imageFile, livenessChallenge);
      
      if (result.success && result.liveness) {
        // Reset retry count on success
        setRetryCount(0);
        // Move to OTP verification
        setStep('otp-verification');
        // Send OTP
        await handleSendOTP();
      } else {
        const errorData = {
          step: 'liveness_detection',
          message: result.message || 'Liveness check failed. Please perform the requested action naturally.',
          livenessScore: result.score || 0
        };
        setError(errorData);
        setErrorType('LIVENESS_FAILED');
        setRetryCount(prev => prev + 1);
      }
    } catch (error) {
      const errorData = {
        step: 'liveness_error',
        message: error.message || 'Liveness check failed due to a technical error.'
      };
      setError(errorData);
      setErrorType('LIVENESS_SERVICE_ERROR');
      setRetryCount(prev => prev + 1);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle send OTP
  const handleSendOTP = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      // Send OTP to the voter's mobile number
      const result = await sendOTP(voterId, mobileNumber);
      
      if (result.success) {
        // Start OTP timer
        startOtpTimer();
      } else {
        setError(result.message || 'Failed to send OTP');
      }
    } catch (error) {
      setError(error.message || 'Failed to send OTP');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle verify OTP
  const handleVerifyOTP = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      // Verify OTP
      const result = await verifyOTP(voterId, otpValue);
      
      if (result.success) {
        // Verification complete
        if (onVerificationComplete) {
          onVerificationComplete(true);
        }
      } else {
        setError(result.message || 'Invalid OTP');
      }
    } catch (error) {
      setError(error.message || 'Failed to verify OTP');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Render face verification step
  const renderFaceVerification = () => (
    <div className="face-verification-container">
      <h2>Face Verification</h2>
      <p>Please position your face in the frame for verification</p>
      
      <div className="webcam-container">
        <Webcam
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: 480,
            height: 360,
            facingMode: "user"
          }}
        />
      </div>
      
      <button 
        onClick={handleFaceVerification}
        disabled={isLoading}
        className="verification-button"
      >
        {isLoading ? 'Verifying...' : 'Verify Face'}
      </button>
      
      {error && (
        <FaceVerificationErrorDisplay
          error={error}
          errorType={errorType}
          challengeType={null}
          onRetry={() => {
            setError('');
            setErrorType(null);
            if (retryCount < maxRetries) {
              setTimeout(() => handleFaceVerification(), 1000);
            }
          }}
          onCancel={() => {
            setError('');
            setErrorType(null);
            // You could navigate back or close the verification
          }}
          onRefresh={() => window.location.reload()}
          onContactSupport={() => {
            alert('Please contact support at support@securevoter.com');
          }}
          retryCount={retryCount}
          maxRetries={maxRetries}
        />
      )}
    </div>
  );
  
  // Render liveness check step
  const renderLivenessCheck = () => (
    <div className="liveness-check-container">
      <h2>Liveness Check</h2>
      <p>Please {getLivenessInstructions()} to verify you are a real person</p>
      
      <div className="webcam-container">
        <Webcam
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: 480,
            height: 360,
            facingMode: "user"
          }}
        />
      </div>
      
      <button 
        onClick={handleLivenessCheck}
        disabled={isLoading}
        className="verification-button"
      >
        {isLoading ? 'Checking...' : 'Verify Liveness'}
      </button>
      
      {error && (
        <FaceVerificationErrorDisplay
          error={error}
          errorType={errorType}
          challengeType={livenessChallenge}
          onRetry={() => {
            setError('');
            setErrorType(null);
            if (retryCount < maxRetries) {
              setTimeout(() => handleLivenessCheck(), 1000);
            }
          }}
          onCancel={() => {
            setError('');
            setErrorType(null);
            setStep('face-verification'); // Go back to face verification
          }}
          onRefresh={() => window.location.reload()}
          onContactSupport={() => {
            alert('Please contact support at support@securevoter.com');
          }}
          retryCount={retryCount}
          maxRetries={maxRetries}
        />
      )}
    </div>
  );
  
  // Get liveness instructions based on challenge
  const getLivenessInstructions = () => {
    switch (livenessChallenge) {
      case 'smile':
        return 'smile at the camera';
      case 'blink':
        return 'blink your eyes a few times';
      case 'turn-head':
        return 'turn your head slightly to the left and right';
      default:
        return 'follow the instructions';
    }
  };
  
  // Render OTP verification step
  const renderOtpVerification = () => (
    <div className="otp-verification-container">
      <h2>OTP Verification</h2>
      <p>Enter the OTP sent to your registered mobile number</p>
      
      <div className="mobile-input-container">
        <input
          type="text"
          value={mobileNumber}
          onChange={(e) => setMobileNumber(e.target.value)}
          placeholder="Enter your mobile number"
          disabled={remainingTime > 0}
          className="mobile-input"
        />
        
        <button 
          onClick={handleSendOTP}
          disabled={isLoading || remainingTime > 0 || !mobileNumber}
          className="send-otp-button"
        >
          {isLoading ? 'Sending...' : remainingTime > 0 ? `Resend in ${remainingTime}s` : 'Send OTP'}
        </button>
      </div>
      
      <div className="otp-input-container">
        <input
          type="text"
          value={otpValue}
          onChange={(e) => setOtpValue(e.target.value)}
          placeholder="Enter OTP"
          className="otp-input"
        />
        
        <button 
          onClick={handleVerifyOTP}
          disabled={isLoading || otpValue.length < 4}
          className="verify-otp-button"
        >
          {isLoading ? 'Verifying...' : 'Verify OTP'}
        </button>
      </div>
      
      {error && <p className="error-message">{error}</p>}
    </div>
  );
  
  // Render based on current step
  return (
    <div className="voter-verification-container">
      {step === 'face-verification' && renderFaceVerification()}
      {step === 'liveness-check' && renderLivenessCheck()}
      {step === 'otp-verification' && renderOtpVerification()}
    </div>
  );
};

export default VoterVerification;
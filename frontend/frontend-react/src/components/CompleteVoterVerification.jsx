import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import { verifyVoterComplete } from '../services/securityService';
import { sendOTP, verifyOTP } from '../services/authService';
import { VotingIcons } from '../assets/voting-icons';
import IconComponent from '../components/IconComponent';
import { processWebcamScreenshot, extractBase64, createDataURL } from '../utils/imageUtils';
import '../styles/modern-voting-theme.css';
import './CompleteVoterVerification.css';

const CompleteVoterVerification = ({ voterId, onVerificationComplete }) => {
  const [currentStep, setCurrentStep] = useState('biometric'); // biometric, otp-verification, completed
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Biometric verification states
  const [livenessChallenge, setLivenessChallenge] = useState('blink');
  const [verificationResult, setVerificationResult] = useState(null);
  
  // OTP states
  const [otpValue, setOtpValue] = useState('');
  const [remainingTime, setRemainingTime] = useState(0);
  const [canResendOTP, setCanResendOTP] = useState(true);
  
  const webcamRef = useRef(null);
  const timerRef = useRef(null);
  
  // Challenge types and instructions
  const challenges = [
    { type: 'blink', instruction: 'Blink your eyes a few times', icon: '👀' },
    { type: 'smile', instruction: 'Smile at the camera', icon: '😊' },
    { type: 'turn_head', instruction: 'Turn your head slightly left and right', icon: '↔️' }
  ];
  
  // Get current challenge details
  const getCurrentChallenge = () => {
    return challenges.find(c => c.type === livenessChallenge) || challenges[0];
  };
  
  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);
  
  // Generate new random challenge using secure randomness
  const generateNewChallenge = () => {
    let randomIndex;
    if (window.crypto && window.crypto.getRandomValues) {
      // Use Web Crypto API for secure random generation
      const array = new Uint32Array(1);
      window.crypto.getRandomValues(array);
      randomIndex = array[0] % challenges.length;
    } else {
      // Fallback to Math.random (less secure but still functional)
      randomIndex = Math.floor(Math.random() * challenges.length);
    }
    setLivenessChallenge(challenges[randomIndex].type);
  };
  
  // Convert webcam screenshot with comprehensive processing
  const getImageFromWebcam = () => {
    if (!webcamRef.current) return null;
    
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return null;
    
    try {
      // Use new image processing utilities
      const processed = processWebcamScreenshot(imageSrc);
      
      if (!processed.success) {
        console.error('Failed to process webcam screenshot:', processed.error);
        return null;
      }
      
      // For backend integration, we'll send the data URL directly
      // Backend will handle the conversion
      return imageSrc;
      
    } catch (error) {
      console.error('Error processing webcam image:', error);
      return null;
    }
  };
  
  // Handle complete biometric verification
  const handleBiometricVerification = async () => {
    try {
      setIsLoading(true);
      setError('');
      setSuccess('');
      
      const imageDataURL = getImageFromWebcam();
      if (!imageDataURL) {
        setError('Could not capture image from webcam. Please ensure camera is working.');
        return;
      }
      
      console.log('Starting biometric verification for voter:', voterId);
      console.log('Challenge type:', livenessChallenge);
      
      // Perform complete verification through backend proxy
      const result = await verifyVoterComplete(voterId, imageDataURL, livenessChallenge);
      
      if (result.success && result.voter_verified) {
        setVerificationResult(result);
        setSuccess('Biometric verification successful! Proceeding to OTP verification...');
        
        // Generate and send OTP after successful biometric verification
        setTimeout(() => {
          setCurrentStep('otp-verification');
          // OTP is already sent by backend, so we just start the timer
          startOtpTimer();
          setSuccess('OTP has been sent to your registered mobile number.');
        }, 2000);
      } else {
        // Enhanced error handling with specific error codes
        let errorMessage = result.message || 'Biometric verification failed';
        let shouldRetry = true;
        
        // Handle specific error codes
        switch (result.error_code) {
          case 'FACE_NOT_REGISTERED':
            errorMessage = 'Face biometric not registered. Please contact administrator.';
            shouldRetry = false;
            break;
          case 'FACE_MISMATCH':
            errorMessage = 'Face does not match registered biometric. Please ensure proper lighting and positioning.';
            break;
          case 'LIVENESS_FAILED':
            errorMessage = `Liveness detection failed. Please ${getCurrentChallenge().instruction} clearly.`;
            break;
          case 'MULTIPLE_FACES':
            errorMessage = 'Multiple faces detected. Please ensure only one person is visible.';
            break;
          case 'IMAGE_DECODE_ERROR':
            errorMessage = 'Image processing error. Please try capturing again with better lighting.';
            break;
          default:
            if (result.details) {
              const details = result.details;
              if (!details.face_match) {
                errorMessage = 'Face recognition failed. Please ensure proper positioning and lighting.';
              } else if (!details.liveness_check) {
                errorMessage = `Liveness check failed. Please ${getCurrentChallenge().instruction} clearly.`;
              } else if (details.face_count !== 1) {
                errorMessage = `${details.face_count} faces detected. Only 1 face should be visible.`;
              }
            }
        }
        
        setError(errorMessage);
        
        // Generate new challenge for retry if appropriate
        if (shouldRetry) {
          generateNewChallenge();
        }
      }
    } catch (error) {
      console.error('Biometric verification error:', error);
      
      let errorMessage = 'Biometric verification failed';
      let shouldRetry = true;
      
      // Handle network and service errors
      if (error.code === 'ERR_NETWORK' || error.code === 'NETWORK_ERROR') {
        errorMessage = 'Network connection failed. Please check your internet connection and try again.';
      } else if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        errorMessage = 'Verification timeout. Please try again with better network connection.';
      } else if (error.response) {
        // Server responded with error status
        const status = error.response.status;
        const responseData = error.response.data;
        
        switch (status) {
          case 400:
            errorMessage = responseData.message || 'Invalid request. Please ensure image is clear and try again.';
            break;
          case 401:
            errorMessage = 'Authentication expired. Please log in again.';
            shouldRetry = false;
            // Optionally redirect to login
            break;
          case 403:
            errorMessage = 'Access denied. Please contact administrator.';
            shouldRetry = false;
            break;
          case 404:
            errorMessage = 'Voter not found. Please verify your voter ID.';
            shouldRetry = false;
            break;
          case 429:
            errorMessage = 'Too many attempts. Please wait before trying again.';
            shouldRetry = false;
            break;
          case 500:
          case 502:
          case 503:
            errorMessage = 'Service temporarily unavailable. Please try again in a moment.';
            break;
          default:
            errorMessage = responseData.message || `Server error (${status}). Please try again.`;
        }
      } else {
        errorMessage = error.message || 'An unexpected error occurred. Please try again.';
      }
      
      setError(errorMessage);
      
      if (shouldRetry) {
        generateNewChallenge();
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  // Start OTP timer
  const startOtpTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    
    setRemainingTime(60);
    setCanResendOTP(false);
    
    timerRef.current = setInterval(() => {
      setRemainingTime(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setCanResendOTP(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };
  
  // Handle send OTP
  const handleSendOTP = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      // Since face recognition generates OTP automatically, we simulate this
      // In your actual implementation, this should be handled by backend
      startOtpTimer();
      setSuccess('OTP generated and ready for verification (simulated for demo)');
    } catch (error) {
      console.error('Send OTP error:', error);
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
        setSuccess('OTP verified successfully! Voter verification complete.');
        setCurrentStep('completed');
        
        // Complete verification
        setTimeout(() => {
          if (onVerificationComplete) {
            onVerificationComplete({
              success: true,
              biometricResult: verificationResult,
              otpVerified: true,
              timestamp: new Date().toISOString()
            });
          }
        }, 1500);
      } else {
        setError(result.message || 'Invalid OTP. Please try again.');
      }
    } catch (error) {
      console.error('OTP verification error:', error);
      setError(error.message || 'OTP verification failed');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Retry biometric verification
  const handleRetryBiometric = () => {
    setError('');
    setSuccess('');
    generateNewChallenge();
  };
  
  // Render biometric verification step
  const renderBiometricStep = () => {
    const challenge = getCurrentChallenge();
    
    return (
      <div className="biometric-modern fade-in">
        <div className="biometric-header">
          <h2 className="font-display">Biometric Verification</h2>
          <p>Complete face recognition, liveness detection, and security checks</p>
        </div>
        
        {/* Security Status Indicators */}
        <div className="flex justify-center gap-lg mb-xl">
          <div className="status-indicator status-info">
            <IconComponent icon="shield" size="16" />
            <span>Multi-Face Detection</span>
          </div>
          <div className="status-indicator status-info">
            <IconComponent icon="biometric" size="16" />
            <span>Face Recognition</span>
          </div>
          <div className="status-indicator status-info">
            <IconComponent icon="verification" size="16" />
            <span>Liveness Check</span>
          </div>
        </div>
        
        {/* Liveness Challenge Instruction */}
        <div className="challenge-instruction-modern">
          <span className="text-xl mr-sm">{challenge.icon}</span>
          <span>Please {challenge.instruction}</span>
        </div>
        
        {/* Webcam Container */}
        <div className="camera-container-modern">
          <Webcam
            audio={false}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            videoConstraints={{
              width: 640,
              height: 480,
              facingMode: "user"
            }}
            className="camera-feed-modern"
          />
          <div className="camera-overlay">
            <div className="text-white text-center">
              <IconComponent icon="biometric" size="48" className="mb-sm" />
              <p>Position your face in the center</p>
            </div>
          </div>
        </div>
        
        {/* Action Buttons */}
        <div className="flex justify-center gap-md mt-xl">
          <button 
            onClick={handleBiometricVerification}
            disabled={isLoading}
            className="btn-modern btn-primary btn-lg"
          >
            {isLoading ? (
              <span className="flex items-center gap-sm">
                <div className="spinner-modern"></div>
                Verifying...
              </span>
            ) : (
              <span className="flex items-center gap-sm">
                <IconComponent icon="verification" size="20" />
                Start Verification
              </span>
            )}
          </button>
          
          <button 
            onClick={handleRetryBiometric}
            disabled={isLoading}
            className="btn-modern btn-outline btn-lg"
          >
            <span className="flex items-center gap-sm">
              <IconComponent icon="info" size="20" />
              New Challenge
            </span>
          </button>
        </div>
        
        {/* Status Messages */}
        {error && (
          <div className="alert-modern alert-error mt-lg">
            <IconComponent icon="error" size="20" />
            <span>{error}</span>
          </div>
        )}
        
        {success && (
          <div className="alert-modern alert-success mt-lg">
            <IconComponent icon="check" size="20" />
            <span>{success}</span>
          </div>
        )}
      </div>
    );
  };
  
  // Render OTP verification step
  const renderOtpStep = () => (
    <div className="form-modern fade-in">
      <div className="text-center mb-xl">
        <IconComponent icon="ballot" size="64" className="mb-lg" />
        <h2 className="font-display text-2xl mb-sm">OTP Verification</h2>
        <p className="text-gray-600">Enter the verification code to complete authentication</p>
      </div>
      
      {/* Verification Progress */}
      <div className="flex items-center justify-center gap-md mb-xl">
        <div className="status-indicator status-success">
          <IconComponent icon="check" size="16" />
          <span>Biometric Passed</span>
        </div>
        <div className="status-indicator status-info">
          <IconComponent icon="ballot" size="16" />
          <span>OTP Verification</span>
        </div>
      </div>
      
      {/* OTP Input */}
      <div className="form-group-modern">
        <label className="form-label-modern">Verification Code</label>
        <input
          type="text"
          value={otpValue}
          onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="Enter 6-digit OTP"
          className="form-input-modern text-center text-xl"
          maxLength="6"
          disabled={isLoading}
        />
      </div>
      
      {/* Timer */}
      {remainingTime > 0 && (
        <div className="text-center mb-lg">
          <p className="text-sm text-gray-600">
            Code expires in: <span className="font-semibold text-trust-gold">{remainingTime}s</span>
          </p>
        </div>
      )}
      
      {/* Action Buttons */}
      <div className="flex justify-center gap-md">
        <button 
          onClick={handleVerifyOTP}
          disabled={isLoading || otpValue.length !== 6}
          className="btn-modern btn-primary btn-lg"
        >
          {isLoading ? (
            <span className="flex items-center gap-sm">
              <div className="spinner-modern"></div>
              Verifying...
            </span>
          ) : (
            <span className="flex items-center gap-sm">
              <IconComponent icon="check" size="20" />
              Verify OTP
            </span>
          )}
        </button>
        
        <button 
          onClick={handleSendOTP}
          disabled={isLoading || !canResendOTP}
          className="btn-modern btn-outline btn-lg"
        >
          <span className="flex items-center gap-sm">
            <IconComponent icon="info" size="20" />
            {canResendOTP ? 'Resend OTP' : `Resend in ${remainingTime}s`}
          </span>
        </button>
      </div>
      
      {/* Status Messages */}
      {error && (
        <div className="alert-modern alert-error mt-lg">
          <IconComponent icon="error" size="20" />
          <span>{error}</span>
        </div>
      )}
      
      {success && (
        <div className="alert-modern alert-success mt-lg">
          <IconComponent icon="check" size="20" />
          <span>{success}</span>
        </div>
      )}
    </div>
  );
  
  // Render completion step
  const renderCompletionStep = () => (
    <div className="text-center fade-in">
      <div className="card-modern">
        <div className="mb-xl">
          <IconComponent icon="verification" size="96" className="mb-lg text-democracy-green" />
          <h2 className="font-display text-3xl mb-sm text-democracy-green">Verification Complete!</h2>
          <p className="text-lg text-gray-600">You have successfully passed all security checks</p>
        </div>
        
        {/* Security Status Summary */}
        <div className="grid gap-md mb-xl">
          <div className="status-indicator status-success">
            <IconComponent icon="check" size="16" />
            <span>Face Recognition: Verified</span>
          </div>
          <div className="status-indicator status-success">
            <IconComponent icon="check" size="16" />
            <span>Liveness Detection: Passed</span>
          </div>
          <div className="status-indicator status-success">
            <IconComponent icon="check" size="16" />
            <span>Multi-Face Security: Confirmed</span>
          </div>
          <div className="status-indicator status-success">
            <IconComponent icon="check" size="16" />
            <span>OTP Verification: Complete</span>
          </div>
        </div>
        
        {verificationResult && (
          <div className="text-sm text-gray-600 mt-lg">
            <p>Verification completed at: {new Date().toLocaleString()}</p>
            <p>Confidence Score: {(verificationResult.verification_details?.face_confidence * 100).toFixed(1)}%</p>
          </div>
        )}
      </div>
    </div>
  );
  
  // Main render
  return (
    <div className="dashboard-modern min-h-screen">
      <div className="dashboard-main">
        <div className="max-w-2xl mx-auto">
          {currentStep === 'biometric' && renderBiometricStep()}
          {currentStep === 'otp-verification' && renderOtpStep()}
          {currentStep === 'completed' && renderCompletionStep()}
        </div>
      </div>
    </div>
  );
};

export default CompleteVoterVerification;

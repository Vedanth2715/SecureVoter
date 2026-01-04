import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import MultiFaceAuth from '../components/MultiFaceAuth';
import OTPVerification from '../components/OTPVerification';
import { clearAdminSession } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-toastify';
import './VoterLogin.css';

const VoterLogin = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [voterId, setVoterId] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [securityStep, setSecurityStep] = useState('initial');
  const [sessionId, setSessionId] = useState('');
  const [sessionStartTime, setSessionStartTime] = useState(null);
  const [timerActive, setTimerActive] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(300); // 5 minutes in seconds
  // Store the validated voter data from the backend
  const [validatedVoter, setValidatedVoter] = useState(null);
  
  // Generate a valid 64-character hex session ID on component mount
  useEffect(() => {
    // Generate a cryptographically secure random 32-byte (64 hex chars) session ID
    // Ensure it starts with a digit (0-9) for biometric service compatibility
    const generateSecureSessionId = () => {
      // Use crypto.getRandomValues if available for better security
      if (window.crypto && window.crypto.getRandomValues) {
        const buffer = new Uint8Array(32); // 32 bytes = 64 hex chars
        window.crypto.getRandomValues(buffer);
        let sessionId = Array.from(buffer)
          .map(byte => byte.toString(16).padStart(2, '0'))
          .join('');
        
        // Ensure first character is a digit (0-9)
        const firstChar = sessionId.charAt(0);
        if (!/[0-9]/.test(firstChar)) {
          // Replace first character with a random digit
          const randomDigit = Math.floor(Math.random() * 10).toString();
          sessionId = randomDigit + sessionId.substring(1);
        }
        
        return sessionId;
      } else {
        // Fallback with less security - always start with a digit
        let result = Math.floor(Math.random() * 10).toString(); // Start with digit
        const hexChars = '0123456789abcdef';
        for (let i = 1; i < 64; i++) {
          result += hexChars.charAt(Math.floor(Math.random() * 16));
        }
        return result;
      }
    };
    
    setSessionId(generateSecureSessionId());
  }, []);

  // Timer effect for the 5-minute voting window
  useEffect(() => {
    let interval;
    if (timerActive && timeRemaining > 0) {
      interval = setInterval(() => {
        setTimeRemaining(prevTime => {
          const newTime = prevTime - 1;
          if (newTime <= 0) {
            // Time expired, end session
            clearInterval(interval);
            handleSessionTimeout();
            return 0;
          }
          return newTime;
        });
      }, 1000);
    } else if (timeRemaining <= 0) {
      handleSessionTimeout();
    }
    return () => clearInterval(interval);
  }, [timerActive, timeRemaining]);

  const handleSessionTimeout = () => {
    // Only show toast for session timeout as it's critical
    toast.error('Your voting session has expired. Please login again.');
    setSecurityStep('initial');
    setTimerActive(false);
    setTimeRemaining(300);
    navigate('/');
  };

  const handleInitialSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    // Basic validation
    if (!voterId.trim() || !mobileNumber.trim()) {
      setError('Please enter both Voter ID and Mobile Number');
      setIsLoading(false);
      return;
    }

    // Validate mobile number format (basic validation)
    const mobileRegex = /^[6-9]\d{9}$/;
    if (!mobileRegex.test(mobileNumber)) {
      setError('Please enter a valid 10-digit mobile number');
      setIsLoading(false);
      return;
    }

    try {
      console.log('🔍 Validating voter:', { voterId, mobileNumber: mobileNumber.replace(/.(?=.{4})/g, '*') });
      
      // Validate voter ID/mobile number with timeout
      const response = await axios.post(
        API_CONFIG.getAuthUrl('VALIDATE_VOTER'), 
        { voterId: voterId.trim(), mobileNumber: mobileNumber.trim() },
        {
          ...API_CONFIG.AXIOS_CONFIG,
          timeout: 15000 // 15 second timeout
        }
      );

      console.log('✅ Voter validation response:', response.data);
      
      if (response.data.success) {
        // Check if face is registered
        if (!response.data.voter.faceRegistered) {
          setError('Face biometrics not registered. Please contact administrator to complete your registration.');
          return;
        }
        
        // Store the validated voter data including the correct database ID
        setValidatedVoter(response.data.voter);
        
        // Remove toast - user sees progress via step change
        // Proceed to face authentication
        setSecurityStep('face_auth');
      } else {
        setError(response.data.message || 'Voter validation failed');
      }
    } catch (err) {
      console.error('Voter validation error:', err);
      
      // Handle specific error types
      if (err.code === 'ECONNABORTED') {
        setError('Request timeout. Please check your internet connection and try again.');
      } else if (err.code === 'ERR_NETWORK') {
        setError('Network error. Please check your internet connection and try again.');
      } else if (err.response) {
        // Server responded with error status
        const status = err.response.status;
        const message = err.response.data?.message;
        
        if (status === 429) {
          setError('Too many login attempts. Please wait a few minutes and try again.');
        } else if (status === 404) {
          setError('Voter ID not found. Please verify your Voter ID and try again.');
        } else if (status === 400) {
          setError(message || 'Invalid credentials. Please check your Voter ID and mobile number.');
        } else if (status >= 500) {
          setError('Server error. Please try again in a few moments.');
        } else {
          setError(message || 'Validation failed. Please check your credentials and try again.');
        }
      } else {
        setError('Unable to connect to server. Please check your internet connection and try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleFaceAuthComplete = async (result) => {
    if (result.success) {
      setSessionId(result.sessionId);
      // Proceed to OTP verification
      setSecurityStep('otp');
      // Remove success toast - progress is visible via step change
    } else if (result.error === 'MULTIPLE_FACES_DETECTED') {
      setError('Session terminated: Multiple faces detected');
      setSecurityStep('initial');
      // Only show toast for critical security issue
      toast.error('Multiple faces detected. Session terminated for security.');
    } else {
      setError('Face authentication failed. Please try again.');
      setSecurityStep('initial');
      // Remove redundant toast - error is shown inline
    }
  };

  const handleOTPComplete = (result) => {
    if (result.success && result.token) {
      // Clear any existing admin session first
      clearAdminSession();
      
      // Login user with the voter data from OTP verification
      const voterData = {
        id: result.voterId || validatedVoter?.id,
        name: validatedVoter?.name || 'Voter',
        phone: validatedVoter?.phone
      };
      
      console.log('🔐 Logging in voter after OTP verification:', voterData);
      
      const loginSuccess = login(voterData, result.token, 'voter');
      
      if (loginSuccess) {
        // Start the 5-minute voting session timer
        setSessionStartTime(new Date());
        setTimerActive(true);
        setSecurityStep('ready');
        
        // Only show success toast for final login success
        toast.success('Login successful! Your voting session has started.');
        
        // Navigate to voting dashboard with session info
        navigate('/voting-dashboard', { 
          state: { 
            sessionId: result.sessionId,
            verified: true,
            sessionStartTime: new Date(),
            timeRemaining: 300 // 5 minutes in seconds
          }
        });
      } else {
        setError('Failed to complete authentication. Please try again.');
        setSecurityStep('initial');
        // Remove redundant toast - error is shown inline
      }
    } else {
      setError(result.message || 'OTP verification failed');
      setSecurityStep('initial');
      // Remove redundant toast - error is shown inline
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className="voter-login-container">
      <div className="voter-login-card">
        <div className="voter-login-header">
          <h1>SecureVoter</h1>
          <p>Secure Blockchain Voting System</p>
        </div>

        {error && (
          <div className="error-message">
            {error}
            {error.includes('Too many') && (
              <div className="retry-info">
                <small>Rate limit has been reset. You can try again now.</small>
              </div>
            )}
          </div>
        )}

        {securityStep === 'initial' && (
          <form onSubmit={handleInitialSubmit} className="voter-login-form">
            <div className="form-group">
              <label>Voter ID</label>
              <input
                type="text"
                value={voterId}
                onChange={(e) => setVoterId(e.target.value)}
                placeholder="Enter your Voter ID"
                required
              />
            </div>
            <div className="form-group">
              <label>Mobile Number</label>
              <input
                type="tel"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="Enter your registered mobile number"
                required
              />
            </div>
            <button type="submit" className="login-btn" disabled={isLoading}>
              {isLoading ? 'Verifying...' : 'Proceed to Verification'}
            </button>
            
            {error && (
              <button 
                type="button" 
                className="retry-btn" 
                onClick={() => {
                  setError('');
                  setVoterId('');
                  setMobileNumber('');
                }}
                disabled={isLoading}
              >
                Clear & Try Again
              </button>
            )}
          </form>
        )}

        {securityStep === 'face_auth' && (
          <div className="security-step-container">
            <h2>Face Verification</h2>
            <p>Please look at the camera and follow the instructions.</p>
            <MultiFaceAuth 
              onAuthComplete={handleFaceAuthComplete} 
              requiredFaces={1} 
              sessionId={sessionId}
              voterId={validatedVoter?.id}
            />
          </div>
        )}

        {securityStep === 'otp' && validatedVoter && (
          <div className="security-step-container">
            <h2>OTP Verification</h2>
            <p>A one-time password has been sent to your registered mobile number.</p>
            <OTPVerification 
              onVerificationComplete={handleOTPComplete} 
              voterId={validatedVoter.id} 
              mobileNumber={validatedVoter.phone}
              sessionId={sessionId}
            />
          </div>
        )}

        {timerActive && (
          <div className="session-timer">
            <p>Voting Session Time Remaining: <span className="timer">{formatTime(timeRemaining)}</span></p>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoterLogin;
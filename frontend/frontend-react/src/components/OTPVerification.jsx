import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './OTPVerification.css';
import API_CONFIG from '../services/apiConfig';
import { sendOTP as sendOTPService, verifyOTP as verifyOTPService } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';

const OTPVerification = ({ onVerificationComplete, voterId, mobileNumber, sessionId }) => {
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(30);
  const [isResendDisabled, setIsResendDisabled] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const MAX_ATTEMPTS = 3;

  // SECURITY FIX: Removed auto-send OTP on mount
  // OTP should only be sent after successful face verification
  // useEffect(() => {
  //   sendOTP(); // REMOVED - this was a security bypass!
  // }, []);

  useEffect(() => {
    let interval;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else {
      setIsResendDisabled(false);
    }
    return () => clearInterval(interval);
  }, [timer]);

  const sendOTP = async () => {
    try {
      setLoading(true);
      setError('');
      setSuccess('');
      
      const response = await sendOTPService(voterId, mobileNumber);
      
      setSuccess('OTP sent successfully!');
      setTimer(30);
      setIsResendDisabled(true);
    } catch (err) {
      console.error('OTP Send Error:', err);
      if (err.response?.status === 429) {
        setError('Too many requests. Please try again later.');
      } else if (err.response?.status === 401) {
        setError('Authentication failed. Please log in again.');
      } else if (err.response?.status === 404) {
        setError('Voter not found. Please check your credentials.');
      } else {
        setError(err.response?.data?.message || 'Failed to send OTP. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (value.length > 1) {
      value = value[value.length - 1];
    }
    
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      const nextInput = document.querySelector(
        `input[name=otp-${index + 1}]`
      );
      if (nextInput) {
        nextInput.focus();
      }
    }

    // Auto-submit when all digits are filled
    if (newOtp.every(digit => digit) && value) {
      verifyOTP(newOtp.join(''));
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      // Focus previous input on backspace
      const prevInput = document.querySelector(
        `input[name=otp-${index - 1}]`
      );
      if (prevInput) {
        prevInput.focus();
      }
    }
  };

  const verifyOTP = async (otpString) => {
    if (attempts >= MAX_ATTEMPTS) {
      const errorMessage = 'Maximum verification attempts reached. Please contact support.';
      setError(errorMessage);
      onVerificationComplete({
        success: false,
        error: 'MAX_ATTEMPTS_REACHED',
        message: errorMessage
      });
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccess('');
      
      const response = await verifyOTPService(voterId, otpString);

      setSuccess('OTP verified successfully!');
      setTimeout(() => {
        onVerificationComplete({
          success: true,
          sessionId,
          voterId,
          token: response.token
        });
      }, 1000);

    } catch (err) {
      console.error('OTP Verification Error:', err);
      setAttempts(prev => prev + 1);
      
      // Handle specific error cases
      if (err.response?.status === 401) {
        setError('Invalid OTP. Please try again.');
      } else if (err.response?.status === 404) {
        setError('OTP session not found or expired. Please request a new OTP.');
      } else if (err.response?.status === 429) {
        setError('Too many attempts. Please try again later.');
      } else if (err.response?.status === 400) {
        setError(err.response?.data?.message || 'Invalid OTP format. Please check and try again.');
      } else {
        setError(err.response?.data?.message || 'Verification failed. Please try again.');
      }
      
      setOtp(['', '', '', '', '', '']);
      // Focus first input after error
      const firstInput = document.querySelector('input[name=otp-0]');
      if (firstInput) {
        firstInput.focus();
      }
      
      // If we're at max attempts, notify the parent component
      if (attempts + 1 >= MAX_ATTEMPTS) {
        setTimeout(() => {
          onVerificationComplete({
            success: false,
            error: 'MAX_ATTEMPTS_REACHED',
            message: 'Maximum verification attempts reached'
          });
        }, 2000);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="otp-verification">
      <div className="otp-header">
        <h2>OTP Verification</h2>
        <p>Enter the 6-digit code sent to your registered mobile number</p>
      </div>

      <div className="otp-input-container">
        {otp.map((digit, index) => (
          <input
            key={index}
            type="text"
            maxLength="1"
            name={`otp-${index}`}
            value={digit}
            onChange={(e) => handleOtpChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            disabled={loading}
            autoComplete="off"
          />
        ))}
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div className="otp-footer">
        <div className="timer">
          {timer > 0 ? (
            <span>Resend OTP in {timer}s</span>
          ) : (
            <button
              className="resend-button"
              onClick={sendOTP}
              disabled={isResendDisabled || loading}
            >
              Resend OTP
            </button>
          )}
        </div>

        <div className="attempts-counter">
          Attempts remaining: {MAX_ATTEMPTS - attempts}
        </div>
      </div>

      {loading && (
        <div className="loading-overlay">
          <div className="loading-spinner"></div>
          <p>Processing...</p>
        </div>
      )}
    </div>
  );
};

export default OTPVerification;
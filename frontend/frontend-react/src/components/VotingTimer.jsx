/**
 * VotingTimer Component
 * Displays a prominent 5-minute countdown timer
 * Auto-logout when timer expires
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import IconComponent from './IconComponent';
import { toast } from 'react-toastify';
import './VotingTimer.css';

const VotingTimer = ({ 
  initialTime = 300, // 5 minutes in seconds
  onTimeExpired,
  onTimeWarning,
  warningThreshold = 60, // 1 minute warning
  criticalThreshold = 30, // 30 seconds critical warning
  autoLogout = true
}) => {
  const navigate = useNavigate();
  const [timeRemaining, setTimeRemaining] = useState(initialTime);
  const [isActive, setIsActive] = useState(true);
  const [warningShown, setWarningShown] = useState(false);
  const [criticalWarningShown, setCriticalWarningShown] = useState(false);

  // Format time as MM:SS
  const formatTime = useCallback((seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Get timer status and styling
  const getTimerStatus = useCallback(() => {
    if (timeRemaining > warningThreshold) {
      return {
        status: 'normal',
        className: 'timer-normal',
        icon: 'clock',
        message: 'Time remaining to cast your vote'
      };
    } else if (timeRemaining > criticalThreshold) {
      return {
        status: 'warning',
        className: 'timer-warning',
        icon: 'clock',
        message: 'Time running out! Please submit your vote soon'
      };
    } else {
      return {
        status: 'critical',
        className: 'timer-critical',
        icon: 'alert-triangle',
        message: 'URGENT: Time almost expired!'
      };
    }
  }, [timeRemaining, warningThreshold, criticalThreshold]);

  // Handle time expiration
  const handleTimeExpired = useCallback(() => {
    console.log('⏰ Voting timer expired');
    setIsActive(false);
    
    // Show expiration message
    toast.error('⏰ Voting window expired. Please re-login to try again.', {
      position: 'top-center',
      autoClose: 5000,
      hideProgressBar: false,
      closeOnClick: false,
      pauseOnHover: false,
      draggable: false,
      theme: 'colored'
    });
    
    // Call callback if provided
    if (onTimeExpired) {
      onTimeExpired();
    }
    
    // Auto logout if enabled
    if (autoLogout) {
      setTimeout(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        localStorage.removeItem('userId');
        navigate('/', { replace: true });
      }, 2000);
    }
  }, [onTimeExpired, autoLogout, navigate]);

  // Show warnings
  const showWarnings = useCallback(() => {
    const timerStatus = getTimerStatus();
    
    // Show 1-minute warning
    if (timeRemaining <= warningThreshold && !warningShown) {
      setWarningShown(true);
      toast.warning(`⚠️ Only ${formatTime(timeRemaining)} left to cast your vote!`, {
        position: 'top-center',
        autoClose: 4000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        theme: 'colored'
      });
      
      if (onTimeWarning) {
        onTimeWarning(timeRemaining, 'warning');
      }
    }
    
    // Show 30-second critical warning
    if (timeRemaining <= criticalThreshold && !criticalWarningShown) {
      setCriticalWarningShown(true);
      toast.error(`🚨 URGENT: Only ${formatTime(timeRemaining)} left!`, {
        position: 'top-center',
        autoClose: false,
        hideProgressBar: false,
        closeOnClick: false,
        pauseOnHover: false,
        theme: 'colored'
      });
      
      if (onTimeWarning) {
        onTimeWarning(timeRemaining, 'critical');
      }
    }
  }, [timeRemaining, warningThreshold, criticalThreshold, warningShown, criticalWarningShown, onTimeWarning, formatTime]);

  // Timer effect
  useEffect(() => {
    if (!isActive || timeRemaining <= 0) {
      if (timeRemaining <= 0) {
        handleTimeExpired();
      }
      return;
    }

    const interval = setInterval(() => {
      setTimeRemaining((prevTime) => {
        if (prevTime <= 1) {
          return 0;
        }
        return prevTime - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, timeRemaining, handleTimeExpired]);

  // Warning effect
  useEffect(() => {
    if (isActive && timeRemaining > 0) {
      showWarnings();
    }
  }, [timeRemaining, isActive, showWarnings]);

  // Public methods
  const pauseTimer = useCallback(() => {
    setIsActive(false);
    console.log('⏸️ Voting timer paused');
  }, []);

  const resumeTimer = useCallback(() => {
    setIsActive(true);
    console.log('▶️ Voting timer resumed');
  }, []);

  const addTime = useCallback((seconds) => {
    setTimeRemaining((prevTime) => prevTime + seconds);
    console.log(`⏰ Added ${seconds} seconds to voting timer`);
  }, []);

  const timerStatus = getTimerStatus();
  const progressPercentage = (timeRemaining / initialTime) * 100;

  return (
    <div className={`voting-timer ${timerStatus.className}`}>
      <div className="timer-container">
        {/* Timer Icon and Main Display */}
        <div className="timer-main">
          <div className="timer-icon">
            <IconComponent 
              icon={timerStatus.icon} 
              size="32" 
              className={`timer-icon-${timerStatus.status}`} 
            />
          </div>
          
          <div className="timer-content">
            <div className="timer-display">
              <span className="timer-prefix">⏱️</span>
              <span className="timer-time">{formatTime(timeRemaining)}</span>
              <span className="timer-suffix">minutes remaining</span>
            </div>
            
            <div className="timer-message">
              {timerStatus.message}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="timer-progress-container">
          <div 
            className={`timer-progress-bar ${timerStatus.className}`}
            style={{ width: `${Math.max(0, progressPercentage)}%` }}
          >
            <div className="progress-glow"></div>
          </div>
          <div className="timer-progress-track"></div>
        </div>

        {/* Timer Controls (for development/testing) */}
        {process.env.NODE_ENV === 'development' && (
          <div className="timer-debug-controls">
            <button 
              onClick={isActive ? pauseTimer : resumeTimer}
              className="debug-button"
            >
              {isActive ? '⏸️ Pause' : '▶️ Resume'}
            </button>
            <button 
              onClick={() => addTime(60)}
              className="debug-button"
            >
              +1 Min
            </button>
            <button 
              onClick={() => setTimeRemaining(30)}
              className="debug-button"
            >
              Test Critical
            </button>
            <button 
              onClick={() => setTimeRemaining(5)}
              className="debug-button"
            >
              Test Expire
            </button>
          </div>
        )}

        {/* Status Indicators */}
        <div className="timer-status-indicators">
          <div className={`status-dot status-${timerStatus.status}`}></div>
          <span className="status-text">
            {timerStatus.status === 'critical' && '🚨 '}
            {timerStatus.status === 'warning' && '⚠️ '}
            {timerStatus.status === 'normal' && '✅ '}
            {timerStatus.status.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Floating Alert for Critical Time */}
      {timerStatus.status === 'critical' && (
        <div className="critical-time-alert">
          <div className="alert-pulse"></div>
          <div className="alert-content">
            <IconComponent icon="alert-triangle" size="20" />
            <span>Hurry! Only {formatTime(timeRemaining)} left!</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default VotingTimer;

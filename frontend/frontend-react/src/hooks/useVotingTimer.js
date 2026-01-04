import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'react-toastify';

/**
 * Enhanced Voting Timer Hook
 * Features: 5-minute countdown, audio alerts, visual warnings, auto-expiry
 */
export const useVotingTimer = (initialTime = 300, onExpired = null, onWarning = null) => {
  const [timeRemaining, setTimeRemaining] = useState(initialTime);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [warningLevels, setWarningLevels] = useState({
    threeMinute: false,
    oneMinute: false,
    thirtySecond: false,
    tenSecond: false
  });

  const intervalRef = useRef(null);
  const audioContextRef = useRef(null);
  const startTimeRef = useRef(null);
  const pausedTimeRef = useRef(0);

  // Audio alert system
  const playAlert = useCallback((frequency = 800, duration = 200, type = 'warning') => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }

      const oscillator = audioContextRef.current.createOscillator();
      const gainNode = audioContextRef.current.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);

      // Different sound patterns for different alert types
      switch (type) {
        case 'warning':
          oscillator.frequency.value = frequency;
          gainNode.gain.setValueAtTime(0.3, audioContextRef.current.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.01, audioContextRef.current.currentTime + duration / 1000);
          break;
        case 'urgent':
          // Rapid beeps for urgent alerts
          oscillator.frequency.value = frequency;
          gainNode.gain.setValueAtTime(0.4, audioContextRef.current.currentTime);
          gainNode.gain.setValueAtTime(0, audioContextRef.current.currentTime + 0.1);
          gainNode.gain.setValueAtTime(0.4, audioContextRef.current.currentTime + 0.2);
          gainNode.gain.setValueAtTime(0, audioContextRef.current.currentTime + 0.3);
          break;
        case 'final':
          // Continuous tone for final warning
          oscillator.frequency.value = frequency;
          gainNode.gain.setValueAtTime(0.5, audioContextRef.current.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.01, audioContextRef.current.currentTime + duration / 1000);
          break;
      }

      oscillator.start(audioContextRef.current.currentTime);
      oscillator.stop(audioContextRef.current.currentTime + duration / 1000);
    } catch (error) {
      console.warn('Audio alert failed:', error);
    }
  }, []);

  // Enhanced timer tick function - simplified to avoid dependency issues
  const tick = useCallback(() => {
    setTimeRemaining(prevTime => {
      const newTime = Math.max(0, prevTime - 1);
      console.log('🕐 useVotingTimer tick:', prevTime, '=>', newTime);
      return newTime;
    });
  }, []);

  // Start timer
  const startTimer = useCallback(() => {
    console.log('🕐 useVotingTimer startTimer called:', { isRunning, timeRemaining });
    if (!isRunning && timeRemaining > 0) {
      console.log('🕐 useVotingTimer starting timer');
      setIsRunning(true);
      setIsPaused(false);
      startTimeRef.current = Date.now();
    } else {
      console.log('🕐 useVotingTimer NOT starting timer - conditions not met');
    }
  }, [isRunning, timeRemaining]);

  // Pause timer
  const pauseTimer = useCallback(() => {
    if (isRunning) {
      setIsRunning(false);
      setIsPaused(true);
      pausedTimeRef.current = Date.now();
    }
  }, [isRunning]);

  // Resume timer
  const resumeTimer = useCallback(() => {
    if (isPaused && timeRemaining > 0) {
      setIsRunning(true);
      setIsPaused(false);
    }
  }, [isPaused, timeRemaining]);

  // Reset timer
  const resetTimer = useCallback((newTime = initialTime) => {
    setIsRunning(false);
    setIsPaused(false);
    setTimeRemaining(newTime);
    setWarningLevels({
      threeMinute: false,
      oneMinute: false,
      thirtySecond: false,
      tenSecond: false
    });
    startTimeRef.current = null;
    pausedTimeRef.current = 0;
  }, [initialTime]);

  // Add time (for extensions)
  const addTime = useCallback((seconds) => {
    setTimeRemaining(prev => prev + seconds);
    toast.success(`⏰ ${seconds} seconds added to your session!`, {
      position: 'top-center',
      autoClose: 2000
    });
  }, []);

  // Format time for display
  const formatTime = useCallback((seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Get timer status
  const getTimerStatus = useCallback(() => {
    if (timeRemaining > 180) return { level: 'safe', color: 'green', message: 'Plenty of time' };
    if (timeRemaining > 60) return { level: 'warning', color: 'yellow', message: 'Time running low' };
    if (timeRemaining > 30) return { level: 'danger', color: 'orange', message: 'Hurry up!' };
    if (timeRemaining > 10) return { level: 'critical', color: 'red', message: 'Almost out of time!' };
    return { level: 'expired', color: 'red', message: 'Time expired' };
  }, [timeRemaining]);

  // Get progress percentage
  const getProgress = useCallback(() => {
    return ((initialTime - timeRemaining) / initialTime) * 100;
  }, [timeRemaining, initialTime]);

  // Handle warnings and expiration separately
  useEffect(() => {
    // Check for warning levels and trigger alerts
    if (!warningLevels.threeMinute && timeRemaining <= 180 && timeRemaining > 0) {
      setWarningLevels(prev => ({ ...prev, threeMinute: true }));
      toast.warning('⏰ 3 minutes remaining!', {
        position: 'top-center',
        autoClose: 3000,
        hideProgressBar: false,
        toastId: 'timer-3min'
      });
      playAlert(600, 300, 'warning');
      if (onWarning) onWarning(timeRemaining, '3_MINUTES');
    }

    if (!warningLevels.oneMinute && timeRemaining <= 60 && timeRemaining > 0) {
      setWarningLevels(prev => ({ ...prev, oneMinute: true }));
      toast.warning('⏰ 1 minute remaining!', {
        position: 'top-center',
        autoClose: 4000,
        hideProgressBar: false,
        toastId: 'timer-1min'
      });
      playAlert(700, 400, 'warning');
      if (onWarning) onWarning(timeRemaining, '1_MINUTE');
    }

    if (!warningLevels.thirtySecond && timeRemaining <= 30 && timeRemaining > 0) {
      setWarningLevels(prev => ({ ...prev, thirtySecond: true }));
      toast.error('⏰ 30 seconds remaining!', {
        position: 'top-center',
        autoClose: 5000,
        hideProgressBar: false,
        toastId: 'timer-30sec'
      });
      playAlert(800, 500, 'urgent');
      if (onWarning) onWarning(timeRemaining, '30_SECONDS');
    }

    if (!warningLevels.tenSecond && timeRemaining <= 10 && timeRemaining > 0) {
      setWarningLevels(prev => ({ ...prev, tenSecond: true }));
      toast.error('⏰ 10 seconds remaining! Vote will be auto-submitted!', {
        position: 'top-center',
        autoClose: false,
        hideProgressBar: false,
        toastId: 'timer-10sec'
      });
      playAlert(1000, 800, 'final');
      if (onWarning) onWarning(timeRemaining, '10_SECONDS');
    }

    // Auto-expire when time runs out
    if (timeRemaining === 0 && isRunning) {
      setIsRunning(false);
      toast.error('⏰ Time expired! Session ended.', {
        position: 'top-center',
        autoClose: false,
        hideProgressBar: false,
        toastId: 'timer-expired'
      });
      playAlert(1200, 1000, 'final');
      if (onExpired) onExpired();
    }
  }, [timeRemaining, warningLevels, isRunning, onExpired, onWarning, playAlert]);

  // Effect to handle timer interval
  useEffect(() => {
    console.log('🕐 useVotingTimer interval effect:', { isRunning, timeRemaining });
    if (isRunning && timeRemaining > 0) {
      console.log('🕐 useVotingTimer creating interval');
      intervalRef.current = setInterval(tick, 1000);
    } else {
      console.log('🕐 useVotingTimer clearing interval');
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, tick]);

  // Cleanup audio context on unmount
  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  return {
    // Timer state
    timeRemaining,
    isRunning,
    isPaused,
    warningLevels,

    // Timer controls
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    addTime,

    // Utility functions
    formatTime: formatTime(timeRemaining),
    getTimerStatus: getTimerStatus(),
    getProgress: getProgress(),

    // Raw functions for custom formatting
    formatTimeCustom: formatTime,
    playAlert
  };
};

export default useVotingTimer;

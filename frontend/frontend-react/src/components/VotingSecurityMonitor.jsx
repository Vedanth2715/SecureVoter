import React, { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './VotingSecurityMonitor.css';

/**
 * VotingSecurityMonitor Component
 * 
 * Background security monitor for voting sessions that:
 * - Runs silent multi-face detection without showing video feed
 * - Terminates voting session if multiple faces are detected
 * - Provides minimal UI - just a security status indicator
 * - Continuously monitors during active voting session
 */
const VotingSecurityMonitor = ({ 
  onSecurityViolation,
  onSecurityStatus,
  sessionId,
  isActive = false,
  voterId,
  checkInterval = 2000, // Check every 2 seconds for stricter monitoring
  className = ''
}) => {
  // Security monitoring state
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [securityStatus, setSecurityStatus] = useState('safe'); // 'safe', 'warning', 'violation'
  const [lastCheck, setLastCheck] = useState(null);
  const [violationCount, setViolationCount] = useState(0);
  const [cameraPermissionGranted, setCameraPermissionGranted] = useState(false);
  const [adminNotified, setAdminNotified] = useState(false);

  // Refs for camera and monitoring
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const monitoringIntervalRef = useRef(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      stopMonitoring();
    };
  }, []);

  // Start/stop monitoring based on isActive prop
  useEffect(() => {
    if (isActive && !isMonitoring) {
      startMonitoring();
    } else if (!isActive && isMonitoring) {
      stopMonitoring();
    }
  }, [isActive, isMonitoring]);

  // Initialize hidden camera for security monitoring
  const initializeCamera = useCallback(async () => {
    try {
      console.log('🔒 Initializing security monitoring camera...');
      
      // Request camera access for security monitoring
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320, min: 160 }, // Low resolution for background monitoring
          height: { ideal: 240, min: 120 },
          facingMode: 'user'
        },
        audio: false
      });

      if (!isMountedRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }

      streamRef.current = stream;
      setCameraPermissionGranted(true);

      // Set up hidden video element
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        console.log('✅ Security camera initialized');
        return true;
      }

      return false;
    } catch (error) {
      console.error('❌ Security camera initialization failed:', error);
      setCameraPermissionGranted(false);
      
      if (onSecurityStatus) {
        onSecurityStatus({
          status: 'error',
          message: 'Security monitoring unavailable - camera access denied',
          timestamp: new Date().toISOString()
        });
      }
      
      return false;
    }
  }, [onSecurityStatus]);

  // Function to log security violations to admin audit trail
  const logSecurityViolationToAdmin = useCallback(async (violationData) => {
    try {
      console.log('📋 Logging security violation to admin audit trail...');
      
      // Store in localStorage for admin review (in production, send to backend)
      const adminLog = {
        id: Date.now().toString(),
        type: 'SECURITY_VIOLATION',
        timestamp: violationData.timestamp || new Date().toISOString(),
        sessionId: violationData.sessionId,
        voterId: violationData.voterId,
        violation: violationData,
        browserInfo: {
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString()
        }
      };
      
      // Get existing admin logs
      let adminLogs = [];
      try {
        adminLogs = JSON.parse(localStorage.getItem('admin_security_logs') || '[]');
      } catch (e) {
        console.warn('Could not parse existing admin logs, starting fresh');
      }
      
      // Add new log
      adminLogs.unshift(adminLog);
      
      // Keep only last 50 logs to prevent storage issues
      if (adminLogs.length > 50) {
        adminLogs = adminLogs.slice(0, 50);
      }
      
      // Store updated logs
      localStorage.setItem('admin_security_logs', JSON.stringify(adminLogs));
      
      console.log('✅ Security violation logged to admin audit trail');
      
      // In production, also send to backend admin notification system
      /*
      await fetch('/api/admin/security-violations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminLog)
      });
      */
      
    } catch (error) {
      console.error('❌ Failed to log security violation to admin:', error);
    }
  }, []);

  // Capture frame for analysis
  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) {
      return null;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    context.drawImage(video, 0, 0);
    
    try {
      return canvas.toDataURL('image/jpeg', 0.7); // Lower quality for speed
    } catch (error) {
      console.error('Frame capture error:', error);
      return null;
    }
  }, []);

  // Perform security check
  const performSecurityCheck = useCallback(async () => {
    if (!isMountedRef.current || !isMonitoring || !cameraPermissionGranted) {
      return;
    }

    try {
      const imageData = captureFrame();
      if (!imageData) {
        console.warn('🔒 Security check skipped - no frame available');
        return;
      }

      console.log('🔍 Performing security face detection...');
      
      // Call face detection API for security check
      const response = await axios.post(
        API_CONFIG.getUrl('/api/biometric/detect-faces'),
        { imageData },
        {
          ...API_CONFIG.getAuthConfig(),
          timeout: 8000
        }
      );

      if (response.data.success && isMountedRef.current) {
        const { face_count } = response.data;
        const currentTime = new Date().toISOString();
        
        setLastCheck(currentTime);

        if (face_count > 1) {
          // CRITICAL SECURITY VIOLATION - Multiple faces detected - ZERO TOLERANCE
          const newViolationCount = violationCount + 1;
          setViolationCount(newViolationCount);
          setSecurityStatus('violation');
          
          console.error(`🚨🚨 CRITICAL VIOLATION: ${face_count} faces detected during voting - IMMEDIATE TERMINATION!`);
          console.error('📋 Violation details:', {
            faceCount: face_count,
            sessionId: sessionId,
            voterId: voterId,
            timestamp: currentTime,
            violationType: 'MULTIPLE_FACES_DETECTED',
            policy: 'ZERO_TOLERANCE',
            action: 'IMMEDIATE_TERMINATION'
          });
          
          // Log to admin audit trail immediately
          logSecurityViolationToAdmin({
            type: 'MULTIPLE_FACES_DETECTED',
            severity: 'CRITICAL',
            faceCount: face_count,
            sessionId,
            voterId,
            timestamp: currentTime,
            message: `⚠️ Multiple faces detected. Voting session terminated.`,
            action: 'SESSION_TERMINATED'
          });
          
          // IMMEDIATE termination - no warnings, no delays
          if (onSecurityViolation) {
            onSecurityViolation({
              type: 'MULTIPLE_FACES_DETECTED',
              faceCount: face_count,
              sessionId,
              voterId,
              timestamp: currentTime,
              violationCount: newViolationCount,
              severity: 'CRITICAL',
              immediate: true,
              zeroTolerance: true,
              message: `⚠️ Multiple faces detected. Voting session terminated.`,
              reason: 'Zero tolerance policy for multiple faces during voting'
            });
          }
          
          // Stop monitoring immediately after violation
          stopMonitoring();
          
        } else if (face_count === 1) {
          // Safe - single face detected
          setSecurityStatus('safe');
          setViolationCount(0);
          
          if (onSecurityStatus) {
            onSecurityStatus({
              status: 'safe',
              faceCount: face_count,
              timestamp: currentTime,
              message: 'Security check passed - single voter detected'
            });
          }
          
        } else {
          // Warning - no face detected (voter may have moved away)
          setSecurityStatus('warning');
          
          if (onSecurityStatus) {
            onSecurityStatus({
              status: 'warning',
              faceCount: face_count,
              timestamp: currentTime,
              message: 'No face detected - voter may have stepped away'
            });
          }
        }
      }

    } catch (error) {
      console.error('🔒 Security check failed:', error);
      
      if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK') {
        // Network error - continue monitoring but log warning
        console.warn('Security check timeout - continuing monitoring');
      } else {
        // Other errors - notify but continue
        if (onSecurityStatus) {
          onSecurityStatus({
            status: 'error',
            message: 'Security check temporarily unavailable',
            timestamp: new Date().toISOString()
          });
        }
      }
    }
  }, [captureFrame, isMonitoring, cameraPermissionGranted, violationCount, sessionId, voterId, onSecurityViolation, onSecurityStatus]);

  // Start security monitoring
  const startMonitoring = useCallback(async () => {
    if (isMonitoring) {
      return;
    }

    console.log('🔒 Starting voting security monitoring...');
    
    const cameraReady = await initializeCamera();
    if (!cameraReady) {
      console.error('❌ Cannot start security monitoring - camera not available');
      return;
    }

    setIsMonitoring(true);
    setSecurityStatus('safe');
    setViolationCount(0);

    // Start periodic security checks
    monitoringIntervalRef.current = setInterval(() => {
      if (isMountedRef.current && isMonitoring) {
        performSecurityCheck();
      }
    }, checkInterval);

    console.log(`✅ Security monitoring active - checking every ${checkInterval}ms`);

    if (onSecurityStatus) {
      onSecurityStatus({
        status: 'monitoring',
        message: 'Security monitoring activated',
        timestamp: new Date().toISOString()
      });
    }
  }, [initializeCamera, isMonitoring, checkInterval, onSecurityStatus, performSecurityCheck]);

  // Stop security monitoring
  const stopMonitoring = useCallback(() => {
    console.log('🔒 Stopping security monitoring...');
    
    setIsMonitoring(false);
    
    // Clear monitoring interval
    if (monitoringIntervalRef.current) {
      clearInterval(monitoringIntervalRef.current);
      monitoringIntervalRef.current = null;
    }
    
    // Stop camera stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    // Clear video element
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setCameraPermissionGranted(false);
    setSecurityStatus('safe');
    
    if (onSecurityStatus) {
      onSecurityStatus({
        status: 'stopped',
        message: 'Security monitoring stopped',
        timestamp: new Date().toISOString()
      });
    }
  }, [onSecurityStatus]);

  return (
    <div className={`voting-security-monitor ${className}`}>
      {/* Security Status Indicator - Minimal UI */}
      {isActive && (
        <div className={`security-status-indicator ${securityStatus}`}>
          <div className="status-icon">
            {securityStatus === 'safe' && '🛡️'}
            {securityStatus === 'warning' && '⚠️'}
            {securityStatus === 'violation' && '🚨'}
            {securityStatus === 'error' && '❌'}
          </div>
          <div className="status-text">
            {securityStatus === 'safe' && 'Secure'}
            {securityStatus === 'warning' && 'Monitoring'}
            {securityStatus === 'violation' && 'Violation'}
            {securityStatus === 'error' && 'Error'}
          </div>
          {lastCheck && (
            <div className="last-check">
              Last check: {new Date(lastCheck).toLocaleTimeString()}
            </div>
          )}
        </div>
      )}

      {/* Hidden Elements for Background Monitoring */}
      <div style={{ display: 'none' }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: 320, height: 240 }}
        />
        <canvas ref={canvasRef} />
      </div>

      {/* Development Debug Info */}
      {process.env.NODE_ENV === 'development' && isActive && (
        <div className="security-debug-info">
          <div><strong>Security Monitor Debug:</strong></div>
          <div>Active: {isActive ? '✅' : '❌'}</div>
          <div>Monitoring: {isMonitoring ? '✅' : '❌'}</div>
          <div>Camera: {cameraPermissionGranted ? '✅' : '❌'}</div>
          <div>Status: {securityStatus}</div>
          <div>Violations: {violationCount}</div>
          <div>Session: {sessionId}</div>
          <div>Voter: {voterId}</div>
        </div>
      )}
    </div>
  );
};

VotingSecurityMonitor.propTypes = {
  onSecurityViolation: PropTypes.func.isRequired, // Called when security violation occurs
  onSecurityStatus: PropTypes.func, // Called for status updates
  sessionId: PropTypes.string.isRequired, // Voting session ID
  isActive: PropTypes.bool, // Whether monitoring should be active
  voterId: PropTypes.string.isRequired, // Voter ID for logging
  checkInterval: PropTypes.number, // How often to check (ms)
  className: PropTypes.string
};

export default VotingSecurityMonitor;

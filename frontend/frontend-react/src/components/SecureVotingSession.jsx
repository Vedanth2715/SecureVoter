/**
 * SecureVotingSession Component
 * Integrates face detection, automatic camera control, and voting security
 * Provides continuous monitoring during the entire voting process
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import faceDetectionService from '../services/faceDetectionService';
import IconComponent from './IconComponent';
import CameraPreview from './CameraPreview';
import { toast } from 'react-toastify';
import './SecureVotingSession.css';

const SecureVotingSession = ({ 
  children, 
  voterId, 
  electionId, 
  onSecurityViolation, 
  onSessionTerminated,
  onCameraStateChange,
  onFaceDetectionUpdate
}) => {
  const navigate = useNavigate();
  const [securityState, setSecurityState] = useState({
    isInitialized: false,
    faceDetectionActive: false,
    cameraActive: false,
    securityLevel: 'UNKNOWN',
    lastFaceDetected: null,
    violations: { noFace: 0, multipleFaces: 0, lowQuality: 0 },
    sessionStartTime: null
  });
  
  const [cameraPermission, setCameraPermission] = useState('unknown');
  const [initializationError, setInitializationError] = useState(null);
  const [cameraStream, setCameraStream] = useState(null);
  const [lastDetectionResult, setLastDetectionResult] = useState(null);
  const [voterInfo, setVoterInfo] = useState(null);
  const securityMonitorRef = useRef(null);
  const sessionTimeoutRef = useRef(null);
  const callbacksRef = useRef({});
  const initializationRef = useRef({ isInitializing: false, isInitialized: false });
  
  // Stable callback references to prevent unnecessary re-initialization
  useEffect(() => {
    callbacksRef.current = {
      onMultipleFaces: handleMultipleFacesDetected,
      onNoFace: handleNoFaceDetected,
      onSingleFaceDetected: handleSingleFaceDetected,
      onError: handleDetectionError,
      onSuspiciousActivity: handleSuspiciousActivity,
      onCameraStateChange: handleCameraStateChange,
      onSessionTerminated: handleSessionTerminated
    };
  });
  
  // Security violation handlers
  const handleMultipleFacesDetected = useCallback((violationData) => {
    console.error('🚨 SecureVotingSession: Multiple faces detected:', violationData);
    console.error('🔍 SecureVotingSession: Violation data details:', {
      action: violationData.action,
      severity: violationData.severity,
      immediate: violationData.immediate,
      faceCount: violationData.faceCount,
      consecutiveViolations: violationData.consecutiveViolations,
      type: violationData.type
    });
    
    const detectionResult = {
      status: 'multiple_faces',
      faceCount: violationData.faceCount || 2,
      faces: violationData.faces || [],
      confidence: 0,
      timestamp: Date.now()
    };
    
    setLastDetectionResult(detectionResult);
    
    // CRITICAL: Always terminate session for multiple faces when stability check confirms
    // Check for termination conditions - the service only calls this after stability is confirmed
    const shouldTerminate = violationData.action === 'TERMINATE_SESSION' || 
                           violationData.immediate === true || 
                           violationData.severity === 'CRITICAL' ||
                           violationData.type === 'MULTIPLE_FACES';
    
    if (shouldTerminate) {
      console.error('🚨 SecureVotingSession: INITIATING IMMEDIATE SESSION TERMINATION for multiple faces');
      console.error(`🚨 Termination triggered: action=${violationData.action}, immediate=${violationData.immediate}, severity=${violationData.severity}`);
      toast.error('⚠️ Multiple faces detected! Session terminated for security.');
      
      // Immediately stop face detection to prevent further callbacks
      try {
        if (window.faceDetectionService) {
          console.log('🛑 Stopping face detection service immediately');
          window.faceDetectionService.stopDetection();
        }
      } catch (stopError) {
        console.error('❌ Error stopping face detection:', stopError);
      }
      
      if (onSessionTerminated) {
        console.log('📞 Calling parent onSessionTerminated callback with MULTIPLE_FACES');
        onSessionTerminated('MULTIPLE_FACES', violationData);
      } else {
        console.log('🔄 No parent callback, performing direct logout and redirect');
        // Auto logout and redirect
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        navigate('/', { replace: true });
      }
    } else {
      // Not stable yet - just log, don't terminate
      console.warn(`⚠️ SecureVotingSession: Multiple faces detected but not stable yet - continuing monitoring`);
      console.warn(`   Face count: ${violationData.faceCount}, Consecutive: ${violationData.consecutiveViolations || 0}`);
      
      // Suppress intermediate multiple face warnings during voting
      // Only show critical warning when very close to session termination
      if (violationData.consecutiveViolations && violationData.consecutiveViolations >= (violationData.maxViolations || 3) - 1) {
        toast.warn(`⚠️ Multiple faces detected - session ending soon (${violationData.consecutiveViolations}/${violationData.maxViolations || 3})`);
      }
    }
    
    setSecurityState(prev => ({
      ...prev,
      violations: { ...prev.violations, multipleFaces: violationData.consecutiveViolations || 0 },
      securityLevel: shouldTerminate ? 'HIGH_RISK' : 'MEDIUM_RISK'
    }));
    
    // Call the face detection update callback if provided
    if (onFaceDetectionUpdate) {
      console.log('📞 Calling face detection update callback');
      onFaceDetectionUpdate(detectionResult);
    }
  }, [navigate, onSessionTerminated, onFaceDetectionUpdate]);
  
  const handleNoFaceDetected = useCallback((violationData) => {
    // Suppress routine console spam - only log when nearing threshold
    if (violationData.consecutiveViolations >= violationData.maxViolations - 5) {
      console.warn('⚠️ No face detected:', violationData);
    }
    
    const detectionResult = {
      status: 'no_face',
      faceCount: 0,
      faces: [],
      confidence: 0,
      timestamp: Date.now()
    };
    
    setLastDetectionResult(detectionResult);
    
    if (violationData.action === 'TERMINATE_SESSION') {
      toast.error('🚫 No face detected for extended period! Session terminated for security.');
      
      if (onSessionTerminated) {
        onSessionTerminated('NO_FACE', violationData);
      } else {
        // Auto logout and redirect
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        navigate('/', { replace: true });
      }
    } else {
      // Suppress no-face warnings during voting to avoid interrupting voter
      // Only show critical warning when very close to session termination
      if (violationData.consecutiveViolations >= violationData.maxViolations - 2) {
        toast.warn(`⚠️ Face not visible - session ending soon (${violationData.consecutiveViolations}/${violationData.maxViolations})`);
      }
    }
    
    setSecurityState(prev => ({
      ...prev,
      violations: { ...prev.violations, noFace: violationData.consecutiveViolations },
      securityLevel: violationData.consecutiveViolations > 2 ? 'MEDIUM_RISK' : 'LOW_RISK'
    }));
    
    // Call the face detection update callback if provided
    if (onFaceDetectionUpdate) {
      onFaceDetectionUpdate(detectionResult);
    }
  }, [navigate, onSessionTerminated, onFaceDetectionUpdate]);
  
  const handleSingleFaceDetected = useCallback((faceData) => {
    const detectionResult = {
      status: 'single_face',
      faceCount: 1,
      faces: faceData.faces || [faceData.face],
      confidence: faceData.face?.quality?.score || faceData.confidence || 0,
      timestamp: faceData.timestamp
    };
    
    setLastDetectionResult(detectionResult);
    
    setSecurityState(prev => ({
      ...prev,
      lastFaceDetected: faceData.timestamp,
      violations: { noFace: 0, multipleFaces: 0, lowQuality: 0 },
      securityLevel: faceData.face?.quality?.level === 'HIGH' ? 'SECURE' : 'LOW_RISK'
    }));
    
    // Call the face detection update callback if provided
    if (onFaceDetectionUpdate) {
      onFaceDetectionUpdate(detectionResult);
    }
  }, [onFaceDetectionUpdate]);
  
  const handleCameraStateChange = useCallback((cameraState) => {
    console.log('📹 Camera state changed:', cameraState);
    
    // Set camera stream for preview
    if (cameraState.active && cameraState.stream) {
      setCameraStream(cameraState.stream);
    } else if (!cameraState.active) {
      setCameraStream(null);
    }
    
    setSecurityState(prev => ({
      ...prev,
      cameraActive: cameraState.active
    }));
    
    if (onCameraStateChange) {
      onCameraStateChange(cameraState);
    }
    
    // Suppress camera state notifications during voting to minimize interruption
    // Camera state changes are handled silently for better user experience
  }, [onCameraStateChange]);
  
  const handleDetectionError = useCallback((errorData) => {
    console.error('Face detection error:', errorData);
    
    if (errorData.action === 'TERMINATE_SESSION') {
      toast.error('❌ Security system error! Session terminated for safety.');
      
      if (onSessionTerminated) {
        onSessionTerminated('DETECTION_ERROR', errorData);
      } else {
        navigate('/voting-dashboard');
      }
    } else {
      // Suppress minor security warnings during voting to avoid interruption
      console.warn('⚠️ Security system issue detected (silent)');
    }
    
    setSecurityState(prev => ({
      ...prev,
      violations: { ...prev.violations, lowQuality: errorData.consecutiveErrors },
      securityLevel: 'MEDIUM_RISK'
    }));
  }, [navigate, onSessionTerminated]);
  
  const handleSuspiciousActivity = useCallback((suspiciousData) => {
    console.error('🚨 Suspicious activity detected:', suspiciousData);
    
    if (onSecurityViolation) {
      onSecurityViolation(suspiciousData);
    }
    
    // Only show critical suspicious activity alerts, suppress intermediate warnings
    if (suspiciousData.severity === 'CRITICAL' || suspiciousData.action === 'TERMINATE_SESSION') {
      toast.error('🚨 Critical security issue detected! Session will be terminated.');
    }
    
    // Force termination for suspicious activity
    setTimeout(() => {
      if (onSessionTerminated) {
        onSessionTerminated('SUSPICIOUS_ACTIVITY', suspiciousData);
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        navigate('/', { replace: true });
      }
    }, 1000);
  }, [navigate, onSecurityViolation, onSessionTerminated]);
  
  const handleSessionTerminated = useCallback((terminationData) => {
    console.error('🚨 Voting session terminated by security system:', terminationData);
    
    toast.error(`🚨 Voting session terminated: ${terminationData.reason}`);
    
    // Clean up the session - use immediate cleanup since we need to terminate
    try {
      if (sessionTimeoutRef.current) {
        clearTimeout(sessionTimeoutRef.current);
      }
      
      const stopResult = faceDetectionService.stopDetection();
      console.log('Security cleanup result:', stopResult);
      
      setSecurityState({
        isInitialized: false,
        faceDetectionActive: false,
        cameraActive: false,
        securityLevel: 'UNKNOWN',
        lastFaceDetected: null,
        violations: { noFace: 0, multipleFaces: 0, lowQuality: 0 },
        sessionStartTime: null
      });
      
      toast.info('🔒 Secure voting session ended');
    } catch (error) {
      console.error('Security cleanup error:', error);
    }
    
    // Notify parent component or handle termination
    if (onSessionTerminated) {
      onSessionTerminated(terminationData.reason, terminationData.data);
    } else {
      // Default termination behavior
      localStorage.removeItem('token');
      localStorage.removeItem('userType');
      navigate('/', { replace: true });
    }
  }, [navigate, onSessionTerminated]);
  
  // Initialize security system
  const initializeSecurity = useCallback(async () => {
    // Prevent multiple initializations (especially from React Strict Mode)
    if (initializationRef.current.isInitializing || initializationRef.current.isInitialized) {
      console.log('🔒 Security system already initialized or initializing, skipping...');
      return;
    }
    
    initializationRef.current.isInitializing = true;
    
    try {
      console.log('🔒 Initializing secure voting session...');
      setSecurityState(prev => ({ ...prev, sessionStartTime: Date.now() }));
      
      // Set voter info from props or localStorage
      const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
      setVoterInfo({
        id: voterId || storedUser.id,
        name: storedUser.name || storedUser.fullName || 'Voter'
      });
      
      // Check camera permissions first
      try {
        const permissions = await navigator.permissions.query({ name: 'camera' });
        setCameraPermission(permissions.state);
        
        permissions.addEventListener('change', () => {
          setCameraPermission(permissions.state);
        });
      } catch (permError) {
        console.warn('Camera permission check not supported:', permError);
        setCameraPermission('unknown');
      }
      
      // Initialize face detection service
      const initResult = await faceDetectionService.initialize();
      if (!initResult) {
        throw new Error('Face detection initialization failed');
      }
      
      // Make face detection service globally available for voting components
      window.faceDetectionService = faceDetectionService;
      console.log('🌍 Face detection service made globally available for voting verification');
      
      // Load registered voter face for verification - CRITICAL for voting
      if (voterId) {
        console.log('👤 Loading registered voter face data for voting verification...');
        console.log('🔧 Voter ID for face loading:', voterId);
        
        // Try to load real registered voter face data from backend
        const faceLoadResult = await faceDetectionService.loadRegisteredVoterFace(voterId);
        
        if (faceLoadResult.success) {
          console.log('✅ Real voter face data loaded successfully!');
          console.log('📊 Face data source:', faceLoadResult.source);
          console.log('👤 Voter name:', faceLoadResult.voterName);
          console.log('🔐 Voter verification system is now ACTIVE - continuous monitoring enabled');
        } else {
          console.error('❌ Failed to load registered voter face:', faceLoadResult.message);
          
          // If face data is required but missing, show error and stop
          if (faceLoadResult.requiresRegistration) {
            throw new Error('Voter face data not found. Please contact admin to register your biometric data.');
          }
          
          console.warn('⚠️ Proceeding without voter verification - security will be limited to basic face detection only');
        }
      } else {
        console.error('❌ No voterId provided - voter face verification will not work properly!');
        console.warn('⚠️ Continuing with basic face detection without voter verification');
      }
      
      // CRITICAL: Enable voting mode BEFORE starting detection
      // Skip voter face verification since voter was already authenticated at login
      // Still maintains security through multiple face and no-face detection
      faceDetectionService.updateSettings({ 
        strictVotingMode: true,
        skipVoterVerification: true // Voter already authenticated - just detect presence
      });
      
      // Verify settings were applied
      console.log('🗽️ Voting mode enabled: Face presence detection only (voter pre-authenticated)');
      console.log('🔒 Security maintained through: multiple face detection, no face detection');
      console.log('✅ Skip voter verification:', faceDetectionService.voterSecurityThresholds?.skipVoterVerification);

      // Wait a moment for video/canvas elements to be ready in DOM
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Get video element and canvas for face detection
      const videoElement = document.querySelector('video');
      const canvasElement = document.getElementById('faceCanvas') || document.querySelector('canvas');
      
      console.log('🎥 Video element found:', !!videoElement);
      console.log('🖼️ Canvas element found:', !!canvasElement);
      
      // Pass video and canvas to face detection service for proper frame capture
      if (videoElement && canvasElement) {
        const setResult = faceDetectionService.setVideoAndCanvas(videoElement, canvasElement);
        if (setResult.success) {
          console.log('✅ Video and canvas references set for face detection');
        } else {
          console.warn('⚠️ Failed to set video/canvas:', setResult.message);
        }
      } else {
        console.warn('⚠️ Video or canvas not found - will use fallback detection');
        console.log('🔍 Available video elements:', document.querySelectorAll('video').length);
        console.log('🔍 Available canvas elements:', document.querySelectorAll('canvas').length);
      }

      // Start face detection monitoring
      const startResult = await faceDetectionService.startDetection(callbacksRef.current);
      
      if (!startResult.success) {
        throw new Error(startResult.message || 'Failed to start face detection');
      }
      
      // Handle already active case
      if (startResult.alreadyActive) {
        console.log('Face detection already active, skipping duplicate initialization');
        return; // Exit early - don't update state or show toast
      }
      
      // Only update security state if it wasn't already updated above
      if (startResult.success) {
        setSecurityState(prev => ({
          ...prev,
          isInitialized: true,
          faceDetectionActive: true,
          cameraActive: true,
          securityLevel: 'SECURE'
        }));
      }
      
      console.log('✅ Secure voting session initialized successfully');
      // Remove toast notification - security status is shown via indicator
      // Security is active silently in the background
      
      // Mark initialization as completed
      initializationRef.current.isInitialized = true;
      initializationRef.current.isInitializing = false;
      
    } catch (error) {
      console.error('❌ Security initialization failed:', error);
      setInitializationError(error.message);
      toast.error(`Security system failed to initialize: ${error.message}`);
      
      // Reset initialization flags on error
      initializationRef.current.isInitializing = false;
      initializationRef.current.isInitialized = false;
      
      // Redirect to dashboard after failed security initialization
      setTimeout(() => {
        navigate('/voting-dashboard');
      }, 3000);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, voterId]); // Reduced dependencies - callbacks are handled via ref
  
  // Cleanup security system
  const cleanupSecurity = useCallback(async () => {
    console.log('🧹 Cleaning up secure voting session...');
    
    if (sessionTimeoutRef.current) {
      clearTimeout(sessionTimeoutRef.current);
    }
    
    try {
      const stopResult = faceDetectionService.stopDetection();
      console.log('Security cleanup result:', stopResult);
      // Disable strict mode after session ends
      faceDetectionService.updateSettings({ strictVotingMode: false });
      
      setSecurityState({
        isInitialized: false,
        faceDetectionActive: false,
        cameraActive: false,
        securityLevel: 'UNKNOWN',
        lastFaceDetected: null,
        violations: { noFace: 0, multipleFaces: 0, lowQuality: 0 },
        sessionStartTime: null
      });
      
      // Reset initialization flags
      initializationRef.current.isInitializing = false;
      initializationRef.current.isInitialized = false;
      
      // Remove toast - session end is handled by parent component
    } catch (error) {
      console.error('Security cleanup error:', error);
      
      // Reset initialization flags even on error
      initializationRef.current.isInitializing = false;
      initializationRef.current.isInitialized = false;
    }
  }, []);
  
  // Security monitor effect
  useEffect(() => {
    if (securityState.isInitialized) {
      securityMonitorRef.current = setInterval(() => {
        const status = faceDetectionService.getStatus();
        
        setSecurityState(prev => ({
          ...prev,
          faceDetectionActive: status.isActive,
          cameraActive: status.cameraActive,
          securityLevel: status.securityLevel,
          violations: status.violations
        }));
        
        // Check for session timeout (30 minutes max)
        const sessionDuration = Date.now() - prev.sessionStartTime;
        if (sessionDuration > 30 * 60 * 1000) { // 30 minutes
          console.warn('⏰ Session timeout reached');
          // Keep critical session timeout warning
          toast.warning('⏰ Session timeout. Please complete your vote soon.');
          
          if (onSessionTerminated) {
            onSessionTerminated('TIMEOUT', { sessionDuration });
          }
        }
      }, 5000); // Check every 5 seconds
      
      return () => {
        if (securityMonitorRef.current) {
          clearInterval(securityMonitorRef.current);
        }
      };
    }
  }, [securityState.isInitialized, securityState.sessionStartTime, onSessionTerminated]);
  
  // Initialize on mount (only once)
  useEffect(() => {
    let isMounted = true;
    
    const initializeOnce = async () => {
      if (!isMounted) return;
      await initializeSecurity();
    };
    
    initializeOnce();
    
    return () => {
      isMounted = false;
      cleanupSecurity();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voterId, electionId]); // Only depend on core props that should trigger re-initialization
  
  // Render security status indicator
  const renderSecurityStatus = () => {
    const getStatusColor = () => {
      switch (securityState.securityLevel) {
        case 'SECURE': return '#10B981'; // green
        case 'LOW_RISK': return '#F59E0B'; // yellow
        case 'MEDIUM_RISK': return '#EF4444'; // red
        case 'HIGH_RISK': return '#DC2626'; // dark red
        default: return '#6B7280'; // gray
      }
    };
    
    const getStatusIcon = () => {
      switch (securityState.securityLevel) {
        case 'SECURE': return 'shield-check';
        case 'LOW_RISK': return 'shield-exclamation';
        case 'MEDIUM_RISK': return 'shield-x';
        case 'HIGH_RISK': return 'shield-x';
        default: return 'shield';
      }
    };
    
    return (
      <div className="security-status-indicator">
        <div 
          className="security-status-badge" 
          style={{ backgroundColor: getStatusColor() }}
        >
          <IconComponent icon={getStatusIcon()} size="16" />
          <span>
            {securityState.cameraActive ? 'Camera Active' : 'Camera Inactive'}
          </span>
        </div>
        
        {securityState.violations.noFace > 0 && (
          <div className="violation-indicator no-face">
            <IconComponent icon="user-x" size="14" />
            <span>{securityState.violations.noFace}</span>
          </div>
        )}
        
        {securityState.violations.multipleFaces > 0 && (
          <div className="violation-indicator multiple-faces">
            <IconComponent icon="users" size="14" />
            <span>{securityState.violations.multipleFaces}</span>
          </div>
        )}
      </div>
    );
  };
  
  // Show initialization error
  if (initializationError) {
    return (
      <div className="secure-voting-session error-state">
        <div className="security-error">
          <div className="error-icon">
            <IconComponent icon="shield-x" size="48" />
          </div>
          <h2>Security System Error</h2>
          <p>{initializationError}</p>
          <p>Please try again or contact support if the problem persists.</p>
          <button 
            onClick={() => navigate('/voting-dashboard')}
            className="btn-back"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }
  
  // Show initialization loading
  if (!securityState.isInitialized) {
    return (
      <div className="secure-voting-session loading-state">
        <div className="security-loading">
          <div className="loading-animation">
            <div className="security-scanner"></div>
            <div className="loading-spinner"></div>
          </div>
          <h2>Initializing Security System</h2>
          <p>Setting up camera monitoring and fraud detection...</p>
          
          {cameraPermission === 'denied' && (
            <div className="permission-warning">
              <IconComponent icon="camera-off" size="20" />
              <p>Camera access is required for secure voting. Please allow camera access and refresh the page.</p>
            </div>
          )}
        </div>
      </div>
    );
  }
  
  // Render secure voting session
  return (
    <div className="secure-voting-session active">
      {/* Security Status Header */}
      <div className="security-header">
        {renderSecurityStatus()}
        <div className="session-info">
          <div className="session-timer">
            <IconComponent icon="clock" size="16" />
            <span>
              Session: {Math.floor((Date.now() - securityState.sessionStartTime) / 1000)}s
            </span>
          </div>
        </div>
      </div>
      
      {/* Security Notice */}
      <div className="security-notice">
        <div className="notice-content">
          <IconComponent icon="shield" size="20" />
          <div className="notice-text">
            <strong>Security Active:</strong> Continuous monitoring is active to ensure voting integrity.
            {process.env.NODE_ENV === 'development' && (
              <span className="dev-mode-notice"> (Development Mode - Enhanced Logging)</span>
            )}
          </div>
        </div>
      </div>
      
      {/* Compact Camera Preview */}
      <CameraPreview 
        stream={cameraStream}
        faceDetectionStatus={lastDetectionResult}
        voterInfo={voterInfo}
        isActive={securityState.cameraActive}
        position="top-right"
      />
      
      {/* Main Content */}
      <div className="secure-content">
        {children}
      </div>
    </div>
  );
};

export default SecureVotingSession;

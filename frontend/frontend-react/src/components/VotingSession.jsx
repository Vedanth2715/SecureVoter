import React, { useState, useRef, useEffect, useCallback } from 'react';
import Webcam from 'react-webcam';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import IconComponent from './IconComponent';
import './VotingSession.css';
import './VotingSessionSecurity.css';

/**
 * VotingSession Component
 * Enhanced voting session with 5-minute timer, continuous face monitoring,
 * and secure vote casting according to requirements
 */
const VotingSession = ({ 
  voterId, 
  electionId, 
  onVoteComplete, 
  onSessionTerminated 
}) => {
  // Session states
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(300); // 5 minutes in seconds
  
  // Voting states
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [voteSubmitted, setVoteSubmitted] = useState(false);
  const [transactionHash, setTransactionHash] = useState(null);
  
  // UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [faceMonitoringActive, setFaceMonitoringActive] = useState(false);
  const [securityStatus, setSecurityStatus] = useState('initializing');
  
  // Refs
  const webcamRef = useRef(null);
  const timerRef = useRef(null);
  const faceMonitorRef = useRef(null);
  const mountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanup();
    };
  }, []);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (faceMonitorRef.current) {
      clearInterval(faceMonitorRef.current);
      faceMonitorRef.current = null;
    }
    setFaceMonitoringActive(false);
  }, []);

  // Format time as MM:SS
  const formatTime = useCallback((seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Start the voting session timer
  const startTimer = useCallback(() => {
    console.log('🕐 Starting voting session timer');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      console.log('🕐 Cleared existing timer');
    }

    timerRef.current = setInterval(() => {
      setTimeRemaining(prev => {
        console.log('🕐 Timer tick:', prev, '=>', prev - 1);
        if (prev <= 1) {
          // Session expired
          console.log('🕐 Timer expired!');
          handleSessionExpired();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    console.log('🕐 Timer interval set, timerRef:', timerRef.current);
  }, [handleSessionExpired]);

  // Handle session expiration
  const handleSessionExpired = useCallback(() => {
    cleanup();
    setError('⏰ Voting window expired. Please re-login to try again.');
    setSessionActive(false);
    setTimeout(() => {
      onSessionTerminated?.('TIMER_EXPIRED');
    }, 2000);
  }, [cleanup, onSessionTerminated]);

  // Capture image from webcam
  const captureImage = useCallback(() => {
    const webcam = webcamRef.current;
    if (!webcam || !webcam.getScreenshot) {
      console.error('Webcam not available for capture');
      return null;
    }
    
    try {
      return webcam.getScreenshot({
        width: 640,
        height: 480,
        screenshotFormat: 'image/jpeg',
        screenshotQuality: 0.8
      });
    } catch (error) {
      console.error('Failed to capture image:', error);
      return null;
    }
  }, []);

  // Monitor for multiple faces
  const monitorFaces = useCallback(async () => {
    if (!sessionActive || !faceMonitoringActive || !mountedRef.current) {
      return;
    }

    try {
      const imageData = captureImage();
      if (!imageData) {
        console.warn('Could not capture image for face monitoring');
        return;
      }

      const response = await axios.post(
        `${API_CONFIG.BASE_URL}/api/biometric/detect-faces`,
        { imageData },
        {
          timeout: 8000,
          headers: API_CONFIG.getAuthHeaders()
        }
      );

      if (response.data && typeof response.data.faceCount === 'number') {
        const faceCount = response.data.faceCount;
        
        if (faceCount === 0) {
          // No face detected
          handleSecurityViolation('NO_FACE', 'No face detected. Voting session terminated for security.');
        } else if (faceCount > 1) {
          // CRITICAL: Multiple faces detected - IMMEDIATE TERMINATION
          console.error(`🚨🚨 MULTIPLE FACES DETECTED: ${faceCount} faces - ZERO TOLERANCE POLICY`);
          handleSecurityViolation('MULTIPLE_FACES', `Multiple faces detected (${faceCount}). Voting session terminated immediately.`);
        } else {
          // Single face - all good
          setSecurityStatus('secure');
        }
      }
    } catch (error) {
      console.error('Face monitoring error:', error);
      // Don't terminate session for monitoring errors, just log them
      if (error.response?.status === 400) {
        // Bad image data - likely temporary issue
        console.warn('Face monitoring: Bad image data, retrying...');
      }
    }
  }, [sessionActive, faceMonitoringActive, captureImage]);

  // Start face monitoring
  const startFaceMonitoring = useCallback(() => {
    if (faceMonitorRef.current) {
      clearInterval(faceMonitorRef.current);
    }

    setFaceMonitoringActive(true);
    setSecurityStatus('monitoring');
    
    // Monitor every 3 seconds
    faceMonitorRef.current = setInterval(monitorFaces, 3000);
    
    // Initial check after 2 seconds
    setTimeout(monitorFaces, 2000);
  }, [monitorFaces]);

  // Enhanced security violation handler with immediate termination for multiple faces
  const handleSecurityViolation = useCallback((type, message) => {
    console.error('🚨 SECURITY VIOLATION DETECTED:', { type, message });
    
    cleanup();
    setFaceMonitoringActive(false);
    setSecurityStatus('violated');
    
    // Immediate termination for multiple faces - no delays
    if (type === 'MULTIPLE_FACES') {
      setError(`⚠️ Multiple faces detected. Voting session terminated.`);
      setSessionActive(false);
      
      // Log the violation for admin review
      try {
        const violation = {
          type: 'MULTIPLE_FACES_DETECTED',
          timestamp: new Date().toISOString(),
          sessionId: sessionId,
          voterId: voterId,
          message: message,
          immediate: true
        };
        
        // Store violation in localStorage for admin audit
        const violations = JSON.parse(localStorage.getItem('voting_violations') || '[]');
        violations.unshift(violation);
        localStorage.setItem('voting_violations', JSON.stringify(violations.slice(0, 20)));
        
        console.log('📋 Security violation logged for admin review');
      } catch (error) {
        console.error('Failed to log security violation:', error);
      }
      
      // IMMEDIATE logout for security - no delay
      setTimeout(() => {
        onSessionTerminated?.(type);
      }, 1000); // Very short delay just to show the message
    } else {
      setError(`⚠️ ${message}`);
      setSessionActive(false);
      
      // Standard delay for other violations
      setTimeout(() => {
        onSessionTerminated?.(type);
      }, 3000);
    }
  }, [cleanup, onSessionTerminated, sessionId, voterId]);

  // Start voting session
  const startVotingSession = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      // Fetch election and candidates data
      const electionResponse = await axios.get(
        `${API_CONFIG.BASE_URL}/api/voter/election/${electionId}`,
        API_CONFIG.getAuthConfig()
      );

      if (!electionResponse.data.success) {
        throw new Error(electionResponse.data.message || 'Failed to load election data');
      }

      const election = electionResponse.data.election;
      const candidatesData = election.candidates || [];

      if (!candidatesData.length) {
        throw new Error('No candidates available for this election');
      }

      setCandidates(candidatesData);
      setSessionId(Date.now().toString()); // Simple session ID for now
      setSessionActive(true);
      setTimeRemaining(300); // 5 minutes
      console.log('🗳️ Session started, time remaining set to:', 300);

      // Start timer and face monitoring
      console.log('🗳️ About to start timer and face monitoring');
      startTimer();
      startFaceMonitoring();
      console.log('🗳️ Timer and face monitoring started');

    } catch (error) {
      console.error('Failed to start voting session:', error);
      setError(error.message || 'Failed to start voting session');
    } finally {
      setLoading(false);
    }
  }, [electionId, startTimer, startFaceMonitoring]);

  // Handle candidate selection
  const handleCandidateSelection = useCallback((candidate) => {
    if (loading || !sessionActive) return;
    
    setSelectedCandidate(candidate);
    setError('');
    
    // Provide haptic feedback
    if (navigator.vibrate) {
      navigator.vibrate(50);
    }
  }, [loading, sessionActive]);

  // Handle vote submission confirmation
  const handleVoteSubmit = useCallback(() => {
    if (!selectedCandidate) {
      setError('Please select a candidate before submitting your vote');
      return;
    }
    setShowConfirmation(true);
  }, [selectedCandidate]);

  // Submit the vote with mandatory face verification
  const confirmVoteSubmission = useCallback(async () => {
    if (!selectedCandidate || !sessionActive) return;

    setLoading(true);
    setShowConfirmation(false);

    try {
      // MANDATORY FACE VERIFICATION BEFORE VOTE SUBMISSION
      console.log('🔒 Starting mandatory face verification for vote submission...');
      
      // Step 1: Capture current image
      const imageData = captureImage();
      if (!imageData) {
        throw new Error('Unable to capture image for identity verification. Please ensure your camera is working.');
      }

      // Step 2: Verify voter identity with multi-face detection
      console.log('🔍 Verifying voter identity and checking for multiple faces...');
      const verificationResponse = await axios.post(
        `${API_CONFIG.BASE_URL}/api/biometric/verify-voter`,
        {
          voterId,
          imageData,
          challengeType: 'blink', // Require liveness detection
          sessionId
        },
        {
          ...API_CONFIG.getAuthConfig(),
          timeout: 30000 // 30 second timeout for verification
        }
      );

      if (!verificationResponse.data.success) {
        // Face verification failed - terminate voting
        const errorMessage = verificationResponse.data.message || 'Face verification failed';
        console.error('❌ Face verification failed:', errorMessage);
        
        // CRITICAL: Check for security violations during vote submission
        if (verificationResponse.data.securityViolation || verificationResponse.data.faceCount > 1) {
          console.error('🚨 CRITICAL: Multiple faces detected during vote submission - BLOCKING VOTE');
          handleSecurityViolation('MULTIPLE_FACES', `Security violation: Multiple faces detected during vote submission. Vote blocked.`);
          return;
        } else if (verificationResponse.data.faceCount === 0) {
          handleSecurityViolation('NO_FACE', `No face detected during vote submission: ${errorMessage}`);
          return;
        } else {
          // Identity verification failed
          setError(`❌ Identity verification failed: ${errorMessage}. Vote cannot be submitted.`);
          setLoading(false);
          return;
        }
      }

      console.log('✅ Face verification successful - proceeding with vote submission');
      
      const voteData = {
        electionId,
        candidateId: selectedCandidate._id || selectedCandidate.id,
        sessionId,
        timestamp: new Date().toISOString(),
        // Include security verification data
        securityData: {
          faceDetectionActive: true,
          biometricVerified: true,
          faceVerificationConfidence: verificationResponse.data.data?.faceConfidence || 0,
          securityLevel: 'HIGH',
          verificationTimestamp: new Date().toISOString()
        }
      };

      const response = await axios.post(
        `${API_CONFIG.BASE_URL}/api/voter/submit-vote`,
        voteData,
        API_CONFIG.getAuthConfig()
      );

      if (response.data.success) {
        // Vote submitted successfully
        cleanup();
        setSessionActive(false);
        setVoteSubmitted(true);
        setTransactionHash(response.data.voteData?.blockchain?.transactionHash);
        
        // Notify parent component
        onVoteComplete?.({
          success: true,
          candidate: selectedCandidate,
          transactionHash: response.data.voteData?.blockchain?.transactionHash
        });
      } else {
        throw new Error(response.data.message || 'Failed to submit vote');
      }
    } catch (error) {
      console.error('Vote submission error:', error);
      setError(error.response?.data?.message || error.message || 'Failed to submit vote');
    } finally {
      setLoading(false);
    }
  }, [selectedCandidate, sessionActive, electionId, sessionId, cleanup, onVoteComplete]);

  // Get timer color based on remaining time
  const getTimerColor = useCallback(() => {
    if (timeRemaining > 180) return '#10b981'; // green
    if (timeRemaining > 60) return '#f59e0b';   // yellow
    return '#ef4444'; // red
  }, [timeRemaining]);

  // Render start session screen
  const renderStartScreen = () => (
    <div className="voting-session-start">
      <div className="start-header">
        <h2>🗳️ Start Voting Session</h2>
        <p>Click "Vote Now" to begin your secure 5-minute voting session</p>
      </div>
      
      <div className="camera-preview">
        <Webcam
          ref={webcamRef}
          audio={false}
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: 640,
            height: 480,
            facingMode: "user"
          }}
          className="voting-webcam"
        />
        <div className="camera-overlay">
          <p>Camera Active - Please ensure good lighting</p>
        </div>
      </div>

      <button
        onClick={startVotingSession}
        disabled={loading}
        className="vote-now-button"
      >
        {loading ? (
          <>
            <div className="spinner"></div>
            <span>Starting Session...</span>
          </>
        ) : (
          <>
            <IconComponent icon="vote" size="20" />
            <span>Vote Now</span>
          </>
        )}
      </button>

      {error && (
        <div className="error-message">
          <IconComponent icon="warning" size="16" />
          {error}
        </div>
      )}
    </div>
  );

  // Render active voting session
  const renderVotingSession = () => (
    <div className="voting-session-active">
      {/* Timer and Security Header */}
      <div className="session-header">
        <div className="timer-display">
          <div className="timer-icon">⏱️</div>
          <div 
            className="timer-value" 
            style={{ color: getTimerColor() }}
          >
            {formatTime(timeRemaining)}
          </div>
          <div className="timer-label">minutes remaining to cast your vote</div>
        </div>
        
        <div className="security-monitor">
          <div className="webcam-small">
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              videoConstraints={{
                width: 320,
                height: 240,
                facingMode: "user"
              }}
              className="security-webcam"
            />
            <div className="security-indicator">
              <div className={`security-status ${securityStatus}`}>
                {securityStatus === 'monitoring' && '🔒 Security Active'}
                {securityStatus === 'secure' && '✅ Secure'}
                {securityStatus === 'violated' && '⚠️ Security Alert'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Candidates Section */}
      <div className="candidates-section">
        <h3>Select Your Candidate</h3>
        <div className="candidates-grid">
          {candidates.map((candidate, index) => (
            <div
              key={candidate._id || candidate.id || index}
              className={`candidate-card ${
                selectedCandidate?._id === candidate._id ? 'selected' : ''
              }`}
              onClick={() => handleCandidateSelection(candidate)}
            >
              <div className="candidate-photo">
                {candidate.photo ? (
                  <img src={candidate.photo} alt={candidate.name} />
                ) : (
                  <div className="candidate-avatar">
                    <IconComponent icon="profile" size="48" />
                  </div>
                )}
              </div>
              
              <div className="candidate-info">
                <h4>{candidate.name}</h4>
                <p className="party-name">{candidate.party}</p>
                {candidate.symbol && (
                  <div className="party-symbol">{candidate.symbol}</div>
                )}
              </div>
              
              <div className="select-radio">
                <input
                  type="radio"
                  checked={selectedCandidate?._id === candidate._id}
                  readOnly
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Submit Button */}
      <div className="vote-submit-section">
        <button
          onClick={handleVoteSubmit}
          disabled={!selectedCandidate || loading}
          className={`submit-vote-btn ${selectedCandidate ? 'ready' : ''}`}
        >
          {loading ? (
            <>
              <div className="spinner"></div>
              <span>Submitting...</span>
            </>
          ) : selectedCandidate ? (
            <>
              <IconComponent icon="check" size="20" />
              <span>Submit My Vote</span>
            </>
          ) : (
            <>
              <IconComponent icon="lock" size="20" />
              <span>Select Candidate First</span>
            </>
          )}
        </button>
        
        {selectedCandidate && (
          <p className="selection-summary">
            You selected: <strong>{selectedCandidate.name}</strong> ({selectedCandidate.party})
          </p>
        )}
      </div>

      {error && (
        <div className="error-message">
          <IconComponent icon="warning" size="16" />
          {error}
        </div>
      )}
    </div>
  );

  // Render confirmation modal
  const renderConfirmation = () => (
    <div className="confirmation-modal-overlay">
      <div className="confirmation-modal">
        <div className="modal-header">
          <h3>Confirm Your Vote</h3>
        </div>
        
        <div className="modal-content">
          <p>Are you sure you want to vote for:</p>
          <div className="selected-candidate-info">
            <strong>{selectedCandidate?.name}</strong>
            <span>{selectedCandidate?.party}</span>
          </div>
          <div className="security-verification-info">
            <div className="verification-step">
              <IconComponent icon="camera" size="16" />
              <span>Face verification will be performed</span>
            </div>
            <div className="verification-step">
              <IconComponent icon="shield" size="16" />
              <span>Identity will be confirmed</span>
            </div>
            <div className="verification-step">
              <IconComponent icon="users" size="16" />
              <span>Multiple faces will be checked</span>
            </div>
          </div>
          <div className="warning-text">
            <IconComponent icon="warning" size="16" />
            Your identity will be verified before submitting. This action cannot be undone.
          </div>
        </div>
        
        <div className="modal-actions">
          <button
            onClick={() => setShowConfirmation(false)}
            disabled={loading}
            className="btn-cancel"
          >
            Cancel
          </button>
          <button
            onClick={confirmVoteSubmission}
            disabled={loading}
            className="btn-confirm"
          >
            {loading ? 'Submitting...' : 'Confirm Vote'}
          </button>
        </div>
      </div>
    </div>
  );

  // Render success screen
  const renderSuccessScreen = () => (
    <div className="vote-success-screen">
      <div className="success-animation">
        <div className="checkmark">✅</div>
      </div>
      
      <h2>Your vote for {selectedCandidate?.name} has been recorded successfully.</h2>
      
      {transactionHash && (
        <div className="blockchain-receipt">
          <h4>Digital Receipt</h4>
          <div className="transaction-hash">
            <small>Blockchain Transaction Hash:</small>
            <code>{transactionHash}</code>
          </div>
        </div>
      )}
      
      <div className="lockout-message">
        <IconComponent icon="lock" size="20" />
        <p>You have already voted in this election.</p>
      </div>
    </div>
  );

  // Main render
  return (
    <div className="voting-session-container">
      {!sessionActive && !voteSubmitted && renderStartScreen()}
      {sessionActive && !voteSubmitted && renderVotingSession()}
      {voteSubmitted && renderSuccessScreen()}
      {showConfirmation && renderConfirmation()}
    </div>
  );
};

export default VotingSession;

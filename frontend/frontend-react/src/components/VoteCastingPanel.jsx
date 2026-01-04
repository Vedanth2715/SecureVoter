import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import votingSessionService from '../services/votingSessionService';
import voteLockoutService from '../services/voteLockoutService';
import { useVotingTimer } from '../hooks/useVotingTimer';
import SecureVotingSession from './SecureVotingSession';
// CameraPreview is now handled by SecureVotingSession component
import VoteConfirmationModal from './VoteConfirmationModal';
import IconComponent from './IconComponent';
import { toast } from 'react-toastify';
import './VoteCastingPanel.css';

function VoteCastingPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const [election, setElection] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [faceDetectionStatus, setFaceDetectionStatus] = useState(null);
  const [securityStatus, setSecurityStatus] = useState({ level: 'active', faceDetectionActive: false });
  const [isInitializing, setIsInitializing] = useState(false);
  
  // Define session handlers using useCallback to avoid reference issues
  const handleSessionExpired = useCallback(() => {
    toast.error('⏰ Voting session expired. Please try again.');
    voteLockoutService.endVotingSession(location.state?.electionId);
    navigate('/voting-dashboard');
  }, [navigate, location.state?.electionId]);
  
  const handleMultipleFacesDetected = useCallback(() => {
    toast.error('⚠️ Multiple faces detected. Voting session terminated for security.');
    voteLockoutService.applySecurityLockout(['MULTIPLE_FACES'], 60); // 1 hour lockout
    // Auto logout
    localStorage.removeItem('token');
    localStorage.removeItem('userType');
    navigate('/');
  }, [navigate]);
  
  const handleNoFaceDetected = useCallback(() => {
    toast.error('🚫 No face detected. Voting session terminated for security.');
    voteLockoutService.applySecurityLockout(['NO_FACE_EXTENDED'], 30); // 30 min lockout
    // Auto logout
    localStorage.removeItem('token');
    localStorage.removeItem('userType');
    navigate('/');
  }, [navigate]);
  
  const handleTimerUpdate = useCallback((timeData) => {
    // Timer update handling
    console.log('Timer update:', timeData);
  }, []);
  
  // Enhanced timer with audio alerts and warnings
  const timer = useVotingTimer(
    300, // 5 minutes
    handleSessionExpired, // onExpired
    (timeRemaining, warningLevel) => {
      console.log(`Timer warning: ${warningLevel} at ${timeRemaining} seconds`);
    } // onWarning
  );

  const electionId = location.state?.electionId;

  useEffect(() => {
    if (!electionId) {
      toast.error('Invalid election access');
      navigate('/voting-dashboard');
      return;
    }

    // Check if user can vote in this election
    const canVoteResult = voteLockoutService.canVote(electionId);
    if (!canVoteResult.allowed) {
      if (canVoteResult.reason === 'ALREADY_VOTED') {
        toast.error('You have already voted in this election');
        navigate('/voting-dashboard');
        return;
      } else if (canVoteResult.reason === 'SECURITY_LOCKOUT') {
        toast.error(canVoteResult.message);
        navigate('/voting-dashboard');
        return;
      }
    }

    initializeVotingSession();
    return () => {
      // Cleanup on component unmount
      votingSessionService.endSession();
      timer.resetTimer();
    };
  }, [electionId, navigate]); // Removed 'timer' from dependencies to prevent infinite loop

  const checkVoteStatus = async () => {
    try {
      // Check if user has already voted in this specific election
      const response = await axios.get(
        `${API_CONFIG.BASE_URL}/api/voter/vote-status/${electionId}`,
        API_CONFIG.getAuthConfig()
      );
      
      if (response.data.success) {
        return { hasVoted: response.data.hasVoted };
      } else {
        console.warn('Vote status check failed:', response.data.message);
        return { hasVoted: false };
      }
    } catch (error) {
      console.warn('Could not check vote status:', error);
      // If we can't check, assume they haven't voted and let the backend handle it
      return { hasVoted: false };
    }
  };
  
  const initializeVotingSession = async () => {
    // Prevent multiple simultaneous initializations
    if (isInitializing) {
      console.log('Session initialization already in progress, skipping...');
      return;
    }
    
    // Check if a session is already active
    if (votingSessionService.isSessionActive()) {
      console.log('Voting session is already active, skipping initialization');
      return;
    }
    
    try {
      setIsInitializing(true);
      setLoading(true);
      
      // Check vote status before proceeding
      console.log('🔍 Checking vote status before initializing session...');
      const voteStatus = await checkVoteStatus();
      if (voteStatus.hasVoted) {
        toast.error('You have already voted in this election');
        navigate('/voting-dashboard');
        return;
      }

      // Fetch election data
      const response = await axios.get(
        `${API_CONFIG.BASE_URL}/api/voter/election/${electionId}`,
        API_CONFIG.getAuthConfig()
      );

      if (response.data.success) {
        const electionData = response.data.election;
        console.log('Election data received:', electionData);
        
        setElection(electionData);
        const candidatesData = electionData.candidates || [];
        
        // Transform candidate data to ensure consistent field mapping
        const transformedCandidates = candidatesData.map((candidate, index) => {
          console.log(`Transforming candidate ${index}:`, candidate);
          return {
            _id: candidate._id || candidate.id,
            id: candidate._id || candidate.id,
            name: candidate.name || `Candidate ${index + 1}`,
            party: candidate.party || 'Independent',
            description: candidate.details || candidate.campaignDescription || candidate.description || '',
            photo: candidate.photoPath || candidate.photoUrl || candidate.photo || null,
            symbol: candidate.symbol || '',
            candidateNumber: candidate.candidateNumber || (index + 1)
          };
        });
        
        console.log('Transformed candidates data:', transformedCandidates);
        
        if (transformedCandidates.length === 0) {
          console.warn('No candidates found after transformation');
          // Remove warning toast - error will show below if needed
        } else {
          console.log(`Successfully loaded ${transformedCandidates.length} candidates`);
        }
        
        setCandidates(transformedCandidates);

        // Check if there are any candidates
        if (!candidatesData || candidatesData.length === 0) {
          toast.error('No candidates found for this election');
          navigate('/voting-dashboard');
          return;
        }

        // Check if election is active
        if (!electionData.isActive) {
          toast.error('This election is not currently active for voting');
          navigate('/voting-dashboard');
          return;
        }

        // Start voting session
        await votingSessionService.startSession(
          electionData.id,
          electionData.name,
          {
            onSessionExpired: handleSessionExpired,
            onMultipleFacesDetected: handleMultipleFacesDetected,
            onNoFaceDetected: handleNoFaceDetected,
            onTimerUpdate: handleTimerUpdate
          }
        );

        // Start lockout session tracking
        voteLockoutService.startVotingSession(electionData.id, electionData.name);

        // Start the enhanced timer
        timer.startTimer();
        
        setSessionActive(true);
      } else {
        throw new Error(response.data.message || 'Failed to load election data');
      }
    } catch (error) {
      console.error('Error initializing voting session:', error);
      toast.error('Failed to load election data');
      navigate('/voting-dashboard');
    } finally {
      setLoading(false);
      setIsInitializing(false);
    }
  };

  // handleSessionExpired is now defined earlier with useCallback

  // handleMultipleFacesDetected and handleNoFaceDetected are now defined earlier with useCallback

  const handleCandidateSelect = (candidate) => {
    if (submitting) return;
    
    // Provide haptic feedback (if supported)
    if (navigator.vibrate) {
      navigator.vibrate(50);
    }
    
    setSelectedCandidate(candidate);
    
    // Show success toast with animation
    toast.success(`🗳️ ${candidate.name} selected!`, {
      position: 'top-center',
      autoClose: 2000,
      hideProgressBar: false,
      closeOnClick: true,
      pauseOnHover: true,
      draggable: true,
    });
  };

  const handleVoteSubmit = () => {
    if (!selectedCandidate) {
      toast.warning('Please select a candidate before submitting your vote');
      return;
    }
    setShowConfirmation(true);
  };

  const confirmVoteSubmission = async () => {
    try {
      setSubmitting(true);

      // Get the session ID (prefer backend session ID if available)
      const currentSession = votingSessionService.getCurrentSession();
      const sessionId = currentSession?.backendSessionId || currentSession?.sessionId || Date.now().toString();
      
      // Ensure security requirements are met before submitting vote
      const hasActiveFaceDetection = securityStatus.faceDetectionActive;
      const hasBiometricVerification = securityStatus.biometricVerified === true; // only verified voter counts
      
      // For development, be more lenient but ensure basic security
      const isDevelopment = process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost';
      const finalBiometricVerified = isDevelopment ? (hasBiometricVerification || hasActiveFaceDetection) : hasBiometricVerification;
      const finalSecurityLevel = finalBiometricVerified ? 'HIGH' : 'MEDIUM';
      
      console.log('🔒 Security verification status:', {
        faceDetectionActive: hasActiveFaceDetection,
        biometricVerified: finalBiometricVerified,
        securityLevel: finalSecurityLevel,
        faceDetectionStatus: faceDetectionStatus?.status,
        isDevelopment
      });
      
      // If security requirements not met, show warning
      if (!finalBiometricVerified || !hasActiveFaceDetection) {
        toast.warning('⚠️ Please wait for face verification to complete before voting.', {
          position: 'top-center',
          autoClose: 3000
        });
        setSubmitting(false);
        setShowConfirmation(false);
        return;
      }
      
      const voteData = {
        electionId: election.id || election._id,
        candidateId: selectedCandidate._id || selectedCandidate.id,
        sessionId: sessionId,
        securityData: {
          faceDetectionActive: hasActiveFaceDetection,
          biometricVerified: finalBiometricVerified,
          otpVerified: true,
          securityLevel: finalSecurityLevel,
          faceVerificationConfidence: faceDetectionStatus?.confidence || 0,
          verificationTimestamp: new Date().toISOString()
        }
      };

      console.log('Submitting vote with data:', voteData);

      // Submit vote
      const response = await axios.post(
        `${API_CONFIG.BASE_URL}/api/voter/submit-vote`,
        voteData,
        API_CONFIG.getAuthConfig()
      );

      if (response.data.success) {
        // Record vote in lockout service
        const lockoutData = {
          electionName: election.name,
          candidateId: selectedCandidate._id || selectedCandidate.id,
          candidateName: selectedCandidate.name,
          candidateParty: selectedCandidate.party,
          transactionHash: response.data.voteData?.blockchain?.transactionHash,
          sessionId: sessionId,
          securityData: voteData.securityData
        };
        
        voteLockoutService.recordVote(election.id || election._id, lockoutData);
        
        // End sessions
        votingSessionService.endSession();
        timer.resetTimer();
        
        // Navigate to success page
        navigate('/vote-success', {
          state: {
            electionName: election.name,
            candidateName: selectedCandidate.name,
            candidateParty: selectedCandidate.party,
            transactionHash: response.data.voteData?.blockchain?.transactionHash,
            timestamp: new Date().toLocaleString(),
            voterId: localStorage.getItem('userId')
          }
        });
      } else {
        throw new Error(response.data.message || 'Failed to submit vote');
      }
    } catch (error) {
      console.error('Error submitting vote:', error);
      
      // Handle specific error cases
      if (error.response?.status === 409) {
        // Already voted - redirect to confirmation page or dashboard
        const alreadyVotedMessage = error.response?.data?.message || 'You have already voted in this election.';
        
        toast.error(`🚫 ${alreadyVotedMessage}`, {
          position: 'top-center',
          autoClose: 5000
        });
        
        // Record the voting attempt in lockout service to prevent future attempts
        voteLockoutService.recordVote(election.id || election._id, {
          alreadyVoted: true,
          errorMessage: alreadyVotedMessage
        });
        
        // Navigate to voting dashboard with error message
        setTimeout(() => {
          navigate('/voting-dashboard', {
            state: {
              error: 'already_voted',
              message: alreadyVotedMessage,
              electionName: election.name
            }
          });
        }, 2000);
      } else {
        const errorMessage = error.response?.data?.message || 
                            error.response?.data?.error || 
                            `Failed to submit vote (${error.response?.status}). Please try again.`;
        
        toast.error(errorMessage);
      }
      
      setSubmitting(false);
      setShowConfirmation(false);
    }
  };

  // Camera and security handlers
  const handleCameraStateChange = (state) => {
    console.log('📹 Camera state changed:', state);
    setCameraStream(state.stream);
    setSecurityStatus(prev => ({
      ...prev,
      faceDetectionActive: state.active
    }));
  };

  const handleFaceDetectionUpdate = (detectionData) => {
    setFaceDetectionStatus(detectionData);
    
    // Determine security level based on face detection status and voter verification
    const isMultipleFaces = detectionData.status === 'multiple_faces';
    const isNoFace = detectionData.status === 'no_face';
    const isVoterVerified = detectionData.voterVerified === true;
    
    setSecurityStatus(prev => ({
      ...prev,
      level: isVoterVerified ? 'secure' : isMultipleFaces ? 'error' : isNoFace ? 'warning' : 'active',
      securityLevel: isVoterVerified ? 'HIGH' : 'MEDIUM', // Treat only verified voter as HIGH
      biometricVerified: isVoterVerified,
      faceDetectionActive: true // Ensure this is always true when face detection is running
    }));
    
    // Log security status updates for debugging
    console.log('🔍 Face detection update:', {
      status: detectionData.status,
      voterVerified: isVoterVerified,
      biometricVerified: isVoterVerified,
      securityLevel: isVoterVerified ? 'HIGH' : 'MEDIUM',
      confidence: detectionData.confidence
    });
  };

  if (loading) {
    return (
      <div className="vote-casting-panel loading-state">
        <div className="loading-container">
          <div className="loading-animation">
            <div className="spinner-modern"></div>
            <div className="loading-dots">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
          <h2>Preparing Your Voting Session</h2>
          <p>Securing connection and loading election data...</p>
          <div className="loading-progress">
            <div className="loading-bar"></div>
          </div>
        </div>
      </div>
    );
  }

  const handleSecurityViolation = (violation) => {
    console.error('🚨 Security violation in voting panel:', violation);
    toast.error('🚨 Security violation detected! Redirecting to dashboard.');
    setTimeout(() => {
      navigate('/voting-dashboard');
    }, 2000);
  };
  
  const handleSessionTerminated = (reason, data) => {
    console.error('🚨 VoteCastingPanel: Voting session terminated:', reason, data);
    console.error('🔍 VoteCastingPanel: Termination details:', {
      reason: reason,
      dataType: typeof data,
      immediate: data?.immediate,
      severity: data?.severity,
      faceCount: data?.faceCount
    });
    
    // IMMEDIATE action - stop all voting-related services
    console.log('🛑 VoteCastingPanel: Immediately stopping all voting services');
    
    try {
      votingSessionService.endSession();
      console.log('✅ Voting session service ended');
    } catch (error) {
      console.error('❌ Error ending voting session:', error);
    }
    
    try {
      voteLockoutService.endVotingSession(electionId);
      console.log('✅ Vote lockout service ended');
    } catch (error) {
      console.error('❌ Error ending lockout session:', error);
    }
    
    try {
      timer.resetTimer();
      console.log('✅ Timer reset');
    } catch (error) {
      console.error('❌ Error resetting timer:', error);
    }
    
    setSessionActive(false);
    
    let message = 'Session terminated for security reasons.';
    let redirectPath = '/voting-dashboard';
    let lockoutDuration = 0;
    
    switch (reason) {
      case 'MULTIPLE_FACES':
        message = '⚠️ Multiple faces detected! Session terminated for security.';
        redirectPath = '/';
        lockoutDuration = 60; // 1 hour
        console.error('🚨 VoteCastingPanel: FRAUD PREVENTION - Multiple faces detected, applying 1-hour lockout');
        break;
      case 'NO_FACE':
        message = '🚫 Face not detected for extended period! Session terminated.';
        redirectPath = '/';
        lockoutDuration = 30; // 30 minutes
        console.error('🚨 VoteCastingSession: NO FACE - Extended period without face detection, applying 30-minute lockout');
        break;
      case 'DETECTION_ERROR':
        message = '❌ Security system error! Session terminated.';
        redirectPath = '/voting-dashboard';
        lockoutDuration = 15; // 15 minutes
        console.error('🚨 VoteCastingPanel: DETECTION ERROR - Security system failure, applying 15-minute lockout');
        break;
      case 'SUSPICIOUS_ACTIVITY':
        message = '🚨 Suspicious activity detected! Session terminated.';
        redirectPath = '/';
        lockoutDuration = 120; // 2 hours
        console.error('🚨 VoteCastingPanel: SUSPICIOUS ACTIVITY - Potential fraud detected, applying 2-hour lockout');
        break;
      default:
        message = 'Session terminated for security reasons.';
        redirectPath = '/voting-dashboard';
        lockoutDuration = 30; // 30 minutes
        console.error(`🚨 VoteCastingPanel: UNKNOWN REASON (${reason}) - Applying default 30-minute lockout`);
    }
    
    // Apply security lockout
    if (lockoutDuration > 0) {
      try {
        voteLockoutService.applySecurityLockout([reason], lockoutDuration);
        console.log(`✅ Applied ${lockoutDuration}-minute security lockout for ${reason}`);
      } catch (lockoutError) {
        console.error('❌ Error applying security lockout:', lockoutError);
      }
    }
    
    // Show immediate error message
    toast.error(message, {
      position: 'top-center',
      autoClose: false,
      hideProgressBar: false,
      closeOnClick: false,
      pauseOnHover: false,
      draggable: false
    });
    
    // For critical security violations (like multiple faces), redirect immediately
    const isImmediateRedirect = reason === 'MULTIPLE_FACES' || reason === 'SUSPICIOUS_ACTIVITY' || data?.immediate === true;
    const redirectDelay = isImmediateRedirect ? 500 : 2000; // 0.5s for critical, 2s for others
    
    console.log(`🔄 VoteCastingPanel: Redirecting to ${redirectPath} in ${redirectDelay}ms (immediate: ${isImmediateRedirect})`);
    
    // Cleanup and redirect
    setTimeout(() => {
      console.log('🔄 VoteCastingPanel: Executing redirect and cleanup');
      
      if (redirectPath === '/') {
        console.log('🗑️ Clearing all authentication data for security');
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        localStorage.removeItem('user');
        localStorage.removeItem('userId');
        localStorage.removeItem('voterId');
      }
      
      console.log(`🔄 Navigating to: ${redirectPath}`);
      navigate(redirectPath, { replace: true });
    }, redirectDelay);
  };

  return (
    <>
      <SecureVotingSession
        voterId={localStorage.getItem('voterId') || localStorage.getItem('userId')}
        electionId={electionId}
        onSecurityViolation={handleSecurityViolation}
        onSessionTerminated={handleSessionTerminated}
        onCameraStateChange={handleCameraStateChange}
        onFaceDetectionUpdate={handleFaceDetectionUpdate}
      >
      <div className="vote-casting-panel">
      {/* Progress Bar */}
      <div className="voting-progress">
        <div className="progress-steps">
          <div className="step active">
            <div className="step-indicator">1</div>
            <span>Select Candidate</span>
          </div>
          <div className={`step ${selectedCandidate ? 'active' : ''}`}>
            <div className="step-indicator">2</div>
            <span>Confirm Vote</span>
          </div>
          <div className="step">
            <div className="step-indicator">3</div>
            <span>Complete</span>
          </div>
        </div>
        <div className="progress-bar">
          <div 
            className="progress-fill" 
            style={{ width: selectedCandidate ? '66%' : '33%' }}
          ></div>
        </div>
      </div>

      {/* Header with Timer */}
      <div className="voting-header">
        <div className="election-info">
          <h1 className="election-title">{election?.name}</h1>
          <p className="election-description">{election?.description}</p>
        </div>
        <div className="timer-display">
          <div className={`timer-value timer-${timer.getTimerStatus.level}`}>
            <IconComponent icon="clock" size="24" />
            <span className="time-text">{timer.formatTime}</span>
          </div>
          <p className="timer-label">{timer.getTimerStatus.message}</p>
          <div className="timer-progress">
            <div 
              className="timer-progress-fill"
              style={{ 
                width: `${(300 - timer.timeRemaining) / 300 * 100}%`,
                backgroundColor: timer.getTimerStatus.color 
              }}
            ></div>
          </div>
          {timer.isRunning && (
            <div className="timer-controls">
              <button 
                className="timer-control pause" 
                onClick={timer.pauseTimer}
                title="Pause timer"
              >
                <IconComponent icon="pause" size="16" />
              </button>
            </div>
          )}
          {timer.isPaused && (
            <div className="timer-controls">
              <button 
                className="timer-control resume" 
                onClick={timer.resumeTimer}
                title="Resume timer"
              >
                <IconComponent icon="play" size="16" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Security Notice */}
      <div className="security-notice">
        <div className="notice-icon">
          <IconComponent icon="shield" size="20" />
        </div>
        <div className="notice-text">
          <p>
            <strong>Security Active:</strong> Camera monitoring is active to ensure voting integrity.
            {(process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost') && (
              <span className="dev-mode-warning"> (Development Mode: Face detection is disabled)</span>
            )}
          </p>
        </div>
      </div>

      {/* Candidates Section */}
      <div className="candidates-section">
        <h2 className="section-title">
          <IconComponent icon="users" size="24" />
          Select Your Candidate
        </h2>
        <div className="selection-hint">
          <p>Click on a candidate to select them for voting</p>
        </div>
        <div className="candidates-grid">
          {loading ? (
            <div className="loading-candidates">
              <div className="spinner"></div>
              <p>Loading candidates...</p>
            </div>
          ) : candidates && candidates.length > 0 ? (
            candidates.map((candidate, index) => (
              <div
                key={candidate._id || candidate.id || index}
                className={`candidate-card ${
                  selectedCandidate?._id === candidate._id ? 'selected' : ''
                } ${submitting ? 'disabled' : ''}`}
                onClick={() => handleCandidateSelect(candidate)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCandidateSelect(candidate);
                  }
                }}
                tabIndex={submitting ? -1 : 0}
                role="button"
                aria-label={`Select ${candidate.name || 'Candidate'} from ${candidate.party || 'Party'}`}
                aria-pressed={selectedCandidate?._id === candidate._id}
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <div className="candidate-selection-indicator">
                  {selectedCandidate?._id === candidate._id && (
                    <div className="selection-check">
                      <IconComponent icon="check" size="16" />
                    </div>
                  )}
                </div>
                
                <div className="candidate-photo">
                  {candidate.photo ? (
                    <img 
                      src={`${API_CONFIG.BASE_URL}${candidate.photo}`}
                      alt={candidate.name || 'Candidate'}
                      loading="lazy"
                      onError={(e) => {
                        console.log('Image failed to load:', candidate.photo);
                        e.target.style.display = 'none';
                        const avatar = e.target.parentElement.querySelector('.candidate-avatar');
                        if (avatar) avatar.style.display = 'flex';
                      }}
                      onLoad={(e) => {
                        console.log('Image loaded successfully:', candidate.photo);
                        const avatar = e.target.parentElement.querySelector('.candidate-avatar');
                        if (avatar) avatar.style.display = 'none';
                      }}
                    />
                  ) : null}
                  <div 
                    className="candidate-avatar" 
                    style={{ display: candidate.photo ? 'none' : 'flex' }}
                  >
                    <IconComponent icon="profile" size="48" />
                  </div>
                </div>
                
                <div className="candidate-info">
                  <h3 className="candidate-name">{candidate.name || 'Name Not Available'}</h3>
                  <div className="candidate-details">
                    <p className="candidate-party">
                      <span className="party-label">Party:</span>
                      <span className="party-name">{candidate.party || 'Independent'}</span>
                    </p>
                    {candidate.candidateNumber && (
                      <p className="candidate-number">
                        <span className="number-label">No:</span>
                        <span className="number-value">{candidate.candidateNumber}</span>
                      </p>
                    )}
                  </div>
                  {candidate.symbol && (
                    <div className="party-symbol">
                      <span className="symbol-label">Symbol:</span>
                      <span className="symbol-value">{candidate.symbol}</span>
                    </div>
                  )}
                </div>
                
                {candidate.description && (
                  <div className="candidate-description">
                    <p>{candidate.description}</p>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="no-candidates">
              <IconComponent icon="info" size="48" />
              <h3>No Candidates Available</h3>
              <p>There are currently no candidates registered for this election.</p>
            </div>
          )}
        </div>
      </div>

      {/* Vote Submission */}
      <div className="vote-submission">
        {!selectedCandidate && (
          <div className="selection-prompt">
            <IconComponent icon="pointer" size="24" />
            <p>Please select a candidate above to continue</p>
          </div>
        )}
        
        {selectedCandidate && (
          <div className="selection-summary animate-in">
            <div className="selection-card">
              <div className="selection-check-icon">
                <IconComponent icon="check" size="20" />
              </div>
              <div className="selection-details">
                <h3>Your Selection</h3>
                <p><strong>{selectedCandidate.name}</strong> - {selectedCandidate.party}</p>
              </div>
            </div>
          </div>
        )}
        
        <button
          onClick={handleVoteSubmit}
          disabled={!selectedCandidate || submitting}
          className={`submit-vote-button ${selectedCandidate ? 'ready' : ''}`}
        >
          {submitting ? (
            <>
              <div className="spinner-small"></div>
              <span>Submitting Vote...</span>
            </>
          ) : selectedCandidate ? (
            <>
              <IconComponent icon="vote" size="20" />
              <span>Submit My Vote</span>
              <div className="button-shine"></div>
            </>
          ) : (
            <>
              <IconComponent icon="lock" size="20" />
              <span>Select a Candidate First</span>
            </>
          )}
        </button>
        
        {selectedCandidate && (
          <div className="vote-security-notice">
            <IconComponent icon="shield" size="16" />
            <span>Your vote will be encrypted and recorded on the blockchain</span>
          </div>
        )}
      </div>

      </div>
      </SecureVotingSession>
      
      {/* Camera Preview is handled by SecureVotingSession component */}
      
      {/* Enhanced Vote Confirmation Modal */}
      <VoteConfirmationModal
        isOpen={showConfirmation}
        candidate={selectedCandidate}
        election={election}
        timeRemaining={timer.timeRemaining}
        securityStatus={securityStatus}
        onConfirm={confirmVoteSubmission}
        onCancel={() => setShowConfirmation(false)}
        isSubmitting={submitting}
        blockchainEnabled={true}
      />
    </>
  );
};

export default VoteCastingPanel;

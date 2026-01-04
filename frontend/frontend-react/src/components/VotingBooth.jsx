import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import { startVotingSession, validateVotingSession, submitVote, endVotingSession, getVotingSessionRemainingTime } from '../services/votingService';
import { setupPeriodicSecurityCheck } from '../services/securityService';
import VotingFaceMonitor from './VotingFaceMonitor';
import './VotingBooth.css';

const VotingBooth = ({ voterId, electionId, onVotingComplete }) => {
  const [sessionId, setSessionId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [remainingTime, setRemainingTime] = useState(300); // 5 minutes for voting session
  const [step, setStep] = useState('start-session'); // start-session, select-candidate, confirm-vote, vote-submitted
  
  // Face monitoring state
  const [faceMonitoringEnabled, setFaceMonitoringEnabled] = useState(false);
  const [securityViolations, setSecurityViolations] = useState([]);
  const [sessionTerminated, setSessionTerminated] = useState(false);
  
  const webcamRef = useRef(null);
  const timerRef = useRef(null);
  const securityCheckRef = useRef(null);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Clear timers and intervals
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      
      if (securityCheckRef.current) {
        securityCheckRef.current();
      }
      
      // End voting session if it exists
      if (sessionId) {
        endVotingSession(sessionId).catch(console.error);
      }
    };
  }, [sessionId]);
  
  // Start session timer
  const startSessionTimer = () => {
    // Clear any existing timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    
    setRemainingTime(300); // 5 minutes
    
    // Start local timer
    timerRef.current = setInterval(() => {
      setRemainingTime(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          // Auto-end session when time expires
          if (sessionId) {
            endVotingSession(sessionId).catch(console.error);
            // Notify user that time has expired
            setError('Voting session has expired. Please start a new session.');
            setStep('start-session');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };
  
  // Sync remaining time with server
  const syncRemainingTime = async () => {
    if (!sessionId) return;
    
    try {
      const result = await getVotingSessionRemainingTime(sessionId);
      
      if (result.success) {
        // Update local timer with server time
        setRemainingTime(result.remainingTime);
        
        // If session has expired on server, end local session
        if (result.remainingTime <= 0) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
          }
          setError('Voting session has expired. Please start a new session.');
          setStep('start-session');
        }
      }
    } catch (error) {
      console.error('Failed to sync remaining time:', error);
    }
  };
  
  // Periodically sync with server
  useEffect(() => {
    let syncInterval;
    
    if (sessionId && step !== 'start-session' && step !== 'vote-submitted') {
      // Initial sync
      syncRemainingTime();
      
      // Set up interval to sync every 30 seconds
      syncInterval = setInterval(syncRemainingTime, 30000);
    }
    
    return () => {
      if (syncInterval) {
        clearInterval(syncInterval);
      }
    };
  }, [sessionId, step]);
  
  // Format remaining time as MM:SS
  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };
  
  // Enhanced security violation handler with immediate termination for multi-face detection
  const handleSecurityViolation = async (violation) => {
    console.error('🚨 SECURITY VIOLATION DURING VOTING:', violation);
    
    setSecurityViolations(prev => [...prev, violation]);
    
    // IMMEDIATE termination for multiple faces or critical violations
    if (violation.terminateSession || violation.type === 'MULTIPLE_FACES_DETECTED' || violation.immediate) {
      console.error('🚨🚨 IMMEDIATE TERMINATION:', {
        type: violation.type,
        reason: violation.reason,
        immediate: violation.immediate,
        zeroTolerance: violation.zeroTolerance
      });
      
      setSessionTerminated(true);
      
      // Enhanced error message for multiple face detection
      if (violation.type === 'MULTIPLE_FACES_DETECTED') {
        setError(`⚠️ Multiple faces detected. Voting session terminated.`);
      } else {
        setError(`VOTING SESSION TERMINATED: ${violation.message}`);
      }
      
      setStep('session-terminated');
      
      // Log the violation for admin audit
      try {
        const auditLog = {
          type: 'SECURITY_VIOLATION',
          violation: violation,
          sessionId: sessionId,
          voterId: voterId,
          timestamp: new Date().toISOString(),
          immediate: violation.immediate || false,
          zeroTolerance: violation.zeroTolerance || false
        };
        
        // Store in localStorage for admin review
        const auditLogs = JSON.parse(localStorage.getItem('voting_booth_violations') || '[]');
        auditLogs.unshift(auditLog);
        localStorage.setItem('voting_booth_violations', JSON.stringify(auditLogs.slice(0, 30)));
        
        console.log('📋 Security violation logged to audit trail');
      } catch (error) {
        console.error('Failed to log security violation:', error);
      }
      
      // End the voting session immediately
      if (sessionId) {
        try {
          await endVotingSession(sessionId, { 
            reason: violation.reason, 
            violation,
            immediate: violation.immediate,
            securityTermination: true
          });
        } catch (endError) {
          console.error('Error ending session after security violation:', endError);
        }
      }
      
      // Clear timers
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      
      if (securityCheckRef.current) {
        securityCheckRef.current();
      }
      
      // Disable face monitoring
      setFaceMonitoringEnabled(false);
      
      // Notify parent component with enhanced violation data
      if (onVotingComplete) {
        onVotingComplete(false, null, { 
          terminated: true, 
          reason: violation.reason,
          violation,
          immediate: violation.immediate,
          securityBreach: violation.type === 'MULTIPLE_FACES_DETECTED'
        });
      }
    }
  };
  
  // Handle face monitoring updates
  const handleMonitoringUpdate = (update) => {
    console.log('🔍 Face monitoring update:', update);
    
    if (update.status === 'violation') {
      setSecurityViolations(prev => [...prev, update.violation]);
    }
  };
  
  // Start voting session
  const handleStartSession = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      // Start voting session
      const result = await startVotingSession(voterId, electionId);
      
      if (result.success) {
        setSessionId(result.sessionId);
        setCandidates(result.candidates || []);
        setStep('select-candidate');
        
        // Set the remaining time from server response
        if (result.sessionData && result.sessionData.expiresIn) {
          setRemainingTime(result.sessionData.expiresIn);
        } else {
          // Default to 5 minutes if not provided
          setRemainingTime(300);
        }
        
        // Start session timer
        startSessionTimer();
        
        // Enable face monitoring for security
        setFaceMonitoringEnabled(true);
        console.log('🔒 Face monitoring enabled for voting session:', result.sessionId);
        
        // Setup periodic security check (legacy)
        if (webcamRef.current) {
          securityCheckRef.current = setupPeriodicSecurityCheck(voterId, webcamRef, 30000); // Check every 30 seconds
        }
      } else {
        setError(result.message || 'Failed to start voting session');
      }
    } catch (error) {
      console.error('Start session error:', error);
      setError(error.message || 'Failed to start voting session');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle candidate selection
  const handleSelectCandidate = (candidate) => {
    setSelectedCandidate(candidate);
    setStep('confirm-vote');
  };
  
  // Handle vote submission
  const handleSubmitVote = async () => {
    if (!selectedCandidate || !sessionId) {
      setError('No candidate selected or invalid session');
      return;
    }
    
    try {
      setIsLoading(true);
      setError('');
      
      // Submit vote
      const result = await submitVote(sessionId, selectedCandidate.id);
      
      if (result.success) {
        // Clear timers
        if (timerRef.current) {
          clearInterval(timerRef.current);
        }
        
        if (securityCheckRef.current) {
          securityCheckRef.current();
        }
        
        setStep('vote-submitted');
        
        // Disable face monitoring after successful vote
        setFaceMonitoringEnabled(false);
        console.log('🔓 Face monitoring disabled - vote completed successfully');
        
        // Notify parent component
        if (onVotingComplete) {
          onVotingComplete(true, result.transactionHash);
        }
      } else {
        setError(result.message || 'Failed to submit vote');
      }
    } catch (error) {
      setError(error.message || 'Failed to submit vote');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle cancel vote confirmation
  const handleCancelConfirmation = () => {
    setSelectedCandidate(null);
    setStep('select-candidate');
  };
  
  // Render start session step
  const renderStartSession = () => (
    <div className="start-session-container">
      <h2>Start Voting Session</h2>
      <p>Click the button below to start your secure voting session</p>
      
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
        onClick={handleStartSession}
        disabled={isLoading}
        className="start-session-button"
      >
        {isLoading ? 'Starting...' : 'Start Voting Session'}
      </button>
      
      {error && <p className="error-message">{error}</p>}
    </div>
  );
  
  // Render candidate selection step
  const renderSelectCandidate = () => (
    <div className="select-candidate-container">
      <div className="session-header">
        <h2>Select Your Candidate</h2>
        <div className="timer">Time Remaining: {formatTime(remainingTime)}</div>
      </div>
      
      <div className="security-webcam">
        <Webcam
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: 240,
            height: 180,
            facingMode: "user"
          }}
        />
        <p className="security-note">Security monitoring active</p>
      </div>
      
      <div className="candidates-list">
        {candidates.length === 0 ? (
          <p>No candidates available for this election</p>
        ) : (
          candidates.map(candidate => (
            <div 
              key={candidate.id} 
              className={`candidate-card ${selectedCandidate?.id === candidate.id ? 'selected' : ''}`}
              onClick={() => handleSelectCandidate(candidate)}
            >
              <h3>{candidate.name}</h3>
              <p>{candidate.party}</p>
              {candidate.photoUrl && <img src={candidate.photoUrl} alt={candidate.name} />}
            </div>
          ))
        )}
      </div>
      
      {error && <p className="error-message">{error}</p>}
    </div>
  );
  
  // Render vote confirmation step
  const renderConfirmVote = () => (
    <div className="confirm-vote-container">
      <div className="session-header">
        <h2>Confirm Your Vote</h2>
        <div className="timer">Time Remaining: {formatTime(remainingTime)}</div>
      </div>
      
      <div className="security-webcam">
        <Webcam
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: 240,
            height: 180,
            facingMode: "user"
          }}
        />
        <p className="security-note">Security monitoring active</p>
      </div>
      
      <div className="confirmation-details">
        <h3>You are about to vote for:</h3>
        <div className="selected-candidate">
          <h3>{selectedCandidate?.name}</h3>
          <p>{selectedCandidate?.party}</p>
          {selectedCandidate?.photoUrl && <img src={selectedCandidate.photoUrl} alt={selectedCandidate.name} />}
        </div>
        
        <p className="warning">This action cannot be undone after confirmation.</p>
        
        <div className="confirmation-buttons">
          <button 
            onClick={handleCancelConfirmation}
            disabled={isLoading}
            className="cancel-button"
          >
            Back
          </button>
          
          <button 
            onClick={handleSubmitVote}
            disabled={isLoading}
            className="confirm-button"
          >
            {isLoading ? 'Submitting...' : 'Confirm Vote'}
          </button>
        </div>
      </div>
      
      {error && <p className="error-message">{error}</p>}
    </div>
  );
  
  // Render vote submitted step
  const renderVoteSubmitted = () => (
    <div className="vote-submitted-container">
      <h2>Vote Submitted Successfully</h2>
      <div className="success-animation">
        <svg className="checkmark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">
          <circle className="checkmark__circle" cx="26" cy="26" r="25" fill="none" />
          <path className="checkmark__check" fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8" />
        </svg>
      </div>
      <p>Your vote has been securely recorded on the blockchain.</p>
      <p>Thank you for participating in this election.</p>
    </div>
  );
  
  // Render session terminated step with enhanced security information
  const renderSessionTerminated = () => {
    const isMultiFaceViolation = securityViolations.some(v => v.type === 'MULTIPLE_FACES_DETECTED');
    
    return (
      <div className="session-terminated-container">
        <h2>🚨 Voting Session Terminated</h2>
        <div className="termination-details">
          <p className="termination-message">{error}</p>
          
          {isMultiFaceViolation && (
            <div className="critical-violation-notice">
              <h3>⚠️ Critical Security Violation</h3>
              <p>Multiple faces were detected during your voting session. Only the registered voter should be present during voting.</p>
              <p><strong>This violation has been logged for administrative review.</strong></p>
            </div>
          )}
          
          <div className="violations-summary">
            <h3>Security Event Log:</h3>
            <ul>
              {securityViolations.map((violation, index) => (
                <li key={index} className={`violation-${violation.severity || 'medium'}`}>
                  <strong>{violation.timestamp?.toLocaleTimeString() || 'Unknown time'}:</strong> 
                  <span className="violation-type">[{violation.type || 'SECURITY_VIOLATION'}]</span> 
                  {violation.message}
                  {violation.faceCount > 1 && (
                    <span className="face-count"> ({violation.faceCount} faces detected)</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          
          <div className="security-policy-notice">
            <h4>Security Policy</h4>
            <ul>
              <li>• Only the registered voter should be present during voting</li>
              <li>• Multiple faces result in immediate session termination</li>
              <li>• All security violations are logged for administrative review</li>
              <li>• Voting must be conducted in a private, secure environment</li>
            </ul>
          </div>
          
          <p className="security-note">This session was terminated to protect the integrity and secrecy of the election process.</p>
        </div>
        
        <div className="restart-actions">
          <button 
            onClick={() => { 
              setStep('start-session'); 
              setSessionTerminated(false); 
              setError(''); 
              setSecurityViolations([]);
            }} 
            className="restart-button"
          >
            Start New Session
          </button>
          <p className="restart-note">Ensure you are alone and in a private location before starting a new session.</p>
        </div>
      </div>
    );
  };
  
  // Render based on current step
  return (
    <div className="voting-booth-container">
      {/* Face Monitoring Component - Active during voting steps */}
      {faceMonitoringEnabled && !sessionTerminated && voterId && (
        <VotingFaceMonitor
          voterId={voterId}
          onSecurityViolation={handleSecurityViolation}
          onMonitoringUpdate={handleMonitoringUpdate}
          enabled={faceMonitoringEnabled}
          showPreview={false}
          monitoringInterval={2000} // Check every 2 seconds for strict monitoring
        />
      )}
      
      {step === 'start-session' && renderStartSession()}
      {step === 'select-candidate' && renderSelectCandidate()}
      {step === 'confirm-vote' && renderConfirmVote()}
      {step === 'vote-submitted' && renderVoteSubmitted()}
      {step === 'session-terminated' && renderSessionTerminated()}
      
      {/* Security Status Display */}
      {faceMonitoringEnabled && securityViolations.length > 0 && (
        <div className="security-alerts">
          <h4>⚠️ Security Alerts ({securityViolations.length})</h4>
          {securityViolations.slice(-3).map((violation, index) => (
            <div key={index} className={`security-alert ${violation.severity}`}>
              <span className="alert-time">{violation.timestamp?.toLocaleTimeString()}</span>
              <span className="alert-message">{violation.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VotingBooth;
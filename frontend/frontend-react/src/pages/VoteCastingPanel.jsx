import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import './VoteCastingPanel.css';
import IconComponent from '../components/IconComponent';
import VotingSecurityMonitor from '../components/VotingSecurityMonitor';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';

function VoteCastingPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedCandidate, setSelectedCandidate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [timeRemaining, setTimeRemaining] = useState(300); // 5 minutes
  const [timerActive, setTimerActive] = useState(true);
  const [sessionId, setSessionId] = useState(null);
  const [election, setElection] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [securityStatus, setSecurityStatus] = useState('active');
  const [confirmVote, setConfirmVote] = useState(false);

  // Get data from location state and fetch election details if needed
  useEffect(() => {
    const initializeVoting = async () => {
      if (location.state) {
        if (location.state.sessionId && location.state.election && location.state.candidates) {
          // Complete data provided
          setSessionId(location.state.sessionId);
          setElection(location.state.election);
          setCandidates(location.state.candidates || []);
          setTimeRemaining(location.state.timeRemaining || 300);
        } else if (location.state.electionId) {
          // Partial data - need to fetch election details and start session
          try {
            setIsLoading(true);
            
            // Fetch election details
            const electionResponse = await axios.get(
              `${API_CONFIG.BASE_URL}/api/voter/election/${location.state.electionId}`,
              API_CONFIG.getAuthConfig()
            );
            
            if (electionResponse.data.success) {
              const electionData = electionResponse.data.election;
              setElection(electionData);
              setCandidates(electionData.candidates || []);
              
              // Check if election has candidates
              if (!electionData.candidates || electionData.candidates.length === 0) {
                setError('This election has no candidates available for voting.');
                return;
              }
              
              // Start voting session
              const sessionResponse = await axios.post(
                `${API_CONFIG.BASE_URL}/api/voting/start-session`,
                {
                  userId: localStorage.getItem('voterId'),
                  electionId: location.state.electionId,
                  authenticationToken: localStorage.getItem('token')
                },
                API_CONFIG.getAuthConfig()
              );
              
              if (sessionResponse.data.success) {
                setSessionId(sessionResponse.data.sessionData.sessionId);
                setTimeRemaining(300); // 5 minutes
              } else {
                setError(sessionResponse.data.message || 'Failed to start voting session');
              }
            } else {
              setError('Failed to load election details');
            }
          } catch (err) {
            console.error('Error initializing voting:', err);
            setError('Failed to initialize voting session. Please try again.');
          } finally {
            setIsLoading(false);
          }
        } else {
          // No election data, redirect to dashboard
          navigate('/voting-dashboard');
        }
      } else {
        // No state at all, redirect to dashboard
        navigate('/voting-dashboard');
      }
    };
    
    initializeVoting();
  }, [location, navigate]);

  // Timer countdown
  useEffect(() => {
    let interval;
    if (timerActive && timeRemaining > 0) {
      interval = setInterval(() => {
        setTimeRemaining(prevTime => {
          const newTime = prevTime - 1;
          if (newTime <= 0) {
            handleSessionTimeout();
            return 0;
          }
          return newTime;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive, timeRemaining]);

  const handleSessionTimeout = () => {
    setError('Your voting session has expired.');
    setTimerActive(false);
    setTimeout(() => {
      navigate('/voting-dashboard', {
        state: { 
          timeout: true,
          message: 'Your voting session has expired. Please start a new session to vote.'
        }
      });
    }, 3000);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleCandidateSelection = (candidateId) => {
    setSelectedCandidate(candidateId);
    setError('');
  };

  const handleVoteConfirmation = () => {
    if (!selectedCandidate) {
      setError('Please select a candidate before proceeding.');
      return;
    }
    setConfirmVote(true);
  };

  const handleVoteSubmission = async () => {
    if (!selectedCandidate || !sessionId) {
      setError('Missing voting information. Please try again.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const selectedCandidateData = candidates.find(c => c._id === selectedCandidate);
      
      const response = await axios.post(
        `${API_CONFIG.BASE_URL}/api/voting/submit-vote`,
        {
          sessionId: sessionId,
          candidateId: selectedCandidate,
          electionId: election._id,
          voterId: localStorage.getItem('voterId'),
          timestamp: new Date().toISOString()
        },
        API_CONFIG.getAuthConfig()
      );

      if (response.data.success) {
        // Navigate to success page with vote details
        navigate('/vote-success', {
          state: {
            electionName: election.name,
            candidateName: selectedCandidateData.name,
            transactionHash: response.data.transactionHash,
            timestamp: new Date().toLocaleString()
          }
        });
      } else {
        setError(response.data.message || 'Failed to cast vote. Please try again.');
      }
    } catch (err) {
      console.error('Error casting vote:', err);
      setError('Failed to cast vote. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSecurityViolation = (violationData) => {
    setSecurityStatus('violation');
    setError(`Security violation detected: ${violationData.message}. Session will be terminated.`);
    setTimerActive(false);
    
    setTimeout(() => {
      navigate('/voting-dashboard', {
        state: {
          securityViolation: true,
          message: 'Voting session terminated due to security violation.'
        }
      });
    }, 3000);
  };

  if (isLoading || !election || (!candidates.length && !error)) {
    return (
      <div className="vote-casting-container loading">
        <div className="loading-message">
          <div className="spinner-modern"></div>
          <p>Loading voting interface...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="vote-casting-container">
      {/* Security Monitor */}
      <VotingSecurityMonitor
        enabled={timerActive && !confirmVote}
        onViolation={handleSecurityViolation}
        sessionId={sessionId}
      />

      {/* Header */}
      <div className="voting-header">
        <div className="election-info">
          <h1 className="election-title">{election.name}</h1>
          <p className="election-description">{election.description}</p>
        </div>
        
        <div className="timer-display">
          <div className={`timer ${timeRemaining < 60 ? 'urgent' : ''}`}>
            <IconComponent icon="clock" size="20" />
            <span>{formatTime(timeRemaining)}</span>
          </div>
          <p className="timer-label">Time Remaining</p>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="error-message">
          <IconComponent icon="alert" size="20" />
          <span>{error}</span>
        </div>
      )}

      {/* Voting Interface */}
      {!confirmVote ? (
        <div className="candidates-section">
          <h2 className="section-title">
            <IconComponent icon="ballot" size="24" />
            Select Your Candidate
          </h2>
          
          <div className="candidates-grid">
            {candidates.map((candidate) => (
              <div
                key={candidate._id}
                className={`candidate-card ${selectedCandidate === candidate._id ? 'selected' : ''}`}
                onClick={() => handleCandidateSelection(candidate._id)}
              >
                <div className="candidate-photo">
                  {candidate.photoPath ? (
                    <img 
                      src={`${API_CONFIG.BASE_URL}${candidate.photoPath}`} 
                      alt={candidate.name}
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.nextSibling.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <div className="photo-placeholder" style={candidate.photoPath ? {display: 'none'} : {}}>
                    <IconComponent icon="person" size="48" />
                  </div>
                </div>
                
                <div className="candidate-info">
                  <h3 className="candidate-name">{candidate.name}</h3>
                  <p className="candidate-details">{candidate.details}</p>
                  {candidate.party && (
                    <p className="candidate-party">{candidate.party}</p>
                  )}
                </div>
                
                <div className="selection-indicator">
                  {selectedCandidate === candidate._id && (
                    <IconComponent icon="check" size="24" />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="voting-actions">
            <button
              onClick={handleVoteConfirmation}
              disabled={!selectedCandidate || isLoading}
              className="proceed-button"
            >
              <IconComponent icon="arrow-right" size="20" />
              <span>Proceed to Confirm Vote</span>
            </button>
          </div>
        </div>
      ) : (
        /* Vote Confirmation */
        <div className="confirmation-section">
          <h2 className="section-title">
            <IconComponent icon="check-circle" size="24" />
            Confirm Your Vote
          </h2>
          
          <div className="confirmation-card">
            <div className="confirmation-warning">
              <IconComponent icon="alert" size="24" />
              <p>
                <strong>Important:</strong> Once you confirm your vote, it cannot be changed. 
                Your vote will be permanently recorded on the blockchain.
              </p>
            </div>
            
            <div className="vote-summary">
              <h3>You are voting for:</h3>
              <div className="selected-candidate">
                {(() => {
                  const candidate = candidates.find(c => c._id === selectedCandidate);
                  return candidate ? (
                    <>
                      <div className="candidate-photo-small">
                        {candidate.photoPath ? (
                          <img 
                            src={`${API_CONFIG.BASE_URL}${candidate.photoPath}`} 
                            alt={candidate.name}
                          />
                        ) : (
                          <div className="photo-placeholder-small">
                            <IconComponent icon="person" size="24" />
                          </div>
                        )}
                      </div>
                      <div className="candidate-details-small">
                        <h4>{candidate.name}</h4>
                        <p>{candidate.party}</p>
                      </div>
                    </>
                  ) : null;
                })()}
              </div>
            </div>
            
            <div className="confirmation-actions">
              <button
                onClick={() => setConfirmVote(false)}
                disabled={isLoading}
                className="back-button"
              >
                <IconComponent icon="arrow-left" size="20" />
                <span>Back to Selection</span>
              </button>
              
              <button
                onClick={handleVoteSubmission}
                disabled={isLoading}
                className="confirm-vote-button"
              >
                {isLoading ? (
                  <>
                    <div className="spinner-small"></div>
                    <span>Casting Vote...</span>
                  </>
                ) : (
                  <>
                    <IconComponent icon="check" size="20" />
                    <span>Confirm & Cast Vote</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security Status */}
      <div className={`security-status ${securityStatus}`}>
        <div className="security-indicator">
          <IconComponent 
            icon={securityStatus === 'active' ? 'shield' : 'alert'} 
            size="16" 
          />
          <span>
            {securityStatus === 'active' ? 'Secure Session Active' : 'Security Warning'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default VoteCastingPanel;

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import MultiFaceAuth from '../components/MultiFaceAuth';
import OTPVerification from '../components/OTPVerification';
import IconComponent from '../components/IconComponent';
import { toast } from 'react-toastify';
import './VoterDashboard.css';

function VoterDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [voter, setVoter] = useState(null);
  const [elections, setElections] = useState([]);
  const [votedElections, setVotedElections] = useState(new Set());
  const [finishedElections, setFinishedElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showResultsDashboard, setShowResultsDashboard] = useState(false);
  const [selectedElectionResult, setSelectedElectionResult] = useState(null);
  const [loadingResults, setLoadingResults] = useState(false);

  useEffect(() => {
    // Check if user is authenticated
    const token = localStorage.getItem('token');
    const userType = localStorage.getItem('userType');
    
    if (!token || userType !== 'voter') {
      navigate('/voter-login');
      return;
    }

    const fetchVoterInfo = async () => {
      try {
        console.log('👤 Fetching voter information...');
        
        // Try multiple endpoints for voter info
        const endpointsToTry = [
          '/api/voter/info',
          '/api/voter/profile',
          '/api/auth/voter-status'
        ];
        
        for (const endpoint of endpointsToTry) {
          try {
            console.log(`🔍 Trying voter endpoint: ${endpoint}`);
            const response = await axios.get(`${API_CONFIG.BASE_URL}${endpoint}`, API_CONFIG.getAuthConfig());
            
            console.log(`✅ Voter response from ${endpoint}:`, response.data);
            
            if (response.data.success && response.data.voter) {
              setVoter(response.data.voter);
              console.log('✅ Voter info loaded successfully');
              return;
            } else if (response.data.success && response.data.user) {
              setVoter(response.data.user);
              console.log('✅ Voter info loaded from .user property');
              return;
            }
          } catch (endpointErr) {
            console.log(`⚠️ Failed to fetch voter from ${endpoint}:`, endpointErr.response?.status);
          }
        }
        
        // If all endpoints failed, try to get voter info from localStorage
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            console.log('🔧 Using stored user data as fallback:', userData);
            setVoter({
              name: userData.name || userData.fullName || 'Voter',
              id: userData.id,
              phone: userData.phone
            });
            return;
          } catch (parseErr) {
            console.error('Failed to parse stored user data:', parseErr);
          }
        }
        
        console.error('Failed to fetch voter info from all sources');
        toast.error('Unable to load voter information. Please login again.');
        navigate('/voter-login');
      } catch (err) {
        console.error('Error fetching voter info:', err);
        toast.error('Authentication error. Please login again.');
        navigate('/voter-login');
      }
    };

    const fetchElections = async () => {
      console.log('🗺 Fetching elections for voter dashboard...');
      
      // Try multiple endpoints to find elections
      const endpointsToTry = [
        '/api/election/active',
        '/api/elections',
        '/api/admin/elections', // Fallback to admin endpoint
        '/api/voter/elections'  // In case there's a voter-specific endpoint
      ];
      
      for (const endpoint of endpointsToTry) {
        try {
          console.log(`🔍 Trying endpoint: ${endpoint}`);
          
          const response = await axios.get(`${API_CONFIG.BASE_URL}${endpoint}`, API_CONFIG.getAuthConfig());
          
          console.log(`✅ Response from ${endpoint}:`, response.data);
          
          if (response.data.success && response.data.elections) {
            console.log(`✅ Found ${response.data.elections.length} elections from ${endpoint}`);
            setElections(response.data.elections || []);
            return; // Success, exit the loop
          } else if (response.data.success && response.data.data) {
            // Handle different response structure
            console.log(`✅ Found elections in .data property from ${endpoint}`);
            setElections(response.data.data || []);
            return;
          } else if (response.data && Array.isArray(response.data)) {
            // Handle direct array response
            console.log(`✅ Found direct array response from ${endpoint}`);
            setElections(response.data);
            return;
          }
        } catch (err) {
          console.log(`⚠️ Failed to fetch from ${endpoint}:`, err.response?.status, err.response?.data?.message || err.message);
          
          // Only set error if this is the last endpoint and we haven't found elections yet
          if (endpoint === endpointsToTry[endpointsToTry.length - 1]) {
            console.error('All election endpoints failed:', err);
            if (err.response?.status === 403) {
              setError('Access denied. Please ensure you are logged in as a voter.');
            } else if (err.response?.status === 404) {
              setError('No elections service found. Please contact support.');
            } else {
              setError('Failed to load elections. Please try again.');
            }
          }
        }
      }
      
      // If we get here, no endpoint worked
      console.log('⚠️ No elections found from any endpoint');
      setElections([]); // Set empty array instead of leaving it undefined
    };

    const fetchVotingHistory = async () => {
      try {
        const response = await axios.get(`${API_CONFIG.BASE_URL}/api/voter/voting-history`, API_CONFIG.getAuthConfig());
        if (response.data.success && response.data.votedElections) {
          setVotedElections(new Set(response.data.votedElections));
        }
      } catch (err) {
        console.log('Note: Could not fetch voting history (this is okay if no votes cast yet)');
      }
    };

    const fetchFinishedElections = async () => {
      try {
        const response = await axios.get(`${API_CONFIG.BASE_URL}/api/voter/finished-elections`, API_CONFIG.getAuthConfig());
        if (response.data.success) {
          // Backend already filters for resultsAnnounced: true
          setFinishedElections(response.data.elections || []);
        }
      } catch (err) {
        console.log('Note: Could not fetch finished elections (this is okay if no results available yet)');
      }
    };

    const initializeDashboard = async () => {
      setLoading(true);
      await Promise.all([
        fetchVoterInfo(),
        fetchElections(),
        fetchVotingHistory(),
        fetchFinishedElections()
      ]);
      setLoading(false);
    };

    initializeDashboard();
  }, [navigate, location]);

  // Update current time every minute for accurate election status
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // Update every minute
    
    return () => clearInterval(timer);
  }, []);

  // Helper function to determine election status
  const getElectionStatus = (election) => {
    const now = currentTime;
    const startTime = new Date(election.startTime);
    const endTime = new Date(election.endTime);
    
    if (now < startTime) {
      return {
        status: 'upcoming',
        label: 'Upcoming',
        color: 'warning',
        canVote: false
      };
    } else if (now > endTime) {
      return {
        status: 'closed',
        label: 'Closed',
        color: 'error',
        canVote: false
      };
    } else {
      return {
        status: 'ongoing',
        label: 'Ongoing',
        color: 'success',
        canVote: true
      };
    }
  };

  // Helper function to check if user has voted in this election
  const hasVoted = (electionId) => {
    return votedElections.has(electionId);
  };

  const startVoting = async (election) => {
    try {
      // Check if user has already voted in this election
      if (hasVoted(election._id)) {
        toast.info('You have already voted in this election.');
        return;
      }

      // Check if election is currently active
      const electionStatus = getElectionStatus(election);
      if (!electionStatus.canVote) {
        toast.error(`This election is ${electionStatus.label.toLowerCase()}. Voting is not allowed.`);
        return;
      }

      // Navigate directly to vote casting panel with simplified flow
      navigate('/vote-casting', { 
        state: { 
          electionId: election._id,
          electionName: election.name,
          electionDescription: election.description
        }
      });
    } catch (error) {
      console.error('Error starting voting:', error);
      toast.error('Failed to start voting session. Please try again.');
    }
  };

  const viewElectionResults = (electionId) => {
    if (!electionId) {
      toast.error('Unable to navigate to results: Election ID not available');
      return;
    }
    navigate(`/election-results/${electionId}`);
  };

  const toggleResultsDashboard = async () => {
    setShowResultsDashboard(!showResultsDashboard);
    if (!showResultsDashboard && finishedElections.length > 0 && !selectedElectionResult) {
      // If opening the dashboard and we haven't loaded results yet, load the first election result
      await fetchElectionResult(finishedElections[0]?._id);
    }
  };

  const fetchElectionResult = async (electionId) => {
    if (!electionId) return;
    
    try {
      setLoadingResults(true);
      
      const response = await axios.get(
        `${API_CONFIG.BASE_URL}/api/voter/election-results/${electionId}`,
        API_CONFIG.getAuthConfig()
      );
      
      if (response.data.success) {
        setSelectedElectionResult(response.data.results);
      } else {
        toast.error('Could not load election results');
      }
    } catch (error) {
      console.error('Error fetching election result:', error);
      toast.error(error.response?.data?.message || 'Failed to load results. Please try again.');
    } finally {
      setLoadingResults(false);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout');
      navigate('/');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  if (loading) {
    return (
      <div className="dashboard-modern">
        <div className="voter-dashboard-container">
          <div className="dashboard-main">
            <div className="text-center py-2xl">
              <div className="spinner-modern mb-md"></div>
              <p>Loading dashboard...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-modern">
      <div className="voter-dashboard-container">
        <header className="dashboard-header">
          <div className="dashboard-nav">
            <div className="dashboard-logo">🗳️ SecureVoter</div>
            {voter && (
              <div className="voter-info flex items-center gap-lg">
                <div className="status-indicator status-success animated-voter-info">
                  <IconComponent icon="profile" size="16" />
                  <span className="animated-voter-name">{voter.name || 'Voter'}</span>
                </div>
                {finishedElections.length > 0 && (
                  <button 
                    onClick={toggleResultsDashboard} 
                    className={`btn-modern ${showResultsDashboard ? 'btn-success' : 'btn-primary'} btn-sm mr-md`}
                  >
                    <IconComponent icon="chart" size="16" />
                    {showResultsDashboard ? 'Hide Results' : 'Show Results'}
                  </button>
                )}
                <button onClick={handleLogout} className="btn-modern btn-outline btn-sm">
                  Logout
                </button>
              </div>
            )}
          </div>
        </header>

      <main className="dashboard-main">
        {error && (
          <div className="alert-modern alert-error">
            <IconComponent icon="error" size="20" />
            {error}
          </div>
        )}

        {/* Inline Results Dashboard */}
        {showResultsDashboard && finishedElections.length > 0 && (
          <div className="card-modern mb-xl">
            <div className="card-header flex justify-between items-center">
              <div className="flex items-center">
                <div className="card-icon primary">
                  <IconComponent icon="chart" size="24" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">Results Dashboard</h3>
                  <p className="text-sm text-gray-600">View detailed election results</p>
                </div>
              </div>
              <button 
                onClick={toggleResultsDashboard} 
                className="btn-modern btn-outline btn-sm"
              >
                <IconComponent icon="close" size="16" />
                Close
              </button>
            </div>
            
            {/* Election Selector */}
            <div className="p-lg border-b border-gray-200">
              <div className="flex items-center mb-md">
                <span className="text-sm font-medium text-gray-700 mr-md">Select Election:</span>
                <select 
                  className="select-modern" 
                  onChange={(e) => fetchElectionResult(e.target.value)}
                  defaultValue={finishedElections[0]?._id}
                >
                  {finishedElections.map(election => (
                    <option key={election._id} value={election._id}>
                      {election.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            
            {/* Results Content */}
            <div className="p-xl">
              {loadingResults ? (
                <div className="text-center p-2xl">
                  <div className="spinner-modern mb-md"></div>
                  <p>Loading election results...</p>
                </div>
              ) : selectedElectionResult ? (
                <div className="results-dashboard-content">
                  {/* Winner Section */}
                  {selectedElectionResult.winner && (
                    <div className="winner-card mb-xl">
                      <div className="winner-badge">👑 WINNER</div>
                      <div className="winner-details">
                        <h3 className="font-semibold text-xl">{selectedElectionResult.winner.name}</h3>
                        <p className="text-gray-600">{selectedElectionResult.winner.party?.name || selectedElectionResult.winner.party || 'Independent'}</p>
                        <div className="votes-info">
                          <span className="vote-count">{selectedElectionResult.winner.voteCount?.toLocaleString()} votes</span>
                          <span className="vote-percentage">{selectedElectionResult.winner.votePercentage}%</span>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {/* Stats Section */}
                  <div className="stats-grid mb-xl">
                    <div className="stat-box">
                      <div className="stat-label">Total Votes</div>
                      <div className="stat-value">{selectedElectionResult.statistics.totalVotes?.toLocaleString()}</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label">Candidates</div>
                      <div className="stat-value">{selectedElectionResult.statistics.totalCandidates}</div>
                    </div>
                    {selectedElectionResult.statistics.participationRate && (
                      <div className="stat-box">
                        <div className="stat-label">Participation</div>
                        <div className="stat-value">{selectedElectionResult.statistics.participationRate}%</div>
                      </div>
                    )}
                  </div>
                  
                  {/* Results Table */}
                  <h4 className="font-semibold text-lg mb-md">Candidate Results</h4>
                  <div className="candidates-results-table">
                    {selectedElectionResult.candidates?.map((candidate, index) => (
                      <div key={candidate._id} className={`result-row ${index === 0 ? 'winner-row' : ''}`}>
                        <div className="candidate-rank">
                          {index === 0 && '🥇'}
                          {index === 1 && '🥈'}
                          {index === 2 && '🥉'}
                          {index > 2 && `#${index + 1}`}
                        </div>
                        <div className="candidate-info">
                          <div className="candidate-name">{candidate.name}</div>
                          <div className="candidate-party">{candidate.party?.name || candidate.party || 'Independent'}</div>
                        </div>
                        <div className="votes-visual">
                          <div className="vote-bar-container">
                            <div 
                              className={`vote-bar ${index === 0 ? 'vote-bar-winner' : ''}`}
                              style={{ width: `${candidate.votePercentage || 0}%` }}
                            ></div>
                          </div>
                          <div className="votes-text">
                            <span>{(candidate.voteCount || 0).toLocaleString()}</span>
                            <span className="vote-percent">{candidate.votePercentage || '0'}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  {/* View Full Results Button */}
                  <div className="text-center mt-xl">
                    <button 
                      onClick={() => viewElectionResults(selectedElectionResult.election?._id || finishedElections[0]?._id)}
                      className="btn-modern btn-primary"
                      disabled={!selectedElectionResult.election?._id && !finishedElections[0]?._id}
                    >
                      <IconComponent icon="external" size="16" />
                      View Full Results Page
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center p-xl">
                  <p>Select an election to view results</p>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="fade-in-up">
          {/* Main Elections Section */}
          <div className="card-modern">
            <div className="card-header">
              <div className="card-icon primary">
                <IconComponent icon="ballot" size="24" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-gray-900">Elections</h3>
                <p className="text-sm text-gray-600">Participate in democratic processes</p>
              </div>
            </div>
            
            {elections.length > 0 ? (
              <div className="elections-grid">
                {elections.map(election => {
                  const electionStatus = getElectionStatus(election);
                  const voted = hasVoted(election._id);
                  const startTime = new Date(election.startTime);
                  const endTime = new Date(election.endTime);
                  
                  return (
                    <div key={election._id} className="election-card-modern">
                      <div className="election-card-header">
                        <div className="election-icon">
                          🗳️
                        </div>
                        <div className="election-info">
                          <h4 className="election-title">{election.name}</h4>
                          <p className="election-description">{election.description}</p>
                        </div>
                        <div className={`election-status status-${electionStatus.color}`}>
                          {electionStatus.status === 'ongoing' && '🟢'}
                          {electionStatus.status === 'upcoming' && '🟡'}
                          {electionStatus.status === 'closed' && '🔴'}
                          <span>{electionStatus.label}</span>
                        </div>
                      </div>
                      
                      <div className="election-card-body">
                        <div className="election-dates">
                          <div className="date-info">
                            <span className="date-label">Starts:</span>
                            <span className="date-value">{startTime.toLocaleDateString()}</span>
                          </div>
                          <div className="date-info">
                            <span className="date-label">Ends:</span>
                            <span className="date-value">{endTime.toLocaleDateString()}</span>
                          </div>
                        </div>
                        
                        <div className="election-actions">
                          {voted ? (
                            <div className="vote-status voted">
                              <IconComponent icon="check" size="16" />
                              <span>Vote Recorded</span>
                            </div>
                          ) : electionStatus.canVote ? (
                            <button 
                              onClick={() => startVoting(election)}
                              className="btn-modern btn-primary btn-md vote-button"
                            >
                              <IconComponent icon="vote" size="18" />
                              Vote Now
                            </button>
                          ) : electionStatus.status === 'upcoming' ? (
                            <button 
                              disabled
                              className="btn-modern btn-outline btn-md"
                            >
                              <IconComponent icon="clock" size="18" />
                              Upcoming
                            </button>
                          ) : (
                            <button 
                              disabled
                              className="btn-modern btn-outline btn-md"
                            >
                              <IconComponent icon="lock" size="18" />
                              Closed
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center p-2xl">
                <div className="mb-lg">
                  <div className="text-6xl mb-lg" style={{filter: 'grayscale(0.3) drop-shadow(0 4px 8px rgba(0,0,0,0.1))'}}>
                    🗳️
                  </div>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-200"></div>
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="px-6 bg-white text-gray-500 font-medium tracking-wide">ELECTIONS</span>
                    </div>
                  </div>
                </div>
                <h3 className="text-xl font-semibold text-gray-700 mb-sm tracking-wide">No Active Elections</h3>
                <p className="text-gray-500 mb-lg font-medium">There are currently no elections available for voting.</p>
                <div className="inline-flex items-center px-6 py-3 border border-gray-200 rounded-full bg-gray-50 text-gray-600 text-sm font-medium">
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Check back soon for upcoming elections
                </div>
              </div>
            )}
          </div>
          
          {/* Election Results Section */}
          {finishedElections.length > 0 && (
            <div className="card-modern mt-xl">
              <div className="card-header">
                <div className="card-icon success">
                  <IconComponent icon="chart" size="24" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">Election Results</h3>
                  <p className="text-sm text-gray-600">View official announced results</p>
                </div>
              </div>
              
              <div className="elections-grid">
                {finishedElections.map(election => {
                  const endTime = new Date(election.endTime);
                  const announcedTime = new Date(election.resultsAnnouncedAt);
                  
                  return (
                    <div key={election._id} className="election-card-modern results-card">
                      <div className="election-card-header">
                        <div className="election-icon">
                          🏆
                        </div>
                        <div className="election-info">
                          <h4 className="election-title">{election.name}</h4>
                          <p className="election-description">{election.description}</p>
                        </div>
                        <div className="election-status status-success">
                          🎯
                          <span>Results Announced</span>
                        </div>
                      </div>
                      
                      <div className="election-card-body">
                        <div className="election-dates">
                          <div className="date-info">
                            <span className="date-label">Ended:</span>
                            <span className="date-value">{endTime.toLocaleDateString()}</span>
                          </div>
                          <div className="date-info">
                            <span className="date-label">Announced:</span>
                            <span className="date-value">{announcedTime.toLocaleDateString()}</span>
                          </div>
                        </div>
                        
                        <div className="election-results-preview">
                          {election.winners && election.winners.length > 0 && (
                            <div className="winner-preview">
                              <span className="winner-label">Winner:</span>
                              <span className="winner-name">{election.winners[0]?.name || 'View Results'}</span>
                            </div>
                          )}
                        </div>
                        
                        <div className="election-actions">
                          <button 
                            onClick={() => viewElectionResults(election._id)}
                            className="btn-modern btn-success btn-md results-button"
                          >
                            <IconComponent icon="chart" size="18" />
                            View Results
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          
          {/* Security Status Card */}
          <div className="card-modern mt-xl">
            <div className="card-header">
              <div className="card-icon warning">
                <IconComponent icon="shield" size="24" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-gray-900">Security Status</h3>
                <p className="text-sm text-gray-600">Your account security overview</p>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-md">
              <div className="status-indicator status-success">
                <IconComponent icon="check" size="16" />
                <span>Identity Verified</span>
              </div>
              <div className="status-indicator status-success">
                <IconComponent icon="fingerprint" size="16" />
                <span>Biometric Enrolled</span>
              </div>
              <div className="blockchain-status">
                <div className="blockchain-indicator"></div>
                <span>Blockchain Ready</span>
              </div>
            </div>
          </div>
        </div>
      </main>
      </div>
    </div>
  );
}

export default VoterDashboard;

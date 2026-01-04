import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import IconComponent from '../components/IconComponent';
import { toast } from 'react-toastify';
import './ElectionResults.css';

function ElectionResults() {
  const navigate = useNavigate();
  const { electionId } = useParams();
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (electionId) {
      fetchElectionResults();
    } else {
      setError('Invalid election ID');
      setLoading(false);
    }
  }, [electionId]);

  const fetchElectionResults = async () => {
    try {
      setLoading(true);
      
      // First try to get results from the voting system
      let response;
      try {
        response = await axios.get(
          `${API_CONFIG.BASE_URL}/api/voting/results/${electionId}`,
          API_CONFIG.getAuthConfig()
        );
        
        if (response.data.success) {
          // Transform the data to match expected format
          const transformedResults = {
            election: response.data.election,
            winner: response.data.results.length > 0 ? {
              name: response.data.results[0].candidate.name,
              party: response.data.results[0].candidate.party,
              voteCount: response.data.results[0].voteCount,
              votePercentage: response.data.results[0].percentage,
              photo: null // Add photo if available
            } : null,
            candidates: response.data.results.map((result, index) => ({
              _id: result.candidateId,
              name: result.candidate.name,
              party: result.candidate.party,
              symbol: result.candidate.symbol,
              voteCount: result.voteCount,
              votePercentage: result.percentage,
              position: index + 1
            })),
            statistics: {
              totalVotes: response.data.statistics.totalVotes,
              totalCandidates: response.data.results.length,
              participationRate: response.data.statistics.participationRate || null,
              announcedAt: response.data.statistics.timestamp
            }
          };
          setResults(transformedResults);
        } else {
          throw new Error(response.data.message || 'Results not available');
        }
      } catch (votingError) {
        // Fallback to original voter API
        console.log('Trying fallback API...');
        response = await axios.get(
          `${API_CONFIG.BASE_URL}/api/voter/election-results/${electionId}`,
          API_CONFIG.getAuthConfig()
        );
        
        if (response.data.success) {
          setResults(response.data.results);
        } else {
          throw votingError; // Use the original error
        }
      }
    } catch (error) {
      console.error('Error fetching election results:', error);
      if (error.response?.status === 403) {
        setError('Results have not been announced yet for this election.');
      } else if (error.response?.status === 404) {
        setError('Election not found.');
      } else {
        setError('Failed to load election results. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBackToDashboard = () => {
    navigate('/voting-dashboard');
  };

  const getProgressBarColor = (position) => {
    switch (position) {
      case 0: return 'winner';
      case 1: return 'second';
      case 2: return 'third';
      default: return 'default';
    }
  };

  if (loading) {
    return (
      <div className="results-container loading-state">
        <div className="loading-content">
          <div className="spinner-modern"></div>
          <p>Loading election results...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="results-container error-state">
        <div className="error-content">
          <div className="error-icon">
            <IconComponent icon="warning" size="48" />
          </div>
          <h2>Unable to Load Results</h2>
          <p>{error}</p>
          <button onClick={handleBackToDashboard} className="back-button">
            <IconComponent icon="arrow-left" size="20" />
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!results) {
    return (
      <div className="results-container error-state">
        <div className="error-content">
          <div className="error-icon">
            <IconComponent icon="ballot" size="48" />
          </div>
          <h2>No Results Available</h2>
          <p>Results for this election are not yet available.</p>
          <button onClick={handleBackToDashboard} className="back-button">
            <IconComponent icon="arrow-left" size="20" />
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="results-container">
      <div className="results-content">
        {/* Header */}
        <div className="results-header">
          <button onClick={handleBackToDashboard} className="back-nav-button">
            <IconComponent icon="arrow-left" size="20" />
            Back to Dashboard
          </button>
          
          <div className="election-title-section">
            <div className="trophy-icon">
              🏆
            </div>
            <div className="title-content">
              <h1 className="election-name">{results.election.name}</h1>
              <p className="election-description">{results.election.description}</p>
            </div>
          </div>
          
          <div className="results-badge">
            <IconComponent icon="check" size="16" />
            <span>Official Results</span>
          </div>
        </div>

        {/* Winner Announcement */}
        {results.winner && (
          <div className="winner-announcement">
            <div className="winner-crown">👑</div>
            <div className="winner-content">
              <h2 className="winner-title">Election Winner</h2>
              <div className="winner-info">
                <div className="winner-photo">
                  {results.winner.photo ? (
                    <img src={results.winner.photo} alt={results.winner.name} />
                  ) : (
                    <div className="winner-avatar">
                      <IconComponent icon="profile" size="32" />
                    </div>
                  )}
                </div>
                <div className="winner-details">
                  <h3 className="winner-name">{results.winner.name}</h3>
                  <p className="winner-party">{results.winner.party?.name || results.winner.party}</p>
                  <div className="winner-stats">
                    <span className="vote-count">{results.winner.voteCount?.toLocaleString()} votes</span>
                    <span className="vote-percentage">{results.winner.votePercentage}%</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="winner-celebration">
              <div className="celebration-particle"></div>
              <div className="celebration-particle"></div>
              <div className="celebration-particle"></div>
            </div>
          </div>
        )}

        {/* Statistics Dashboard */}
        <div className="statistics-dashboard">
          <div className="stat-card total-votes">
            <div className="stat-icon">
              <IconComponent icon="ballot" size="24" />
            </div>
            <div className="stat-content">
              <div className="stat-number">{results.statistics.totalVotes?.toLocaleString()}</div>
              <div className="stat-label">Total Votes Cast</div>
            </div>
          </div>

          <div className="stat-card total-candidates">
            <div className="stat-icon">
              <IconComponent icon="profile" size="24" />
            </div>
            <div className="stat-content">
              <div className="stat-number">{results.statistics.totalCandidates}</div>
              <div className="stat-label">Candidates</div>
            </div>
          </div>

          {results.statistics.participationRate && (
            <div className="stat-card participation">
              <div className="stat-icon">
                <IconComponent icon="chart" size="24" />
              </div>
              <div className="stat-content">
                <div className="stat-number">{results.statistics.participationRate}%</div>
                <div className="stat-label">Participation Rate</div>
              </div>
            </div>
          )}

          <div className="stat-card announced-date">
            <div className="stat-icon">
              <IconComponent icon="calendar" size="24" />
            </div>
            <div className="stat-content">
              <div className="stat-number">
                {new Date(results.statistics.announcedAt || results.election.endTime).toLocaleDateString()}
              </div>
              <div className="stat-label">Results Announced</div>
            </div>
          </div>
        </div>

        {/* Detailed Results */}
        <div className="detailed-results">
          <h2 className="section-title">Complete Results</h2>
          
          <div className="results-table">
            {results.candidates && results.candidates.length > 0 ? (
              results.candidates.map((candidate, index) => (
                <div 
                  key={candidate._id || candidate.candidateId || index} 
                  className={`candidate-result-row ${index === 0 ? 'winner-row' : ''}`}
                >
                  <div className="position-indicator">
                    {index === 0 && <div className="winner-badge">🥇</div>}
                    {index === 1 && <div className="second-badge">🥈</div>}
                    {index === 2 && <div className="third-badge">🥉</div>}
                    {index > 2 && <div className="position-number">{index + 1}</div>}
                  </div>

                  <div className="candidate-info-section">
                    <div className="candidate-photo-small">
                      {candidate.photo ? (
                        <img src={candidate.photo} alt={candidate.name} />
                      ) : (
                        <div className="candidate-avatar-small">
                          <IconComponent icon="profile" size="24" />
                        </div>
                      )}
                    </div>
                    
                    <div className="candidate-details-small">
                      <h4 className="candidate-name-small">{candidate.name}</h4>
                      <p className="candidate-party-small">{candidate.party?.name || candidate.party}</p>
                      {candidate.symbol && (
                        <span className="party-symbol-small">{candidate.symbol}</span>
                      )}
                    </div>
                  </div>

                  <div className="vote-statistics">
                    <div className="vote-info">
                      <div className="vote-count-large">{(candidate.voteCount || 0).toLocaleString()}</div>
                      <div className="vote-percentage-large">{candidate.votePercentage || '0.00'}%</div>
                    </div>
                    
                    <div className="progress-bar-container">
                      <div 
                        className={`progress-bar ${getProgressBarColor(index)}`}
                        style={{ width: `${candidate.votePercentage || 0}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="no-results-message">
                <IconComponent icon="info" size="48" />
                <p>No candidate results available</p>
              </div>
            )}
          </div>
        </div>

        {/* Election Timeline */}
        <div className="election-timeline">
          <h3 className="timeline-title">Election Timeline</h3>
          <div className="timeline-container">
            <div className="timeline-item completed">
              <div className="timeline-dot"></div>
              <div className="timeline-content">
                <h4>Election Started</h4>
                <p>{new Date(results.election.startTime).toLocaleString()}</p>
              </div>
            </div>
            
            <div className="timeline-item completed">
              <div className="timeline-dot"></div>
              <div className="timeline-content">
                <h4>Voting Closed</h4>
                <p>{new Date(results.election.endTime).toLocaleString()}</p>
              </div>
            </div>
            
            <div className="timeline-item completed">
              <div className="timeline-dot"></div>
              <div className="timeline-content">
                <h4>Results Announced</h4>
                <p>{new Date(results.statistics.announcedAt || results.election.endTime).toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="results-footer">
          <button onClick={handleBackToDashboard} className="primary-button">
            <IconComponent icon="home" size="20" />
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

export default ElectionResults;

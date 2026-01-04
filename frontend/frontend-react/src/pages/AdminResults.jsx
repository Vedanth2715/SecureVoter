import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './AdminResults.css';

const AdminResults = () => {
  const [searchParams] = useSearchParams();
  const [results, setResults] = useState({
    election: null,
    candidates: [],
    totalVotes: 0,
    winners: [],
    statistics: {}
  });
  const [elections, setElections] = useState([]);
  const [selectedElectionId, setSelectedElectionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishMessage, setPublishMessage] = useState('');
  const [loadingElections, setLoadingElections] = useState(true);

  useEffect(() => {
    fetchElections();
  }, []);
  
  useEffect(() => {
    if (selectedElectionId) {
      fetchElectionResults(selectedElectionId);
    }
  }, [selectedElectionId]);
  
  const fetchElections = async () => {
    try {
      const res = await axios.get(API_CONFIG.getUrl('/api/admin/elections'), 
        API_CONFIG.getAdminAuthConfig()
      );
      const electionsData = res.data?.elections || [];
      setElections(electionsData);
      
      // Check if there's an electionId in URL parameters
      const urlElectionId = searchParams.get('electionId');
      
      if (urlElectionId && electionsData.find(e => e._id === urlElectionId)) {
        console.log('🎯 AdminResults - Setting election from URL:', urlElectionId);
        setSelectedElectionId(urlElectionId);
      } else {
        // Auto-select the first ended election that can have results published
        const endedElection = electionsData.find(e => e.canPublishResults || e.resultsAnnounced);
        if (endedElection) {
          setSelectedElectionId(endedElection._id);
        } else if (electionsData.length > 0) {
          setSelectedElectionId(electionsData[0]._id);
        }
      }
    } catch (e) {
      console.error('❌ AdminResults - Error loading elections:', e);
      setError(`Unable to load elections: ${e.response?.data?.message || e.message}`);
    } finally {
      setLoadingElections(false);
    }
  };

  const fetchElectionResults = async (electionId) => {
    if (!electionId) return;
    
    try {
      setLoading(true);
      const res = await axios.get(
        API_CONFIG.getUrl(`/api/admin/elections/${electionId}/results`), 
        API_CONFIG.getAdminAuthConfig()
      );
      const data = res.data;
      console.log('🏆 AdminResults - API Response:', data);
      
      setResults({
        election: data.election || null,
        candidates: data.results || [],
        winners: data.winners || [],
        statistics: data.statistics || {},
        totalVotes: data.statistics?.totalVotes || 0
      });
      setError('');
    } catch (e) {
      console.error('❌ AdminResults - Error loading results:', e);
      console.error('❌ AdminResults - Error response:', e.response?.data);
      setError(`Unable to load results: ${e.response?.data?.message || e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const maxVotes = Math.max(1, ...results.candidates.map(c => c.votes || 0));

  const publishResults = async () => {
    if (!selectedElectionId || !results.election) {
      setPublishMessage('Please select an election first');
      return;
    }
    
    try {
      const res = await axios.post(
        API_CONFIG.getUrl(`/api/admin/elections/${selectedElectionId}/publish-results`), 
        {}, 
        API_CONFIG.getAdminAuthConfig()
      );
      setPublishMessage(res.data?.message || 'Results published successfully');
      // Refresh the election results to show updated status
      await fetchElectionResults(selectedElectionId);
      await fetchElections(); // Refresh election list
    } catch (e) {
      console.error('❌ AdminResults - Error publishing results:', e);
      console.error('❌ AdminResults - Publish error response:', e.response?.data);
      setPublishMessage(`Failed to publish results: ${e.response?.data?.message || e.message}`);
    }
  };
  
  const unpublishResults = async () => {
    if (!selectedElectionId || !results.election) {
      setPublishMessage('Please select an election first');
      return;
    }
    
    try {
      const res = await axios.post(
        API_CONFIG.getUrl(`/api/admin/elections/${selectedElectionId}/unpublish-results`), 
        {}, 
        API_CONFIG.getAdminAuthConfig()
      );
      setPublishMessage(res.data?.message || 'Results unpublished successfully');
      // Refresh the election results to show updated status
      await fetchElectionResults(selectedElectionId);
      await fetchElections(); // Refresh election list
    } catch (e) {
      console.error('❌ AdminResults - Error unpublishing results:', e);
      setPublishMessage(`Failed to unpublish results: ${e.response?.data?.message || e.message}`);
    }
  };

  if (loadingElections) return <div className="loading">Loading elections...</div>;
  
  const selectedElection = elections.find(e => e._id === selectedElectionId);
  const canPublish = selectedElection?.canPublishResults;
  const isPublished = selectedElection?.resultsAnnounced;

  return (
    <div className="admin-results-container">
      <div className="results-header">
        <div>
          <h1>Election Results Management</h1>
          <div className="election-selector">
            <label htmlFor="election-select">Select Election:</label>
            <select 
              id="election-select"
              value={selectedElectionId} 
              onChange={(e) => setSelectedElectionId(e.target.value)}
              className="election-dropdown"
            >
              <option value="">Choose an election...</option>
              {elections.map(election => (
                <option key={election._id} value={election._id}>
                  {election.name} ({election.computedStatus}) 
                  {election.resultsAnnounced ? ' - Published' : ''}
                </option>
              ))}
            </select>
          </div>
          {results.election && (
            <p className="subtitle">
              Election: {results.election.name} | 
              Status: {isPublished ? 'Results Published' : 'Results Private'}
            </p>
          )}
        </div>
        <div className="header-actions">
          {canPublish && !isPublished && (
            <button className="publish-btn" onClick={publishResults}>
              📢 Publish Results
            </button>
          )}
          {isPublished && (
            <button className="unpublish-btn" onClick={unpublishResults}>
              🔒 Unpublish Results
            </button>
          )}
          {!canPublish && !isPublished && selectedElection && (
            <div className="publish-info">
              ℹ️ Cannot publish - Election must be ended
            </div>
          )}
        </div>
      </div>

      {publishMessage && <div className="info-banner">{publishMessage}</div>}
      {error && <div className="error-message">{error}</div>}

      {loading && <div className="loading">Loading results...</div>}
      
      {results.election && (
        <div className="results-content">
          {/* Winner Announcement */}
          {results.winners && results.winners.length > 0 && (
            <div className="winner-section">
              <h2>🏆 Election Winner{results.winners.length > 1 ? 's' : ''}</h2>
              <div className="winners-list">
                {results.winners.map((winner, idx) => (
                  <div key={idx} className="winner-card">
                    <div className="winner-name">{winner.name}</div>
                    <div className="winner-party">{winner.party?.name || winner.party}</div>
                    <div className="winner-votes">{winner.voteCount} votes ({winner.percentage}%)</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* Election Statistics */}
          {results.statistics && (
            <div className="statistics-section">
              <h3>📊 Election Statistics</h3>
              <div className="stats-grid">
                <div className="stat-item">
                  <span className="stat-label">Total Votes:</span>
                  <span className="stat-value">{results.statistics.totalVotes || 0}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Valid Votes:</span>
                  <span className="stat-value">{results.statistics.validVotes || 0}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Total Candidates:</span>
                  <span className="stat-value">{results.statistics.totalCandidates || 0}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Biometric Verified:</span>
                  <span className="stat-value">{results.statistics.biometricVerifiedVotes || 0}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">High Security Votes:</span>
                  <span className="stat-value">{results.statistics.highSecurityVotes || 0}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Avg Voting Duration:</span>
                  <span className="stat-value">{results.statistics.avgVotingDuration || 0}s</span>
                </div>
              </div>
            </div>
          )}

          <div className="table-section">
            <h3>🗳️ Detailed Results</h3>
            <table className="results-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Candidate</th>
                  <th>Party</th>
                  <th>Votes</th>
                  <th>Percentage</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {results.candidates.map((c, idx) => (
                  <tr key={c.candidateId || idx} className={results.winners?.some(w => w.candidateId === c.candidateId) ? 'winner-row' : ''}>
                    <td className="rank-cell">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                    </td>
                    <td className="candidate-cell">
                      <strong>{c.name}</strong>
                    </td>
                    <td>{c.party?.name || c.party || '-'}</td>
                    <td className="votes-cell">{c.voteCount || 0}</td>
                    <td className="percentage-cell">{c.percentage}%</td>
                    <td className="status-cell">
                      {results.winners?.some(w => w.candidateId === c.candidateId) && (
                        <span className="winner-badge">WINNER</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminResults;


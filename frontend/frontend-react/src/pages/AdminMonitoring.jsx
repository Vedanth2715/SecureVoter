import React, { useEffect, useState } from 'react';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './AdminMonitoring.css';

const AdminMonitoring = () => {
  const [stats, setStats] = useState({
    activeVoters: 0,
    otpSentSuccess: 0,
    otpSentFailure: 0,
    votesCast: 0,
    alerts: []
  });
  const [isPaused, setIsPaused] = useState(false);
  const [activeElection, setActiveElection] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axios.get(
          API_CONFIG.getUrl('/api/admin/monitoring/summary'),
          API_CONFIG.getAdminAuthConfig()
        );
        console.log('📊 AdminMonitoring - API Response:', res.data);
        if (res.data?.data) {
          setStats(res.data.data);
        } else {
          setStats(res.data);
        }
      } catch (e) {
        console.error('❌ AdminMonitoring - Error loading stats:', e);
        console.error('❌ AdminMonitoring - Error response:', e.response?.data);
        setError(`Unable to load monitoring data: ${e.response?.data?.message || e.message}`);
      }
    };

  const fetchActiveElection = async () => {
    try {
      const res = await axios.get(
        API_CONFIG.getUrl('/api/election'),
        API_CONFIG.getAuthConfig()
      );
      const elections = res.data?.elections || [];
      console.log('🔍 AdminMonitoring - Elections found:', elections.length);
      
      // Find currently active election
      const active = elections.find(e => {
        const now = new Date();
        const startTime = new Date(e.startTime);
        const endTime = new Date(e.endTime);
        const isActive = e.status === 'active' && startTime <= now && endTime >= now;
        console.log('🔍 Election check:', {
          name: e.name,
          status: e.status,
          isCurrentlyActive: e.isCurrentlyActive,
          computedStatus: e.computedStatus,
          isPaused: e.isPaused,
          isActive
        });
        return isActive || e.isCurrentlyActive || e.computedStatus === 'active';
      });
      
      console.log('🎯 AdminMonitoring - Active election found:', active?.name || 'None');
      setActiveElection(active);
      setIsPaused(active?.isPaused || false);
    } catch (e) {
      console.error('❌ AdminMonitoring - Unable to fetch active election:', e);
    }
  };

    fetchStats();
    fetchActiveElection();
    const interval = setInterval(() => {
      fetchStats();
      fetchActiveElection();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const togglePauseElection = async () => {
    if (!activeElection) {
      setError('No active election found to pause/resume.');
      return;
    }
    
    try {
      console.log('⚡ AdminMonitoring - Toggling pause for election:', activeElection._id);
      
      const res = await axios.post(
        API_CONFIG.getUrl(`/api/election/${activeElection._id}/pause-toggle`),
        {},
        API_CONFIG.getAuthConfig()
      );
      
      console.log('⚙️ AdminMonitoring - Pause toggle response:', res.data);
      
      if (res.data?.success) {
        const newPausedState = res.data?.isPaused ?? !isPaused;
        setIsPaused(newPausedState);
        setError(''); // Clear any previous errors
        
        // Show success message
        const statusMessage = newPausedState ? '⏸️ Election paused successfully' : '▶️ Election resumed successfully';
        setError(statusMessage);
        setTimeout(() => setError(''), 3000); // Clear success message after 3 seconds
        
        // Update active election state
        setActiveElection(prev => prev ? {...prev, isPaused: newPausedState} : null);
      } else {
        setError('❌ Failed to toggle election state.');
      }
    } catch (e) {
      console.error('❌ AdminMonitoring - Error toggling pause:', e);
      console.error('❌ AdminMonitoring - Error response:', e.response?.data);
      setError(`❌ ${e.response?.data?.message || 'Failed to toggle election state.'}`);
    }
  };

  return (
    <div className="admin-monitoring-container">
      <div className="monitoring-header">
        <div className="header-info">
          <h1>Monitoring</h1>
          {activeElection && (
            <p className="active-election-info">
              Active Election: <strong>{activeElection.name}</strong>
              <span className={`status ${isPaused ? 'paused' : 'active'}`}>
                {isPaused ? 'PAUSED' : 'ACTIVE'}
              </span>
            </p>
          )}
        </div>
        <div className="header-actions">
          <button 
            className={`pause-btn ${isPaused ? 'paused' : ''}`} 
            onClick={togglePauseElection}
            disabled={!activeElection}
          >
            {isPaused ? 'Resume Election' : 'Pause Election'}
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-title">Voters Logged In Now</div>
          <div className="stat-value">{stats.activeVoters}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">OTP Sent (Success)</div>
          <div className="stat-value success">{stats.otpSentSuccess}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">OTP Sent (Failure)</div>
          <div className="stat-value danger">{stats.otpSentFailure}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Votes Cast</div>
          <div className="stat-value">{stats.votesCast}</div>
        </div>
      </div>

      <div className="alerts-section">
        <h2>Security Alerts</h2>
        {stats.alerts?.length ? (
          <ul className="alerts-list">
            {stats.alerts.map((a, idx) => (
              <li key={idx} className={`alert-item ${a.severity || 'info'}`}>
                <span className="alert-time">{a.time || ''}</span>
                <span className="alert-message">{a.message || ''}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="no-alerts">No alerts</div>
        )}
      </div>
    </div>
  );
};

export default AdminMonitoring;

 
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import API_CONFIG from '../services/apiConfig';
import VoterManagement from '../components/VoterManagement';
import './AdminDashboard.css';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [stats, setStats] = useState({});
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [analyticsError, setAnalyticsError] = useState('');

  // Validate token and fetch dashboard stats
  useEffect(() => {
    validateTokenAndFetchStats();
    
    // Set up periodic refresh of dashboard data
    const refreshInterval = setInterval(() => {
      validateTokenAndFetchStats(false); // false means don't show loading indicator
    }, 60000); // Refresh every minute
    
    return () => clearInterval(refreshInterval);
  }, []);

  const validateTokenAndFetchStats = async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    }
    
    try {
      const token = localStorage.getItem('token');
      const userType = localStorage.getItem('userType');
      const adminId = localStorage.getItem('adminId');
      
      console.log('AdminDashboard - Validating token and user type:', { userType, adminId });
      
      // Check if token and userType exist
      if (!token || userType !== 'admin' || !adminId) {
        throw new Error('Authentication required. Please login again.');
      }

      // Import checkAndRefreshToken and getAuthHeader functions
      const { checkAndRefreshToken } = await import('../services/authService');
      
      // Check token validity and refresh if needed
      const isTokenValid = await checkAndRefreshToken();
      if (!isTokenValid) {
        throw new Error('Session expired. Please login again.');
      }
      
      // Verify token is still valid with backend
      console.log('AdminDashboard - Fetching dashboard data');
      // Use API_CONFIG.getAdminAuthConfig() to ensure proper admin authentication headers
      const response = await axios.get(
        API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.ADMIN.DASHBOARD), 
        API_CONFIG.getAdminAuthConfig()
      );
      
      console.log('AdminDashboard - Data fetched successfully:', response.data);
      console.log('AdminDashboard - Full response:', response);
      // Handle both response formats (with or without data property)
      let dashboardData;
      if (response.data.data) {
        dashboardData = response.data.data;
      } else {
        dashboardData = response.data;
      }
      
      // Ensure we have the votesCast field
      if (dashboardData && (dashboardData.votesCast === undefined || dashboardData.votesCast === null)) {
        // If votesCast is not provided by the API, we'll add it with a default value
        dashboardData.votesCast = dashboardData.totalVotes || 0;
      }
      
      setStats(dashboardData);
      setError(''); // Clear any previous errors
      
      // Fetch comprehensive analytics
      await fetchAnalytics();
      
      setLoading(false);
    } catch (error) {
      console.error('AdminDashboard - Authentication or data fetch error:', error);
      
      // Handle different types of errors
      if (error.response) {
        // Server responded with an error status
        if (error.response.status === 401 || error.response.status === 403) {
          setError('Your session has expired. Redirecting to login...');
          // Clear any stale data
          setStats({});
          setTimeout(() => {
            logout(navigate);
          }, 2000);
        } else {
          setError(`Server error: ${error.response.data?.message || 'Failed to load dashboard data'}`);
          // Keep existing data if available
        }
      } else if (error.request) {
        // Request was made but no response received
        setError('Network error. Please check your connection and try again.');
        // Keep existing data if available
      } else if (error.message.includes('Authentication required') || error.message.includes('Session expired')) {
        setError(error.message + ' Redirecting to login...');
        // Clear any stale data
        setStats({});
        setTimeout(() => {
          logout(navigate);
        }, 2000);
      } else {
        // Error in setting up the request
        setError(error.message || 'Failed to load dashboard data. Please try again later.');
        // Keep existing data if available
      }
      
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const analyticsResponse = await axios.get(
        `${API_CONFIG.BASE_URL}/api/admin/analytics/dashboard`,
        API_CONFIG.getAdminAuthConfig()
      );
      
      if (analyticsResponse.data.success) {
        setAnalytics(analyticsResponse.data.data);
        setAnalyticsError('');
      }
    } catch (error) {
      console.error('Error fetching analytics:', error);
      setAnalyticsError('Failed to load detailed analytics');
    }
  };

  const handleLogout = () => {
    logout(navigate);
  };

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  if (error) {
    return (
      <div className="admin-dashboard-container">
        <div className="header">
          <h1>Admin Dashboard</h1>
        </div>
        <div className="error-message">
          <p>{error}</p>
        <button onClick={() => navigate('/login')} className="btn btn-primary">
          Go to Login
        </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard-container">
      <div className="header">
        <div className="header-content">
          <div className="header-title">
            <h1>Admin Dashboard</h1>
            <p>Comprehensive overview of the voting system</p>
          </div>
          <button onClick={handleLogout} className="logout-btn">
            <span>Logout</span>
          </button>
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="stat-card">
          <h3>Total Registered Voters</h3>
          <p>{analytics?.overview.totalVoters || stats.totalVoters || 0}</p>
          {analytics?.voters.registeredToday > 0 && (
            <span className="stat-badge">+{analytics.voters.registeredToday} today</span>
          )}
        </div>
        <div className="stat-card">
          <h3>Active Elections</h3>
          <p>{analytics?.elections.active || stats.activeElections || 0}</p>
          {analytics && (
            <span className="stat-detail">Total: {analytics.elections.total}</span>
          )}
        </div>
        <div className="stat-card">
          <h3>Total Votes Cast</h3>
          <p>{analytics?.voting.totalVotes || stats.votesCast || 0}</p>
          {analytics?.voting.votesToday > 0 && (
            <span className="stat-badge">+{analytics.voting.votesToday} today</span>
          )}
        </div>
        <div className="stat-card">
          <h3>System Health</h3>
          <p className={`health-status ${analytics?.overview.systemHealth?.toLowerCase() || 'warning'}`}>
            {analytics?.overview.systemHealth || 'Unknown'}
          </p>
          {analytics?.systemStatus && (
            <span className="stat-detail">{analytics.systemStatus.blockchain}</span>
          )}
        </div>
      </div>

      {/* Enhanced Analytics Section */}
      {analytics && (
        <div className="analytics-section">
          <h2>System Analytics</h2>
          
          {/* Voter Analytics */}
          <div className="analytics-grid">
            <div className="analytics-card">
              <h3>📊 Voter Statistics</h3>
              <div className="analytics-content">
                <div className="metric">
                  <span className="label">Approved Voters:</span>
                  <span className="value">{analytics.voters.approved}</span>
                </div>
                <div className="metric">
                  <span className="label">Pending Approval:</span>
                  <span className="value">{analytics.voters.pending}</span>
                </div>
                <div className="metric">
                  <span className="label">Face Registered:</span>
                  <span className="value">{analytics.voters.faceRegistered}</span>
                </div>
                <div className="metric">
                  <span className="label">Approval Rate:</span>
                  <span className="value">{analytics.voters.approvalRate}%</span>
                </div>
              </div>
            </div>

            <div className="analytics-card">
              <h3>🗳️ Voting Analytics</h3>
              <div className="analytics-content">
                <div className="metric">
                  <span className="label">Valid Votes:</span>
                  <span className="value">{analytics.voting.validVotes}</span>
                </div>
                <div className="metric">
                  <span className="label">Biometric Verified:</span>
                  <span className="value">{analytics.voting.biometricVerified}</span>
                </div>
                <div className="metric">
                  <span className="label">High Security:</span>
                  <span className="value">{analytics.voting.highSecurity}</span>
                </div>
                <div className="metric">
                  <span className="label">Avg Voting Time:</span>
                  <span className="value">{analytics.voting.avgVotingTime}s</span>
                </div>
              </div>
            </div>

            <div className="analytics-card">
              <h3>📈 Recent Activity</h3>
              <div className="analytics-content">
                <div className="metric">
                  <span className="label">New Voters (7d):</span>
                  <span className="value">{analytics.recentActivity.newVoters}</span>
                </div>
                <div className="metric">
                  <span className="label">New Votes (7d):</span>
                  <span className="value">{analytics.recentActivity.newVotes}</span>
                </div>
                <div className="metric">
                  <span className="label">New Elections (7d):</span>
                  <span className="value">{analytics.recentActivity.newElections}</span>
                </div>
              </div>
            </div>

            <div className="analytics-card">
              <h3>🏛️ Election Status</h3>
              <div className="analytics-content">
                <div className="metric">
                  <span className="label">Draft Elections:</span>
                  <span className="value">{analytics.elections.draft}</span>
                </div>
                <div className="metric">
                  <span className="label">Completed:</span>
                  <span className="value">{analytics.elections.completed}</span>
                </div>
                <div className="metric">
                  <span className="label">Results Published:</span>
                  <span className="value">{analytics.elections.resultsPublished}</span>
                </div>
              </div>
            </div>
          </div>

          {analyticsError && (
            <div className="analytics-error">
              <p>⚠️ {analyticsError}</p>
            </div>
          )}
        </div>
      )}

      <div className="dashboard-actions">
        <button className="btn btn-primary" onClick={() => navigate('/admin/voters/register')}>
          Register New Voter
        </button>
        <button className="btn btn-secondary" onClick={() => navigate('/admin/candidates')}>
          Manage Candidates
        </button>
        <button className="btn btn-info" onClick={() => navigate('/admin/elections')}>
          Manage Elections
        </button>
        <button className="btn btn-info" onClick={() => navigate('/admin/monitoring')}>
          Monitoring
        </button>
        <button className="btn btn-secondary" onClick={() => navigate('/admin/results')}>
          Results
        </button>
      </div>

      <div className="dashboard-summary">
        <h2>System Overview</h2>
        <div className="summary-grid">
          <div className="summary-item">
            <h3>System Health</h3>
            <p>✅ All systems operational</p>
          </div>
          <div className="summary-item">
            <h3>Security Status</h3>
            <p>✅ Enhanced security active</p>
          </div>
          <div className="summary-item">
            <h3>Blockchain Status</h3>
            <p>✅ Blockchain connected</p>
          </div>
          <div className="summary-item">
            <h3>Security Features</h3>
            <p>✅ Rate limiting active</p>
          </div>
        </div>
      </div>

      {/* Voter Management Section */}
      <div className="dashboard-section">
        <VoterManagement />
      </div>
    </div>
  );
};

export default AdminDashboard;

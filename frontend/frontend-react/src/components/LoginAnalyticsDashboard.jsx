import React, { useState, useEffect } from 'react';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './LoginAnalyticsDashboard.css';

const LoginAnalyticsDashboard = () => {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState('24h');

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const response = await axios.get(
        `${API_CONFIG.BASE_URL}/api/analytics/login/dashboard?timeRange=${timeRange}`,
        API_CONFIG.getAdminAuthConfig()
      );
      
      if (response.data.success) {
        setAnalytics(response.data.data);
        setError('');
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setError('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds) => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  const getStepSuccessRate = (step) => {
    const stepData = analytics?.stepAnalytics?.find(s => s._id === step);
    if (!stepData) return 0;
    
    const total = stepData.statuses.reduce((sum, status) => sum + status.count, 0);
    const successful = stepData.statuses.find(status => status.status === 'success')?.count || 0;
    
    return total > 0 ? ((successful / total) * 100).toFixed(1) : 0;
  };

  if (loading) {
    return <div className="analytics-loading">Loading analytics...</div>;
  }

  if (error) {
    return <div className="analytics-error">{error}</div>;
  }

  if (!analytics) {
    return <div className="analytics-no-data">No analytics data available</div>;
  }

  return (
    <div className="login-analytics-dashboard">
      <div className="analytics-header">
        <h2>Login Flow Analytics</h2>
        <div className="time-range-selector">
          <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
            <option value="1h">Last Hour</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="analytics-overview">
        <div className="overview-card">
          <h3>Total Attempts</h3>
          <div className="metric-value">{analytics.overview.totalAttempts}</div>
        </div>
        <div className="overview-card success">
          <h3>Successful Logins</h3>
          <div className="metric-value">{analytics.overview.successfulLogins}</div>
        </div>
        <div className="overview-card failed">
          <h3>Failed Attempts</h3>
          <div className="metric-value">{analytics.overview.failedLogins}</div>
        </div>
        <div className="overview-card success-rate">
          <h3>Success Rate</h3>
          <div className="metric-value">{analytics.overview.successRate}%</div>
        </div>
      </div>

      {/* Step Success Rates */}
      <div className="step-analytics">
        <h3>Success Rate by Authentication Step</h3>
        <div className="step-cards">
          <div className="step-card">
            <h4>Voter Validation</h4>
            <div className="step-success-rate">
              {getStepSuccessRate('voter_validation')}%
            </div>
          </div>
          <div className="step-card">
            <h4>Face Authentication</h4>
            <div className="step-success-rate">
              {getStepSuccessRate('face_auth')}%
            </div>
          </div>
          <div className="step-card">
            <h4>OTP Verification</h4>
            <div className="step-success-rate">
              {getStepSuccessRate('otp_verification')}%
            </div>
          </div>
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="performance-metrics">
        <h3>Login Performance</h3>
        <div className="performance-cards">
          <div className="performance-card">
            <h4>Average Login Time</h4>
            <div className="metric-value">
              {formatDuration(Math.round(analytics.performance.averageDuration || 0))}
            </div>
          </div>
          <div className="performance-card">
            <h4>Fastest Login</h4>
            <div className="metric-value">
              {formatDuration(analytics.performance.minDuration || 0)}
            </div>
          </div>
          <div className="performance-card">
            <h4>Slowest Login</h4>
            <div className="metric-value">
              {formatDuration(analytics.performance.maxDuration || 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Security Violations */}
      {analytics.securityViolations && analytics.securityViolations.length > 0 && (
        <div className="security-violations">
          <h3>Security Violations</h3>
          <div className="violations-list">
            {analytics.securityViolations.map((violation, index) => (
              <div key={index} className="violation-item">
                <div className="violation-type">{violation._id}</div>
                <div className="violation-count">{violation.count} occurrences</div>
                <div className="violation-last-seen">
                  Last seen: {new Date(violation.lastOccurrence).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hourly Pattern */}
      {analytics.hourlyPattern && analytics.hourlyPattern.length > 0 && (
        <div className="hourly-pattern">
          <h3>Login Attempts by Hour</h3>
          <div className="pattern-chart">
            {Array.from({ length: 24 }, (_, hour) => {
              const hourData = analytics.hourlyPattern.filter(p => p._id.hour === hour);
              const total = hourData.reduce((sum, h) => sum + h.count, 0);
              const maxHour = Math.max(
                ...analytics.hourlyPattern.map(p => 
                  analytics.hourlyPattern
                    .filter(h => h._id.hour === p._id.hour)
                    .reduce((sum, h) => sum + h.count, 0)
                )
              );
              const height = maxHour > 0 ? (total / maxHour) * 100 : 0;
              
              return (
                <div key={hour} className="hour-bar">
                  <div 
                    className="bar-fill" 
                    style={{ height: `${height}%` }}
                    title={`Hour ${hour}: ${total} attempts`}
                  ></div>
                  <div className="hour-label">{hour}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginAnalyticsDashboard;

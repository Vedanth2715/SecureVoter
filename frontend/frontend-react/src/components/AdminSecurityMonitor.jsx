import React, { useState, useEffect, useCallback } from 'react';
import './AdminSecurityMonitor.css';

/**
 * AdminSecurityMonitor Component
 * 
 * Provides administrators with real-time security monitoring capabilities including:
 * - Multi-face detection violations during voting sessions
 * - Security event audit trail
 * - Real-time alerts for critical violations
 * - Voting session termination logs
 */
const AdminSecurityMonitor = ({ className = '' }) => {
  const [securityLogs, setSecurityLogs] = useState([]);
  const [activeViolations, setActiveViolations] = useState([]);
  const [stats, setStats] = useState({
    totalViolations: 0,
    multiFaceViolations: 0,
    terminatedSessions: 0,
    activeMonitoring: 0
  });
  const [filter, setFilter] = useState('all'); // all, critical, multi-face, recent
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Load security logs from localStorage and aggregate data
  const loadSecurityData = useCallback(() => {
    try {
      // Aggregate logs from multiple sources
      const adminLogs = JSON.parse(localStorage.getItem('admin_security_logs') || '[]');
      const votingViolations = JSON.parse(localStorage.getItem('voting_violations') || '[]');
      const boothViolations = JSON.parse(localStorage.getItem('voting_booth_violations') || '[]');
      const monitorLogs = JSON.parse(localStorage.getItem('voting_security_log') || '[]');

      // Combine and normalize all logs
      const allLogs = [
        ...adminLogs.map(log => ({ ...log, source: 'admin_monitor' })),
        ...votingViolations.map(log => ({ ...log, source: 'voting_session' })),
        ...boothViolations.map(log => ({ ...log, source: 'voting_booth' })),
        ...monitorLogs.map(log => ({ 
          ...log, 
          source: 'face_monitor',
          timestamp: log.timestamp || new Date().toISOString()
        }))
      ];

      // Sort by timestamp (newest first)
      const sortedLogs = allLogs.sort((a, b) => 
        new Date(b.timestamp) - new Date(a.timestamp)
      );

      setSecurityLogs(sortedLogs);

      // Calculate statistics
      const multiFaceViolations = sortedLogs.filter(log => 
        log.type === 'MULTIPLE_FACES_DETECTED' || 
        log.violation?.type === 'MULTIPLE_FACES_DETECTED' ||
        log.violationType === 'MULTIPLE_FACES_DETECTED'
      );

      const terminatedSessions = sortedLogs.filter(log => 
        log.violation?.terminateSession || 
        log.violation?.immediate ||
        log.action === 'SESSION_TERMINATED'
      );

      setStats({
        totalViolations: sortedLogs.length,
        multiFaceViolations: multiFaceViolations.length,
        terminatedSessions: terminatedSessions.length,
        activeMonitoring: 0 // Would be populated by backend in production
      });

      // Filter active violations (within last 5 minutes)
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      const recentViolations = sortedLogs.filter(log => 
        new Date(log.timestamp) > fiveMinutesAgo
      );

      setActiveViolations(recentViolations);

    } catch (error) {
      console.error('Error loading security data:', error);
    }
  }, []);

  // Auto-refresh functionality
  useEffect(() => {
    loadSecurityData();

    if (autoRefresh) {
      const refreshInterval = setInterval(loadSecurityData, 5000); // Refresh every 5 seconds
      return () => clearInterval(refreshInterval);
    }
  }, [loadSecurityData, autoRefresh]);

  // Filter logs based on selected filter
  const getFilteredLogs = useCallback(() => {
    switch (filter) {
      case 'critical':
        return securityLogs.filter(log => 
          log.severity === 'CRITICAL' || 
          log.violation?.severity === 'critical' ||
          log.violation?.immediate
        );
      case 'multi-face':
        return securityLogs.filter(log => 
          log.type === 'MULTIPLE_FACES_DETECTED' || 
          log.violation?.type === 'MULTIPLE_FACES_DETECTED' ||
          log.violationType === 'MULTIPLE_FACES_DETECTED'
        );
      case 'recent':
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        return securityLogs.filter(log => new Date(log.timestamp) > oneHourAgo);
      default:
        return securityLogs;
    }
  }, [securityLogs, filter]);

  // Get severity level for styling
  const getSeverityLevel = (log) => {
    if (log.severity === 'CRITICAL' || log.violation?.severity === 'critical' || log.violation?.immediate) {
      return 'critical';
    }
    if (log.severity === 'HIGH' || log.violation?.severity === 'high') {
      return 'high';
    }
    if (log.severity === 'MEDIUM' || log.violation?.severity === 'medium') {
      return 'medium';
    }
    return 'low';
  };

  // Format timestamp for display
  const formatTimestamp = (timestamp) => {
    try {
      return new Date(timestamp).toLocaleString();
    } catch {
      return 'Invalid timestamp';
    }
  };

  // Get violation message for display
  const getViolationMessage = (log) => {
    if (log.message) return log.message;
    if (log.violation?.message) return log.violation.message;
    if (log.type === 'MULTIPLE_FACES_DETECTED') return 'Multiple faces detected during voting session';
    return 'Security violation detected';
  };

  // Clear all logs (with confirmation)
  const clearAllLogs = () => {
    if (window.confirm('Are you sure you want to clear all security logs? This action cannot be undone.')) {
      localStorage.removeItem('admin_security_logs');
      localStorage.removeItem('voting_violations');
      localStorage.removeItem('voting_booth_violations');
      localStorage.removeItem('voting_security_log');
      loadSecurityData();
    }
  };

  // Export logs as JSON
  const exportLogs = () => {
    const dataStr = JSON.stringify(securityLogs, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `security_logs_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`admin-security-monitor ${className}`}>
      <div className="security-monitor-header">
        <h2>🛡️ Security Monitoring Dashboard</h2>
        <div className="header-controls">
          <button 
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`auto-refresh-btn ${autoRefresh ? 'active' : ''}`}
          >
            {autoRefresh ? '⏸️ Pause' : '▶️ Resume'} Auto-Refresh
          </button>
          <button onClick={loadSecurityData} className="refresh-btn">
            🔄 Refresh
          </button>
        </div>
      </div>

      {/* Statistics Dashboard */}
      <div className="security-stats">
        <div className="stat-card">
          <h3>Total Violations</h3>
          <div className="stat-value">{stats.totalViolations}</div>
        </div>
        <div className="stat-card critical">
          <h3>Multi-Face Violations</h3>
          <div className="stat-value">{stats.multiFaceViolations}</div>
        </div>
        <div className="stat-card high">
          <h3>Terminated Sessions</h3>
          <div className="stat-value">{stats.terminatedSessions}</div>
        </div>
        <div className="stat-card">
          <h3>Active Violations (5min)</h3>
          <div className="stat-value">{activeViolations.length}</div>
        </div>
      </div>

      {/* Active Violations Alert */}
      {activeViolations.length > 0 && (
        <div className="active-violations-alert">
          <h3>🚨 Active Security Violations</h3>
          {activeViolations.slice(0, 3).map((violation, index) => (
            <div key={index} className={`active-violation ${getSeverityLevel(violation)}`}>
              <div className="violation-time">
                {formatTimestamp(violation.timestamp)}
              </div>
              <div className="violation-message">
                {getViolationMessage(violation)}
              </div>
              {violation.voterId && (
                <div className="violation-voter">Voter: {violation.voterId}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Filter and Controls */}
      <div className="monitoring-controls">
        <div className="filter-controls">
          <label>Filter: </label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All Events</option>
            <option value="critical">Critical Only</option>
            <option value="multi-face">Multi-Face Violations</option>
            <option value="recent">Recent (1 Hour)</option>
          </select>
        </div>
        
        <div className="action-controls">
          <button onClick={exportLogs} className="export-btn">
            📥 Export Logs
          </button>
          <button onClick={clearAllLogs} className="clear-btn">
            🗑️ Clear All Logs
          </button>
        </div>
      </div>

      {/* Security Events Log */}
      <div className="security-events-log">
        <h3>Security Events Log ({getFilteredLogs().length} events)</h3>
        <div className="events-list">
          {getFilteredLogs().length === 0 ? (
            <div className="no-events">
              <p>No security events found matching the current filter.</p>
            </div>
          ) : (
            getFilteredLogs().map((log, index) => (
              <div key={index} className={`security-event ${getSeverityLevel(log)}`}>
                <div className="event-header">
                  <div className="event-timestamp">
                    {formatTimestamp(log.timestamp)}
                  </div>
                  <div className="event-type">
                    {log.type || log.violation?.type || 'SECURITY_EVENT'}
                  </div>
                  <div className={`event-severity ${getSeverityLevel(log)}`}>
                    {getSeverityLevel(log).toUpperCase()}
                  </div>
                </div>
                
                <div className="event-message">
                  {getViolationMessage(log)}
                </div>
                
                {(log.voterId || log.violation?.voterId) && (
                  <div className="event-voter">
                    <strong>Voter ID:</strong> {log.voterId || log.violation?.voterId}
                  </div>
                )}
                
                {(log.sessionId || log.violation?.sessionId) && (
                  <div className="event-session">
                    <strong>Session ID:</strong> {log.sessionId || log.violation?.sessionId}
                  </div>
                )}
                
                {(log.violation?.faceCount || log.faceCount) && (
                  <div className="event-faces">
                    <strong>Faces Detected:</strong> {log.violation?.faceCount || log.faceCount}
                  </div>
                )}
                
                {log.violation?.immediate && (
                  <div className="event-immediate">
                    ⚡ <strong>Immediate Termination</strong>
                  </div>
                )}
                
                {log.violation?.zeroTolerance && (
                  <div className="event-zero-tolerance">
                    🚨 <strong>Zero Tolerance Policy Applied</strong>
                  </div>
                )}
                
                <div className="event-source">
                  <small>Source: {log.source || 'unknown'}</small>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Security Policy Information */}
      <div className="security-policy-info">
        <h3>📋 Security Monitoring Policies</h3>
        <div className="policy-list">
          <div className="policy-item">
            <strong>Multi-Face Detection:</strong> Zero tolerance policy - immediate session termination
          </div>
          <div className="policy-item">
            <strong>Monitoring Frequency:</strong> Every 2-3 seconds during active voting sessions
          </div>
          <div className="policy-item">
            <strong>Voter Verification:</strong> Continuous verification against registered biometric data
          </div>
          <div className="policy-item">
            <strong>Audit Trail:</strong> All security events are logged with timestamps and voter information
          </div>
          <div className="policy-item">
            <strong>Session Termination:</strong> Immediate termination and admin notification for critical violations
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSecurityMonitor;

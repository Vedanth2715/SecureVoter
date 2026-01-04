const logger = require('../utils/logger');

/**
 * Enhanced Session Management Service
 * Handles concurrent sessions, session cleanup, and security monitoring
 */

class SessionManagementService {
  constructor() {
    // In-memory session store (in production, use Redis)
    this.activeSessions = new Map();
    this.userSessions = new Map(); // userId -> Set of sessionIds
    this.sessionMetrics = {
      totalSessions: 0,
      activeSessions: 0,
      expiredSessions: 0,
      terminatedSessions: 0
    };
    
    // Configuration
    this.maxConcurrentSessions = 1; // Only allow 1 session per voter
    this.sessionTimeout = 1800000; // 30 minutes
    this.votingSessionTimeout = 300000; // 5 minutes for active voting
    this.cleanupInterval = 300000; // 5 minutes
    
    // Start periodic cleanup
    this.startPeriodicCleanup();
  }

  /**
   * Create a new session for a user
   */
  createSession(userId, userType, sessionData = {}) {
    const sessionId = this.generateSessionId();
    const now = Date.now();
    
    // Check for existing sessions
    if (this.userSessions.has(userId)) {
      const existingSessions = this.userSessions.get(userId);
      
      if (existingSessions.size >= this.maxConcurrentSessions) {
        // Terminate oldest session
        const oldestSessionId = Array.from(existingSessions)[0];
        this.terminateSession(oldestSessionId, 'CONCURRENT_SESSION_LIMIT');
      }
    }
    
    // Create session object
    const session = {
      sessionId,
      userId,
      userType,
      createdAt: now,
      lastActivity: now,
      expiresAt: now + (userType === 'voter' && sessionData.voting ? this.votingSessionTimeout : this.sessionTimeout),
      ipAddress: sessionData.ipAddress || 'unknown',
      userAgent: sessionData.userAgent || 'unknown',
      status: 'active',
      metadata: {
        loginTime: now,
        faceVerified: sessionData.faceVerified || false,
        otpVerified: sessionData.otpVerified || false,
        voting: sessionData.voting || false,
        ...sessionData
      },
      securityEvents: []
    };
    
    // Store session
    this.activeSessions.set(sessionId, session);
    
    // Update user session tracking
    if (!this.userSessions.has(userId)) {
      this.userSessions.set(userId, new Set());
    }
    this.userSessions.get(userId).add(sessionId);
    
    // Update metrics
    this.sessionMetrics.totalSessions++;
    this.sessionMetrics.activeSessions++;
    
    logger.info(`Session created for ${userType} ${userId}`, {
      sessionId: sessionId.substring(0, 8) + '...',
      expiresAt: new Date(session.expiresAt).toISOString(),
      concurrent: this.userSessions.get(userId).size
    });
    
    return session;
  }

  /**
   * Update session activity
   */
  updateActivity(sessionId, activityData = {}) {
    const session = this.activeSessions.get(sessionId);
    if (!session || session.status !== 'active') {
      return false;
    }
    
    const now = Date.now();
    session.lastActivity = now;
    
    // Extend expiration for active sessions
    const newExpiresAt = now + (session.metadata.voting ? this.votingSessionTimeout : this.sessionTimeout);
    session.expiresAt = newExpiresAt;
    
    // Update metadata if provided
    if (activityData) {
      Object.assign(session.metadata, activityData);
    }
    
    return true;
  }

  /**
   * Get session information
   */
  getSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return null;
    }
    
    // Check if session is expired
    if (this.isSessionExpired(session)) {
      this.expireSession(sessionId);
      return null;
    }
    
    return session;
  }

  /**
   * Validate session and check permissions
   */
  validateSession(sessionId, requiredPermissions = []) {
    const session = this.getSession(sessionId);
    if (!session) {
      return {
        valid: false,
        reason: 'SESSION_NOT_FOUND'
      };
    }
    
    if (session.status !== 'active') {
      return {
        valid: false,
        reason: 'SESSION_INACTIVE',
        status: session.status
      };
    }
    
    // Check required permissions (for future use)
    if (requiredPermissions.length > 0) {
      const hasPermissions = requiredPermissions.every(perm => 
        session.metadata.permissions?.includes(perm)
      );
      
      if (!hasPermissions) {
        return {
          valid: false,
          reason: 'INSUFFICIENT_PERMISSIONS',
          required: requiredPermissions
        };
      }
    }
    
    // Update activity
    this.updateActivity(sessionId);
    
    return {
      valid: true,
      session
    };
  }

  /**
   * Terminate a session
   */
  terminateSession(sessionId, reason = 'USER_LOGOUT') {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return false;
    }
    
    session.status = 'terminated';
    session.terminatedAt = Date.now();
    session.terminationReason = reason;
    
    // Remove from active sessions
    this.activeSessions.delete(sessionId);
    
    // Update user session tracking
    if (this.userSessions.has(session.userId)) {
      this.userSessions.get(session.userId).delete(sessionId);
      if (this.userSessions.get(session.userId).size === 0) {
        this.userSessions.delete(session.userId);
      }
    }
    
    // Update metrics
    this.sessionMetrics.activeSessions--;
    this.sessionMetrics.terminatedSessions++;
    
    logger.info(`Session terminated for ${session.userType} ${session.userId}`, {
      sessionId: sessionId.substring(0, 8) + '...',
      reason,
      duration: Date.now() - session.createdAt
    });
    
    return true;
  }

  /**
   * Expire a session
   */
  expireSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return false;
    }
    
    session.status = 'expired';
    session.expiredAt = Date.now();
    
    // Remove from active sessions
    this.activeSessions.delete(sessionId);
    
    // Update user session tracking
    if (this.userSessions.has(session.userId)) {
      this.userSessions.get(session.userId).delete(sessionId);
      if (this.userSessions.get(session.userId).size === 0) {
        this.userSessions.delete(session.userId);
      }
    }
    
    // Update metrics
    this.sessionMetrics.activeSessions--;
    this.sessionMetrics.expiredSessions++;
    
    return true;
  }

  /**
   * Record security event for a session
   */
  recordSecurityEvent(sessionId, eventType, eventData = {}) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return false;
    }
    
    const securityEvent = {
      type: eventType,
      timestamp: Date.now(),
      data: eventData
    };
    
    session.securityEvents.push(securityEvent);
    
    // Keep only last 50 events per session
    if (session.securityEvents.length > 50) {
      session.securityEvents = session.securityEvents.slice(-50);
    }
    
    logger.warn(`Security event recorded for session ${sessionId.substring(0, 8)}...`, {
      eventType,
      userId: session.userId,
      userType: session.userType,
      ...eventData
    });
    
    // Auto-terminate session for critical security events
    if (['MULTIPLE_FACES_DETECTED', 'IP_ADDRESS_CHANGED', 'SUSPICIOUS_ACTIVITY'].includes(eventType)) {
      this.terminateSession(sessionId, `SECURITY_VIOLATION_${eventType}`);
    }
    
    return true;
  }

  /**
   * Get all sessions for a user
   */
  getUserSessions(userId) {
    if (!this.userSessions.has(userId)) {
      return [];
    }
    
    const sessionIds = Array.from(this.userSessions.get(userId));
    return sessionIds.map(id => this.activeSessions.get(id)).filter(Boolean);
  }

  /**
   * Terminate all sessions for a user
   */
  terminateUserSessions(userId, reason = 'ADMIN_ACTION') {
    const sessions = this.getUserSessions(userId);
    let terminatedCount = 0;
    
    sessions.forEach(session => {
      if (this.terminateSession(session.sessionId, reason)) {
        terminatedCount++;
      }
    });
    
    logger.info(`Terminated ${terminatedCount} sessions for user ${userId}`, { reason });
    
    return terminatedCount;
  }

  /**
   * Check if session is expired
   */
  isSessionExpired(session) {
    return Date.now() > session.expiresAt;
  }

  /**
   * Generate secure session ID
   */
  generateSessionId() {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Periodic cleanup of expired sessions
   */
  startPeriodicCleanup() {
    setInterval(() => {
      this.cleanupExpiredSessions();
    }, this.cleanupInterval);
  }

  /**
   * Clean up expired sessions
   */
  cleanupExpiredSessions() {
    const now = Date.now();
    let cleanedCount = 0;
    
    for (const [sessionId, session] of this.activeSessions.entries()) {
      if (this.isSessionExpired(session)) {
        this.expireSession(sessionId);
        cleanedCount++;
      }
    }
    
    if (cleanedCount > 0) {
      logger.info(`Cleaned up ${cleanedCount} expired sessions`);
    }
  }

  /**
   * Get system statistics
   */
  getStatistics() {
    return {
      ...this.sessionMetrics,
      activeSessions: this.activeSessions.size,
      activeUsers: this.userSessions.size,
      sessionsPerUser: this.userSessions.size > 0 ? 
        Array.from(this.userSessions.values()).reduce((sum, sessions) => sum + sessions.size, 0) / this.userSessions.size : 0
    };
  }

  /**
   * Get detailed session information for admin
   */
  getDetailedSessions() {
    const sessions = [];
    
    for (const session of this.activeSessions.values()) {
      sessions.push({
        sessionId: session.sessionId.substring(0, 8) + '...',
        userId: session.userId.substring(0, 8) + '...',
        userType: session.userType,
        status: session.status,
        createdAt: new Date(session.createdAt).toISOString(),
        lastActivity: new Date(session.lastActivity).toISOString(),
        expiresAt: new Date(session.expiresAt).toISOString(),
        duration: Date.now() - session.createdAt,
        ipAddress: session.ipAddress,
        securityEvents: session.securityEvents.length,
        voting: session.metadata.voting || false
      });
    }
    
    return sessions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
}

// Create singleton instance
const sessionManagementService = new SessionManagementService();

module.exports = sessionManagementService;

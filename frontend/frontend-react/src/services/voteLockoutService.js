/**
 * Vote Lockout Service
 * Prevents multiple voting attempts and manages vote status
 */

class VoteLockoutService {
  constructor() {
    this.lockoutKey = 'vote_lockout_data';
    this.statusKey = 'voting_status';
    this.tempLockoutKey = 'temp_vote_lock';
    
    // Initialize lockout state
    this.lockoutData = this.loadLockoutData();
    this.callbacks = new Set();
  }

  /**
   * Load lockout data from storage
   */
  loadLockoutData() {
    try {
      const stored = localStorage.getItem(this.lockoutKey);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.error('Error loading lockout data:', error);
      return {};
    }
  }

  /**
   * Save lockout data to storage
   */
  saveLockoutData() {
    try {
      localStorage.setItem(this.lockoutKey, JSON.stringify(this.lockoutData));
      this.notifyStatusChange();
    } catch (error) {
      console.error('Error saving lockout data:', error);
    }
  }

  /**
   * Register callback for status changes
   */
  onStatusChange(callback) {
    this.callbacks.add(callback);
    
    // Return unsubscribe function
    return () => {
      this.callbacks.delete(callback);
    };
  }

  /**
   * Notify all callbacks of status change
   */
  notifyStatusChange() {
    const status = this.getVotingStatus();
    this.callbacks.forEach(callback => {
      try {
        callback(status);
      } catch (error) {
        console.error('Error in status change callback:', error);
      }
    });
  }

  /**
   * Check if user can vote in a specific election
   */
  canVote(electionId, userId = null) {
    const user = userId || this.getCurrentUserId();
    if (!user || !electionId) {
      return {
        allowed: false,
        reason: 'INVALID_PARAMETERS',
        message: 'Invalid user or election parameters'
      };
    }

    // Development mode: Skip most lockouts
    const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    
    const lockoutKey = `${user}_${electionId}`;
    const lockoutInfo = this.lockoutData[lockoutKey];

    // Check if already voted (always enforce this)
    if (lockoutInfo && lockoutInfo.hasVoted) {
      return {
        allowed: false,
        reason: 'ALREADY_VOTED',
        message: 'You have already cast your vote for this election',
        voteData: lockoutInfo
      };
    }

    // Check temporary lockout (for security violations) - Skip in development
    if (!isDevelopment) {
      const tempLock = this.getTempLockout(user);
      if (tempLock && tempLock.lockedUntil > Date.now()) {
        const remainingTime = Math.ceil((tempLock.lockedUntil - Date.now()) / 1000 / 60);
        return {
          allowed: false,
          reason: 'SECURITY_LOCKOUT',
          message: `Voting is temporarily locked due to security violations. Try again in ${remainingTime} minutes.`,
          lockoutUntil: tempLock.lockedUntil,
          violations: tempLock.violations
        };
      }
    } else {
      // Development mode: Clear any existing lockouts
      this.clearTempLockout(user);
      console.log('🔧 Development mode: Clearing temporary lockouts');
    }

    // Check session lockout (prevent multiple simultaneous sessions)
    const activeSessions = this.getActiveSessions(user);
    const currentElectionSession = activeSessions.find(s => s.electionId === electionId);
    
    if (currentElectionSession && currentElectionSession.status === 'ACTIVE') {
      return {
        allowed: false,
        reason: 'SESSION_ACTIVE',
        message: 'You have an active voting session for this election',
        sessionData: currentElectionSession
      };
    }

    return {
      allowed: true,
      reason: 'ELIGIBLE',
      message: 'Eligible to vote'
    };
  }

  /**
   * Record successful vote submission
   */
  recordVote(electionId, voteData, userId = null) {
    const user = userId || this.getCurrentUserId();
    if (!user || !electionId) {
      throw new Error('Invalid parameters for recording vote');
    }

    const lockoutKey = `${user}_${electionId}`;
    const voteRecord = {
      hasVoted: true,
      voteTimestamp: Date.now(),
      electionId: electionId,
      electionName: voteData.electionName || 'Unknown Election',
      candidateId: voteData.candidateId,
      candidateName: voteData.candidateName || 'Unknown Candidate',
      candidateParty: voteData.candidateParty || 'Unknown Party',
      transactionHash: voteData.transactionHash,
      sessionId: voteData.sessionId,
      securityData: {
        faceDetectionActive: voteData.securityData?.faceDetectionActive || false,
        biometricVerified: voteData.securityData?.biometricVerified || false,
        securityLevel: voteData.securityData?.securityLevel || 'UNKNOWN'
      },
      deviceInfo: {
        userAgent: navigator.userAgent,
        timestamp: Date.now(),
        ipHash: this.generateDeviceFingerprint()
      }
    };

    this.lockoutData[lockoutKey] = voteRecord;
    this.saveLockoutData();

    // Clear any temporary lockouts for this user
    this.clearTempLockout(user);

    // End any active sessions
    this.endVotingSession(electionId, user);

    console.log(`Vote recorded for user ${user} in election ${electionId}`);
    
    return voteRecord;
  }

  /**
   * Start voting session
   */
  startVotingSession(electionId, electionName, userId = null) {
    const user = userId || this.getCurrentUserId();
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const sessionData = {
      sessionId: sessionId,
      electionId: electionId,
      electionName: electionName,
      userId: user,
      status: 'ACTIVE',
      startTime: Date.now(),
      lastActivity: Date.now(),
      securityEvents: []
    };

    // Store session data
    const sessionKey = `voting_session_${user}_${electionId}`;
    localStorage.setItem(sessionKey, JSON.stringify(sessionData));

    this.notifyStatusChange();

    return sessionData;
  }

  /**
   * End voting session
   */
  endVotingSession(electionId, userId = null) {
    const user = userId || this.getCurrentUserId();
    const sessionKey = `voting_session_${user}_${electionId}`;
    
    try {
      const sessionData = localStorage.getItem(sessionKey);
      if (sessionData) {
        const session = JSON.parse(sessionData);
        session.status = 'ENDED';
        session.endTime = Date.now();
        
        localStorage.setItem(sessionKey, JSON.stringify(session));
        this.notifyStatusChange();
        
        console.log(`Voting session ended for user ${user} in election ${electionId}`);
      }
    } catch (error) {
      console.error('Error ending voting session:', error);
    }
  }

  /**
   * Apply security lockout for violations
   */
  applySecurityLockout(violations, duration = 30, userId = null) {
    const user = userId || this.getCurrentUserId();
    const lockoutDuration = duration * 60 * 1000; // Convert minutes to milliseconds
    
    const tempLockout = {
      userId: user,
      violations: violations,
      lockedAt: Date.now(),
      lockedUntil: Date.now() + lockoutDuration,
      reason: 'SECURITY_VIOLATIONS'
    };

    localStorage.setItem(`${this.tempLockoutKey}_${user}`, JSON.stringify(tempLockout));
    
    console.log(`Security lockout applied for user ${user} for ${duration} minutes`);
    this.notifyStatusChange();

    return tempLockout;
  }

  /**
   * Get temporary lockout status
   */
  getTempLockout(userId = null) {
    const user = userId || this.getCurrentUserId();
    try {
      const stored = localStorage.getItem(`${this.tempLockoutKey}_${user}`);
      if (stored) {
        const lockout = JSON.parse(stored);
        
        // Clean up expired lockouts
        if (lockout.lockedUntil <= Date.now()) {
          this.clearTempLockout(user);
          return null;
        }
        
        return lockout;
      }
    } catch (error) {
      console.error('Error getting temp lockout:', error);
    }
    return null;
  }

  /**
   * Clear temporary lockout
   */
  clearTempLockout(userId = null) {
    const user = userId || this.getCurrentUserId();
    localStorage.removeItem(`${this.tempLockoutKey}_${user}`);
    this.notifyStatusChange();
  }

  /**
   * Get active voting sessions
   */
  getActiveSessions(userId = null) {
    const user = userId || this.getCurrentUserId();
    const sessions = [];
    
    // Search for session keys
    for (let key in localStorage) {
      if (key.startsWith(`voting_session_${user}_`)) {
        try {
          const sessionData = JSON.parse(localStorage.getItem(key));
          if (sessionData && sessionData.status === 'ACTIVE') {
            // Check if session is still valid (not expired)
            const sessionAge = Date.now() - sessionData.startTime;
            const maxSessionTime = 10 * 60 * 1000; // 10 minutes
            
            if (sessionAge < maxSessionTime) {
              sessions.push(sessionData);
            } else {
              // Auto-expire old sessions
              sessionData.status = 'EXPIRED';
              localStorage.setItem(key, JSON.stringify(sessionData));
            }
          }
        } catch (error) {
          console.error('Error reading session data:', error);
        }
      }
    }
    
    return sessions;
  }

  /**
   * Get overall voting status for current user
   */
  getVotingStatus(userId = null) {
    const user = userId || this.getCurrentUserId();
    
    // Get vote history
    const voteHistory = this.getVoteHistory(user);
    
    // Get temporary lockouts
    const tempLockout = this.getTempLockout(user);
    
    // Get active sessions
    const activeSessions = this.getActiveSessions(user);
    
    return {
      userId: user,
      voteHistory: voteHistory,
      totalVotesCast: voteHistory.length,
      tempLockout: tempLockout,
      activeSessions: activeSessions,
      canVoteInNewElections: !tempLockout && activeSessions.length === 0,
      lastActivity: this.getLastActivity(user)
    };
  }

  /**
   * Get vote history for user
   */
  getVoteHistory(userId = null) {
    const user = userId || this.getCurrentUserId();
    const history = [];
    
    Object.keys(this.lockoutData).forEach(key => {
      if (key.startsWith(`${user}_`)) {
        const voteData = this.lockoutData[key];
        if (voteData && voteData.hasVoted) {
          history.push({
            electionId: voteData.electionId,
            electionName: voteData.electionName,
            candidateName: voteData.candidateName,
            candidateParty: voteData.candidateParty,
            voteTimestamp: voteData.voteTimestamp,
            transactionHash: voteData.transactionHash
          });
        }
      }
    });
    
    return history.sort((a, b) => b.voteTimestamp - a.voteTimestamp);
  }

  /**
   * Get last activity timestamp
   */
  getLastActivity(userId = null) {
    const user = userId || this.getCurrentUserId();
    let lastActivity = 0;
    
    // Check vote history
    const history = this.getVoteHistory(user);
    if (history.length > 0) {
      lastActivity = Math.max(lastActivity, history[0].voteTimestamp);
    }
    
    // Check active sessions
    const sessions = this.getActiveSessions(user);
    sessions.forEach(session => {
      lastActivity = Math.max(lastActivity, session.lastActivity || session.startTime);
    });
    
    return lastActivity;
  }

  /**
   * Get current user ID
   */
  getCurrentUserId() {
    try {
      // Try multiple sources in order of preference
      const voterId = localStorage.getItem('voterId');
      if (voterId) {
        return voterId;
      }
      
      const userId = localStorage.getItem('userId');
      if (userId) {
        return userId;
      }
      
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      if (user.id) {
        return user.id;
      }
      
      // Try to extract from token as last resort
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          return payload.id || payload.userId || payload.voterId;
        } catch (e) {
          // Token decode failed, continue
        }
      }
      
      console.warn('No user ID found in any storage location');
      return null;
    } catch (error) {
      console.error('Error getting current user ID:', error);
      return null;
    }
  }

  /**
   * Generate device fingerprint for security
   */
  generateDeviceFingerprint() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device fingerprint', 2, 2);
    
    const fingerprint = [
      navigator.userAgent,
      navigator.language,
      screen.width + 'x' + screen.height,
      new Date().getTimezoneOffset(),
      !!window.localStorage,
      canvas.toDataURL()
    ].join('|');
    
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < fingerprint.length; i++) {
      const char = fingerprint.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return hash.toString(36);
  }

  /**
   * Clear all lockout data (admin function)
   */
  clearAllLockouts() {
    localStorage.removeItem(this.lockoutKey);
    
    // Clear temp lockouts
    for (let key in localStorage) {
      if (key.startsWith(this.tempLockoutKey)) {
        localStorage.removeItem(key);
      }
    }
    
    this.lockoutData = {};
    this.notifyStatusChange();
    
    console.log('All lockout data cleared');
  }

  /**
   * Get lockout statistics
   */
  getLockoutStats() {
    const stats = {
      totalVotes: 0,
      totalUsers: new Set(),
      electionsVotedIn: new Set(),
      tempLockouts: 0,
      activeSessions: 0
    };

    // Count votes and users
    Object.keys(this.lockoutData).forEach(key => {
      const voteData = this.lockoutData[key];
      if (voteData && voteData.hasVoted) {
        stats.totalVotes++;
        stats.totalUsers.add(key.split('_')[0]);
        stats.electionsVotedIn.add(voteData.electionId);
      }
    });

    // Count temp lockouts
    for (let key in localStorage) {
      if (key.startsWith(this.tempLockoutKey)) {
        try {
          const lockout = JSON.parse(localStorage.getItem(key));
          if (lockout && lockout.lockedUntil > Date.now()) {
            stats.tempLockouts++;
          }
        } catch (error) {
          // Ignore invalid data
        }
      }
    }

    // Count active sessions
    for (let key in localStorage) {
      if (key.startsWith('voting_session_')) {
        try {
          const session = JSON.parse(localStorage.getItem(key));
          if (session && session.status === 'ACTIVE') {
            stats.activeSessions++;
          }
        } catch (error) {
          // Ignore invalid data
        }
      }
    }

    return {
      ...stats,
      totalUsers: stats.totalUsers.size,
      electionsVotedIn: stats.electionsVotedIn.size
    };
  }
}

// Create singleton instance
const voteLockoutService = new VoteLockoutService();

export default voteLockoutService;

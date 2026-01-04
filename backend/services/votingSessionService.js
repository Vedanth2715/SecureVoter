/**
 * Voting Session Service
 * Manages voting sessions with a 5-minute time limit
 */

// In-memory session storage (in production, use Redis or a database)
const sessionStore = new Map();

// Store session timeouts to properly clear them
const sessionTimeouts = {};

/**
 * Create a new voting session
 * @param {string} userId - User ID
 * @param {string} electionId - Election ID (optional)
 * @param {string} customSessionId - Custom session ID (for development mode)
 * @returns {Object} - Session data
 */
const createSession = (userId, electionId = null, customSessionId = null) => {
  // Set session expiration time to exactly 5 minutes from now
  const expiresAt = Date.now() + 300000; // 5 minutes (300 seconds)
  
  // Use custom session ID if provided (for development), otherwise generate new one
  const sessionId = customSessionId || generateSessionId();
  
  // In development mode, log session creation
  if (customSessionId) {
    console.log('🔧 Development mode: Creating session with custom ID:', customSessionId);
  }
  
  const sessionData = {
    userId,
    sessionId,
    electionId,
    startedAt: Date.now(),
    expiresAt,
    active: true,
    voted: false,
    authenticationVerified: true,
    biometricVerified: true,
    otpVerified: true
  };
  
  // Clear any existing timeout for this session
  if (sessionTimeouts[sessionId]) {
    clearTimeout(sessionTimeouts[sessionId]);
    delete sessionTimeouts[sessionId];
  }
  
  // Store session
  sessionStore.set(sessionId, sessionData);
  
  // Set timeout to automatically expire session after exactly 5 minutes
  sessionTimeouts[sessionId] = setTimeout(() => {
    try {
      if (sessionStore.has(sessionId)) {
        const session = sessionStore.get(sessionId);
        if (session.active && !session.voted) {
          // Only expire if still active and not voted
          console.log(`⏰ Session ${sessionId} expired automatically after 5 minutes`);
          session.active = false;
          session.expiredAt = Date.now();
          session.expiredReason = 'timeout';
          sessionStore.set(sessionId, session);
        }
      }
    } catch (error) {
      console.error(`Error expiring session ${sessionId}:`, error);
    } finally {
      // Always clean up the timeout reference
      if (sessionTimeouts[sessionId]) {
        delete sessionTimeouts[sessionId];
      }
    }
  }, 300000); // Exactly 5 minutes (300,000 ms)
  
  return {
    sessionId,
    expiresAt,
    expiresIn: 300 // seconds
  };
};

/**
 * Generate a cryptographically secure session ID
 * @returns {string} - Session ID
 */
const generateSessionId = () => {
  // Use Node.js crypto module for cryptographically secure random generation
  const crypto = require('crypto');
  
  // Generate a 32-byte (256-bit) random value and encode as hex
  // This provides extremely high entropy for session security
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Get session data
 * @param {string} sessionId - Session ID
 * @returns {Object|null} - Session data or null if not found
 */
const getSession = (sessionId) => {
  if (!sessionStore.has(sessionId)) {
    return null;
  }
  
  return sessionStore.get(sessionId);
};

/**
 * Check if session is valid and active
 * @param {string} sessionId - Session ID
 * @returns {Object} - Validation result
 */
const validateSession = (sessionId) => {
  if (!sessionStore.has(sessionId)) {
    return {
      valid: false,
      message: 'Session not found'
    };
  }
  
  const session = sessionStore.get(sessionId);
  const currentTime = Date.now();
  
  // Check if session has expired
  if (currentTime > session.expiresAt) {
    // Mark session as expired if not already done
    if (session.active) {
      session.active = false;
      session.expiredAt = currentTime;
      session.expiredReason = 'validation-check';
      sessionStore.set(sessionId, session);
      
      // Clear the timeout if it exists
      if (sessionTimeouts[sessionId]) {
        clearTimeout(sessionTimeouts[sessionId]);
        delete sessionTimeouts[sessionId];
      }
      
      console.log(`⚠️ Session ${sessionId} expired during validation check`);
    }
    
    const expiredMinutes = Math.floor((currentTime - session.expiresAt) / 60000);
    return {
      valid: false,
      message: `Session expired ${expiredMinutes > 0 ? expiredMinutes + ' minutes ago' : 'recently'}`,
      remainingTime: 0,
      expiredAt: session.expiresAt
    };
  }
  
  // Check if session is active
  if (!session.active) {
    return {
      valid: false,
      message: 'Session is not active',
      reason: session.expiredReason || 'unknown'
    };
  }
  
  // Check if user has already voted
  if (session.voted) {
    return {
      valid: false,
      message: 'User has already voted in this session',
      votedAt: session.votedAt
    };
  }
  
  // Calculate remaining time
  const remainingMs = session.expiresAt - currentTime;
  const remainingSeconds = Math.floor(remainingMs / 1000);
  const remainingMinutes = Math.floor(remainingSeconds / 60);
  
  return {
    valid: true,
    message: 'Session is valid',
    session,
    remainingTime: remainingSeconds,
    remainingTimeFormatted: `${remainingMinutes}m ${remainingSeconds % 60}s`
  };
};

/**
 * Mark session as voted
 * @param {string} sessionId - Session ID
 * @returns {boolean} - Success status
 */
const markAsVoted = (sessionId) => {
  if (!sessionStore.has(sessionId)) {
    return false;
  }
  
  const session = sessionStore.get(sessionId);
  
  session.voted = true;
  session.active = false; // Deactivate session after voting
  session.votedAt = Date.now();
  
  sessionStore.set(sessionId, session);
  
  // Clear the timeout since the session is now inactive
  if (sessionTimeouts[sessionId]) {
    clearTimeout(sessionTimeouts[sessionId]);
    delete sessionTimeouts[sessionId];
  }
  
  return true;
};

/**
 * End session (manually before expiration)
 * @param {string} sessionId - Session ID
 * @returns {boolean} - Success status
 */
const endSession = (sessionId) => {
  if (!sessionStore.has(sessionId)) {
    return false;
  }
  
  const session = sessionStore.get(sessionId);
  
  session.active = false;
  session.endedAt = Date.now();
  
  sessionStore.set(sessionId, session);
  
  // Clear the timeout since the session is now manually ended
  if (sessionTimeouts[sessionId]) {
    clearTimeout(sessionTimeouts[sessionId]);
    delete sessionTimeouts[sessionId];
  }
  
  return true;
};

/**
 * Get remaining time for session in seconds
 * @param {string} sessionId - Session ID
 * @returns {number} - Remaining time in seconds, 0 if expired or not found
 */
const getRemainingTime = (sessionId) => {
  if (!sessionStore.has(sessionId)) {
    return 0;
  }
  
  const session = sessionStore.get(sessionId);
  
  if (!session.active) {
    return 0;
  }
  
  const remainingMs = session.expiresAt - Date.now();
  
  return Math.max(0, Math.floor(remainingMs / 1000));
};

/**
 * Get active sessions for a specific user
 * @param {string} userId - User ID
 * @returns {Array} - Array of active sessions for the user
 */
const getActiveSessionsForUser = (userId) => {
  const activeSessions = [];
  
  for (const [sessionId, session] of sessionStore.entries()) {
    if (session.userId === userId && session.active && !session.voted) {
      activeSessions.push(session);
    }
  }
  
  return activeSessions;
};

/**
 * Clean up expired sessions
 * This runs periodically to ensure sessions that should be expired are properly marked
 */
const cleanupExpiredSessions = () => {
  const currentTime = Date.now();
  let cleanedCount = 0;
  
  for (const [sessionId, session] of sessionStore.entries()) {
    // Check if session has expired but is still marked as active
    if (session.active && !session.voted && currentTime > session.expiresAt) {
      session.active = false;
      session.expiredAt = currentTime;
      session.expiredReason = 'cleanup';
      sessionStore.set(sessionId, session);
      
      // Clear any associated timeout
      if (sessionTimeouts[sessionId]) {
        clearTimeout(sessionTimeouts[sessionId]);
        delete sessionTimeouts[sessionId];
      }
      
      cleanedCount++;
    }
  }
  
  if (cleanedCount > 0) {
    console.log(`🧹 Cleaned up ${cleanedCount} expired voting sessions`);
  }
};

/**
 * Get session statistics
 * @returns {Object} - Session statistics
 */
const getSessionStats = () => {
  let totalSessions = 0;
  let activeSessions = 0;
  let completedSessions = 0;
  let expiredSessions = 0;
  
  for (const [sessionId, session] of sessionStore.entries()) {
    totalSessions++;
    
    if (session.active && !session.voted && Date.now() <= session.expiresAt) {
      activeSessions++;
    } else if (session.voted) {
      completedSessions++;
    } else if (!session.active || Date.now() > session.expiresAt) {
      expiredSessions++;
    }
  }
  
  return {
    totalSessions,
    activeSessions,
    completedSessions,
    expiredSessions
  };
};

// Set up periodic cleanup of expired sessions every minute
setInterval(cleanupExpiredSessions, 60000); // Every 1 minute

// Log startup message
console.log('⏱️ Voting session service initialized with 5-minute session timeout');
console.log('🧹 Automatic session cleanup runs every 1 minute');

module.exports = {
  createSession,
  getSession,
  validateSession,
  markAsVoted,
  endSession,
  getRemainingTime,
  getActiveSessionsForUser,
  getSessionStats,
  cleanupExpiredSessions
};

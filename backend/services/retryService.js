const logger = require('../utils/logger');

/**
 * Progressive Retry Service
 * Implements exponential backoff for failed authentication attempts
 * with cooling-off periods and security considerations
 */

class RetryService {
  constructor() {
    // In-memory store for retry attempts (in production, use Redis)
    this.retryAttempts = new Map();
    this.coolingOffUsers = new Set();
    
    // Configuration
    this.maxRetries = {
      voter_validation: 5,
      face_auth: 3,
      otp_verification: 3
    };
    
    this.baseDelay = {
      voter_validation: 5000,   // 5 seconds base delay
      face_auth: 10000,         // 10 seconds base delay
      otp_verification: 30000   // 30 seconds base delay
    };
    
    this.maxDelay = {
      voter_validation: 300000,  // 5 minutes max
      face_auth: 600000,         // 10 minutes max
      otp_verification: 1800000  // 30 minutes max
    };
    
    this.coolingOffPeriod = {
      voter_validation: 300000,  // 5 minutes
      face_auth: 900000,         // 15 minutes
      otp_verification: 1800000  // 30 minutes
    };
    
    // Cleanup expired entries every 5 minutes
    setInterval(() => this.cleanupExpiredEntries(), 300000);
  }

  /**
   * Get retry key for tracking attempts
   */
  getRetryKey(userId, step, ipAddress) {
    return `${userId}_${step}_${ipAddress}`;
  }

  /**
   * Record a failed attempt
   */
  recordFailedAttempt(userId, step, ipAddress, errorDetails = {}) {
    const key = this.getRetryKey(userId, step, ipAddress);
    const now = Date.now();
    
    if (!this.retryAttempts.has(key)) {
      this.retryAttempts.set(key, {
        attempts: 0,
        firstAttempt: now,
        lastAttempt: now,
        errors: []
      });
    }
    
    const retryData = this.retryAttempts.get(key);
    retryData.attempts++;
    retryData.lastAttempt = now;
    retryData.errors.push({
      timestamp: now,
      error: errorDetails
    });
    
    // Calculate delay for next attempt
    const delay = this.calculateDelay(step, retryData.attempts);
    retryData.nextAllowedAttempt = now + delay;
    
    logger.warn(`Failed attempt recorded for ${userId} on step ${step}`, {
      attempts: retryData.attempts,
      nextAllowedIn: delay,
      maxRetries: this.maxRetries[step]
    });
    
    // Check if user should be put in cooling-off period
    if (retryData.attempts >= this.maxRetries[step]) {
      this.putUserInCoolingOff(userId, step, ipAddress);
    }
    
    return {
      attempts: retryData.attempts,
      maxRetries: this.maxRetries[step],
      delayUntilNext: delay,
      nextAllowedAttempt: retryData.nextAllowedAttempt,
      coolingOff: retryData.attempts >= this.maxRetries[step]
    };
  }

  /**
   * Check if user can make another attempt
   */
  canAttempt(userId, step, ipAddress) {
    const key = this.getRetryKey(userId, step, ipAddress);
    const coolingOffKey = `${userId}_${step}`;
    const now = Date.now();
    
    // Check if user is in cooling-off period
    if (this.coolingOffUsers.has(coolingOffKey)) {
      return {
        allowed: false,
        reason: 'COOLING_OFF',
        message: `Account temporarily locked. Please try again later.`,
        waitTime: this.coolingOffPeriod[step]
      };
    }
    
    if (!this.retryAttempts.has(key)) {
      return { allowed: true, reason: 'NO_PREVIOUS_ATTEMPTS' };
    }
    
    const retryData = this.retryAttempts.get(key);
    
    // Check if max retries exceeded
    if (retryData.attempts >= this.maxRetries[step]) {
      return {
        allowed: false,
        reason: 'MAX_RETRIES_EXCEEDED',
        message: `Maximum retry attempts exceeded. Please try again later.`,
        waitTime: this.coolingOffPeriod[step]
      };
    }
    
    // Check if enough time has passed since last attempt
    if (retryData.nextAllowedAttempt && now < retryData.nextAllowedAttempt) {
      const waitTime = retryData.nextAllowedAttempt - now;
      return {
        allowed: false,
        reason: 'DELAY_REQUIRED',
        message: `Please wait ${Math.ceil(waitTime / 1000)} seconds before trying again.`,
        waitTime: waitTime
      };
    }
    
    return { 
      allowed: true, 
      reason: 'ALLOWED',
      remainingAttempts: this.maxRetries[step] - retryData.attempts
    };
  }

  /**
   * Record a successful attempt (clears retry data)
   */
  recordSuccessfulAttempt(userId, step, ipAddress) {
    const key = this.getRetryKey(userId, step, ipAddress);
    const coolingOffKey = `${userId}_${step}`;
    
    // Clear retry attempts
    this.retryAttempts.delete(key);
    
    // Remove from cooling-off if present
    this.coolingOffUsers.delete(coolingOffKey);
    
    logger.info(`Successful attempt recorded for ${userId} on step ${step} - retry data cleared`);
  }

  /**
   * Calculate exponential backoff delay
   */
  calculateDelay(step, attempts) {
    const baseDelay = this.baseDelay[step];
    const maxDelay = this.maxDelay[step];
    
    // Exponential backoff: base * 2^(attempts-1)
    const delay = baseDelay * Math.pow(2, attempts - 1);
    
    // Add jitter (±20%)
    const jitter = delay * 0.2 * (Math.random() * 2 - 1);
    const finalDelay = Math.min(delay + jitter, maxDelay);
    
    return Math.max(finalDelay, baseDelay);
  }

  /**
   * Put user in cooling-off period
   */
  putUserInCoolingOff(userId, step, ipAddress) {
    const coolingOffKey = `${userId}_${step}`;
    const coolingOffDuration = this.coolingOffPeriod[step];
    
    this.coolingOffUsers.add(coolingOffKey);
    
    // Set timeout to remove from cooling-off
    setTimeout(() => {
      this.coolingOffUsers.delete(coolingOffKey);
      // Also clear retry attempts after cooling-off
      const key = this.getRetryKey(userId, step, ipAddress);
      this.retryAttempts.delete(key);
      
      logger.info(`User ${userId} removed from cooling-off period for step ${step}`);
    }, coolingOffDuration);
    
    logger.warn(`User ${userId} put in cooling-off period for step ${step}`, {
      duration: coolingOffDuration,
      ipAddress
    });
  }

  /**
   * Get retry statistics for a user
   */
  getRetryStats(userId, step, ipAddress) {
    const key = this.getRetryKey(userId, step, ipAddress);
    const coolingOffKey = `${userId}_${step}`;
    
    const retryData = this.retryAttempts.get(key);
    const isCoolingOff = this.coolingOffUsers.has(coolingOffKey);
    
    if (!retryData && !isCoolingOff) {
      return null;
    }
    
    return {
      attempts: retryData?.attempts || 0,
      maxRetries: this.maxRetries[step],
      firstAttempt: retryData?.firstAttempt,
      lastAttempt: retryData?.lastAttempt,
      nextAllowedAttempt: retryData?.nextAllowedAttempt,
      coolingOff: isCoolingOff,
      errors: retryData?.errors || []
    };
  }

  /**
   * Reset retry attempts for a user (admin function)
   */
  resetRetryAttempts(userId, step, ipAddress) {
    const key = this.getRetryKey(userId, step, ipAddress);
    const coolingOffKey = `${userId}_${step}`;
    
    this.retryAttempts.delete(key);
    this.coolingOffUsers.delete(coolingOffKey);
    
    logger.info(`Retry attempts reset for user ${userId} on step ${step}`, { ipAddress });
  }

  /**
   * Clean up expired entries
   */
  cleanupExpiredEntries() {
    const now = Date.now();
    const expiredKeys = [];
    
    // Clean up retry attempts older than 24 hours
    for (const [key, data] of this.retryAttempts.entries()) {
      if (now - data.lastAttempt > 24 * 60 * 60 * 1000) {
        expiredKeys.push(key);
      }
    }
    
    expiredKeys.forEach(key => this.retryAttempts.delete(key));
    
    if (expiredKeys.length > 0) {
      logger.info(`Cleaned up ${expiredKeys.length} expired retry entries`);
    }
  }

  /**
   * Get overall system retry statistics
   */
  getSystemStats() {
    const stats = {
      totalActiveRetryUsers: this.retryAttempts.size,
      totalCoolingOffUsers: this.coolingOffUsers.size,
      stepBreakdown: {}
    };
    
    // Analyze by step
    for (const [key, data] of this.retryAttempts.entries()) {
      const step = key.split('_')[1];
      if (!stats.stepBreakdown[step]) {
        stats.stepBreakdown[step] = {
          activeUsers: 0,
          totalAttempts: 0,
          avgAttempts: 0
        };
      }
      
      stats.stepBreakdown[step].activeUsers++;
      stats.stepBreakdown[step].totalAttempts += data.attempts;
    }
    
    // Calculate averages
    Object.keys(stats.stepBreakdown).forEach(step => {
      const stepData = stats.stepBreakdown[step];
      stepData.avgAttempts = stepData.totalAttempts / stepData.activeUsers;
    });
    
    return stats;
  }
}

// Create singleton instance
const retryService = new RetryService();

module.exports = retryService;

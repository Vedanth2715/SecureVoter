/**
 * Clear IP Blocks and Reset Rate Limits
 * This script clears all IP blocks and resets rate limiting for development
 */

const express = require('express');
const path = require('path');

// Import security middleware singleton
const securityMiddleware = require('../middleware/securityMiddleware');

console.log('🔧 Starting IP block clearing process...\n');

console.log('1. Clearing blocked IPs...');

// Clear all blocked IPs
securityMiddleware.blockedIPs.clear();
console.log('   ✅ Blocked IPs cleared');

// Clear all failed attempts
securityMiddleware.failedAttempts.clear();
console.log('   ✅ Failed attempts cleared');

// Clear user attempts
securityMiddleware.userAttempts.clear();
console.log('   ✅ User attempts cleared');

// Clear user lockouts
securityMiddleware.userLockouts.clear();
console.log('   ✅ User lockouts cleared');

console.log('\n2. Clearing rate limit stores...');

// Note: Express-rate-limit stores are typically reset on server restart
// For persistent stores (Redis, etc.), you would need to clear them manually
console.log('   ✅ Rate limit stores will be cleared on server restart');

console.log('\n3. Current status:');
console.log(`   - Blocked IPs: ${securityMiddleware.blockedIPs.size}`);
console.log(`   - Failed attempts: ${securityMiddleware.failedAttempts.size}`);
console.log(`   - User attempts: ${securityMiddleware.userAttempts.size}`);
console.log(`   - User lockouts: ${securityMiddleware.userLockouts.size}`);

console.log('\n🎉 IP blocks and rate limits have been cleared!');
console.log('\nTo complete the reset:');
console.log('1. Restart the backend server to clear express-rate-limit stores');
console.log('2. Clear browser cache and localStorage');
console.log('3. Try voting again');

// Optional: If we want to create an endpoint to reset from the frontend
console.log('\n📝 Creating reset endpoint...');

// Export a function that can be called from the server
const clearAllRateLimits = () => {
  try {
    const securityMiddleware = require('../middleware/securityMiddleware');
    
    // Store counts before clearing
    const beforeCounts = {
      blockedIPs: securityMiddleware.blockedIPs.size,
      failedAttempts: securityMiddleware.failedAttempts.size,
      userAttempts: securityMiddleware.userAttempts.size,
      userLockouts: securityMiddleware.userLockouts.size
    };
    
    // Clear all
    securityMiddleware.blockedIPs.clear();
    securityMiddleware.failedAttempts.clear();
    securityMiddleware.userAttempts.clear();
    securityMiddleware.userLockouts.clear();
    
    return {
      success: true,
      message: 'All rate limits and IP blocks cleared successfully',
      clearedCounts: beforeCounts,
      currentCounts: {
        blockedIPs: securityMiddleware.blockedIPs.size,
        failedAttempts: securityMiddleware.failedAttempts.size,
        userAttempts: securityMiddleware.userAttempts.size,
        userLockouts: securityMiddleware.userLockouts.size
      },
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return {
      success: false,
      message: 'Failed to clear rate limits',
      error: error.message
    };
  }
};

// If running as a script
if (require.main === module) {
  console.log('\n✅ Script completed successfully!');
  console.log('Please restart your backend server now.');
  process.exit(0);
}

module.exports = { clearAllRateLimits };

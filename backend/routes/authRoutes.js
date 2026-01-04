const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const securityMiddleware = require('../middleware/securityMiddleware');

// Admin login - rate limiting disabled for testing
router.post('/admin-login', 
  // securityMiddleware.userRateLimit({ 
  //   maxAttempts: process.env.NODE_ENV === 'production' ? 5 : 20, // More attempts in development
  //   windowMinutes: process.env.NODE_ENV === 'production' ? 15 : 5, // Shorter window in development
  //   getUserId: (req) => req.body.username 
  // }),
  authController.adminLogin
);

// Voter ID verification - rate limiting disabled for testing
router.post('/verify-voter', 
  // securityMiddleware.userRateLimit({ 
  //   maxAttempts: 10, 
  //   windowMinutes: 15,
  //   getUserId: (req) => req.body.voter_id 
  // }),
  authController.verifyVoter
);

// Send OTP - rate limiting disabled for testing
router.post('/send-otp', 
  // securityMiddleware.userRateLimit({ 
  //   maxAttempts: 3, 
  //   windowMinutes: 15,
  //   getUserId: (req) => req.body.userId 
  // }),
  authController.sendOTP
);

// Enhanced voter authentication - rate limiting disabled for testing
router.post('/authenticate-voter', 
  // securityMiddleware.userRateLimit({ 
  //   maxAttempts: 5, 
  //   windowMinutes: 15,
  //   getUserId: (req) => req.body.voterId 
  // }),
  authController.authenticateVoterWithBiometric
);

// Verify OTP - rate limiting disabled for testing
router.post('/verify-otp', 
  // securityMiddleware.userRateLimit({ 
  //   maxAttempts: 3, 
  //   windowMinutes: 10,
  //   getUserId: (req) => req.body.userId 
  // }),
  authController.verifyOTP
);

// Get remaining time for OTP verification
router.get('/otp-remaining-time/:userId', authController.getOTPRemainingTime);

// Logout
router.post('/logout', authController.logout);

// Refresh token
router.post('/refresh-token', authController.refreshToken);

// Development-only rate limit management endpoints
if (process.env.NODE_ENV !== 'production') {
  // Get rate limit status for a user
  router.get('/rate-limit-status/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const status = securityMiddleware.getRateLimitStatus(userId);
      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  });

  // Reset rate limits for a specific user
  router.post('/reset-rate-limits/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const result = securityMiddleware.resetRateLimits(userId);
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  });

  // Reset all rate limits (development only)
  router.post('/reset-all-rate-limits', (req, res) => {
    try {
      const result = securityMiddleware.resetRateLimits();
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  });

  // Get security statistics
  router.get('/security-stats', (req, res) => {
    try {
      const stats = securityMiddleware.getSecurityStats();
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  });
}

module.exports = router;

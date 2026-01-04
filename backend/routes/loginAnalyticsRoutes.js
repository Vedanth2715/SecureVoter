const express = require('express');
const router = express.Router();
const {
  startLoginAttempt,
  updateLoginStep,
  recordSecurityViolation,
  getLoginAnalytics,
  getLoginAttemptDetails
} = require('../controllers/loginAnalyticsController');
const { authenticateToken } = require('../middleware/authMiddleware');

/**
 * @route POST /api/analytics/login/start
 * @desc Start tracking a new login attempt
 * @access Public (called at start of login process)
 */
router.post('/start', startLoginAttempt);

/**
 * @route POST /api/analytics/login/update
 * @desc Update the status of a login step
 * @access Public (called during login process)
 */
router.post('/update', updateLoginStep);

/**
 * @route POST /api/analytics/login/security-violation
 * @desc Record a security violation during login
 * @access Public (called when security issues are detected)
 */
router.post('/security-violation', recordSecurityViolation);

/**
 * @route GET /api/analytics/login/dashboard
 * @desc Get login analytics dashboard data
 * @access Protected (Admin only)
 */
router.get('/dashboard', authenticateToken, getLoginAnalytics);

/**
 * @route GET /api/analytics/login/details/:sessionId
 * @desc Get detailed information about a specific login attempt
 * @access Protected (Admin only)
 */
router.get('/details/:sessionId', authenticateToken, getLoginAttemptDetails);

module.exports = router;

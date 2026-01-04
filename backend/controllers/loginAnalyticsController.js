const mongoose = require('mongoose');
const logger = require('../utils/logger');

// Schema for tracking login attempts and analytics
const LoginAttemptSchema = new mongoose.Schema({
  voterId: { type: String, required: true },
  sessionId: { type: String, required: true },
  steps: [{
    step: { type: String, enum: ['voter_validation', 'face_auth', 'otp_verification'], required: true },
    status: { type: String, enum: ['started', 'success', 'failed'], required: true },
    timestamp: { type: Date, default: Date.now },
    errorType: String,
    errorMessage: String,
    metadata: mongoose.Schema.Types.Mixed
  }],
  finalStatus: { type: String, enum: ['success', 'failed', 'abandoned'], required: true },
  totalDuration: { type: Number }, // in seconds
  ipAddress: String,
  userAgent: String,
  securityViolations: [{
    type: String,
    timestamp: { type: Date, default: Date.now },
    description: String
  }],
  createdAt: { type: Date, default: Date.now },
  completedAt: Date
});

const LoginAttempt = mongoose.model('LoginAttempt', LoginAttemptSchema);

/**
 * Start tracking a new login attempt
 */
const startLoginAttempt = async (req, res) => {
  try {
    const { voterId, sessionId } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const loginAttempt = new LoginAttempt({
      voterId,
      sessionId,
      steps: [{
        step: 'voter_validation',
        status: 'started',
        timestamp: new Date()
      }],
      finalStatus: 'failed', // Default to failed, will update on success
      ipAddress,
      userAgent
    });

    await loginAttempt.save();

    logger.info(`Login attempt started for voter ${voterId} with session ${sessionId}`);

    res.status(200).json({
      success: true,
      attemptId: loginAttempt._id,
      message: 'Login attempt tracking started'
    });
  } catch (error) {
    logger.error(`Error starting login attempt tracking: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Failed to start login attempt tracking'
    });
  }
};

/**
 * Update login step status
 */
const updateLoginStep = async (req, res) => {
  try {
    const { sessionId, step, status, errorType, errorMessage, metadata } = req.body;

    const loginAttempt = await LoginAttempt.findOne({ sessionId });
    if (!loginAttempt) {
      return res.status(404).json({
        success: false,
        message: 'Login attempt not found'
      });
    }

    // Add the step update
    loginAttempt.steps.push({
      step,
      status,
      errorType,
      errorMessage,
      metadata,
      timestamp: new Date()
    });

    // Update final status if this is a completion
    if (status === 'success' && step === 'otp_verification') {
      loginAttempt.finalStatus = 'success';
      loginAttempt.completedAt = new Date();
      loginAttempt.totalDuration = Math.round((loginAttempt.completedAt - loginAttempt.createdAt) / 1000);
    } else if (status === 'failed') {
      loginAttempt.finalStatus = 'failed';
      loginAttempt.completedAt = new Date();
      loginAttempt.totalDuration = Math.round((loginAttempt.completedAt - loginAttempt.createdAt) / 1000);
    }

    await loginAttempt.save();

    logger.info(`Login step updated for session ${sessionId}: ${step} - ${status}`);

    res.status(200).json({
      success: true,
      message: 'Login step updated successfully'
    });
  } catch (error) {
    logger.error(`Error updating login step: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Failed to update login step'
    });
  }
};

/**
 * Record a security violation
 */
const recordSecurityViolation = async (req, res) => {
  try {
    const { sessionId, violationType, description } = req.body;

    const loginAttempt = await LoginAttempt.findOne({ sessionId });
    if (!loginAttempt) {
      return res.status(404).json({
        success: false,
        message: 'Login attempt not found'
      });
    }

    loginAttempt.securityViolations.push({
      type: violationType,
      description,
      timestamp: new Date()
    });

    // Mark as failed due to security violation
    loginAttempt.finalStatus = 'failed';
    loginAttempt.completedAt = new Date();
    loginAttempt.totalDuration = Math.round((loginAttempt.completedAt - loginAttempt.createdAt) / 1000);

    await loginAttempt.save();

    logger.warn(`Security violation recorded for session ${sessionId}: ${violationType} - ${description}`);

    res.status(200).json({
      success: true,
      message: 'Security violation recorded'
    });
  } catch (error) {
    logger.error(`Error recording security violation: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Failed to record security violation'
    });
  }
};

/**
 * Get login analytics dashboard data
 */
const getLoginAnalytics = async (req, res) => {
  try {
    const { timeRange = '24h' } = req.query;
    
    let startDate;
    switch (timeRange) {
      case '1h':
        startDate = new Date(Date.now() - 60 * 60 * 1000);
        break;
      case '24h':
        startDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
        break;
      case '7d':
        startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    }

    // Overall statistics
    const totalAttempts = await LoginAttempt.countDocuments({
      createdAt: { $gte: startDate }
    });

    const successfulLogins = await LoginAttempt.countDocuments({
      createdAt: { $gte: startDate },
      finalStatus: 'success'
    });

    const failedLogins = await LoginAttempt.countDocuments({
      createdAt: { $gte: startDate },
      finalStatus: 'failed'
    });

    const abandonedLogins = await LoginAttempt.countDocuments({
      createdAt: { $gte: startDate },
      finalStatus: 'abandoned'
    });

    // Success rate by step
    const stepAnalytics = await LoginAttempt.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      { $unwind: '$steps' },
      {
        $group: {
          _id: {
            step: '$steps.step',
            status: '$steps.status'
          },
          count: { $sum: 1 }
        }
      },
      {
        $group: {
          _id: '$_id.step',
          statuses: {
            $push: {
              status: '$_id.status',
              count: '$count'
            }
          }
        }
      }
    ]);

    // Security violations
    const securityViolations = await LoginAttempt.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      { $unwind: '$securityViolations' },
      {
        $group: {
          _id: '$securityViolations.type',
          count: { $sum: 1 },
          lastOccurrence: { $max: '$securityViolations.timestamp' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Average completion time for successful logins
    const avgCompletionTime = await LoginAttempt.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          finalStatus: 'success',
          totalDuration: { $exists: true }
        }
      },
      {
        $group: {
          _id: null,
          averageDuration: { $avg: '$totalDuration' },
          minDuration: { $min: '$totalDuration' },
          maxDuration: { $max: '$totalDuration' }
        }
      }
    ]);

    // Hourly login pattern
    const hourlyPattern = await LoginAttempt.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            hour: { $hour: '$createdAt' },
            status: '$finalStatus'
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.hour': 1 } }
    ]);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalAttempts,
          successfulLogins,
          failedLogins,
          abandonedLogins,
          successRate: totalAttempts > 0 ? ((successfulLogins / totalAttempts) * 100).toFixed(2) : 0
        },
        stepAnalytics,
        securityViolations,
        performance: avgCompletionTime[0] || { averageDuration: 0, minDuration: 0, maxDuration: 0 },
        hourlyPattern,
        timeRange
      }
    });
  } catch (error) {
    logger.error(`Error getting login analytics: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Failed to get login analytics'
    });
  }
};

/**
 * Get detailed login attempt information
 */
const getLoginAttemptDetails = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const loginAttempt = await LoginAttempt.findOne({ sessionId });
    if (!loginAttempt) {
      return res.status(404).json({
        success: false,
        message: 'Login attempt not found'
      });
    }

    res.status(200).json({
      success: true,
      data: loginAttempt
    });
  } catch (error) {
    logger.error(`Error getting login attempt details: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Failed to get login attempt details'
    });
  }
};

module.exports = {
  startLoginAttempt,
  updateLoginStep,
  recordSecurityViolation,
  getLoginAnalytics,
  getLoginAttemptDetails,
  LoginAttempt
};

/**
 * JWT Authentication Middleware
 */

const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const Voter = require('../models/Voter');

/**
 * Verify JWT token from request headers
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access token required'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user is admin or voter
    let user = null;
    if (decoded.userType === 'admin') {
      user = await Admin.findById(decoded.id);
    } else if (decoded.userType === 'voter') {
      user = await Voter.findById(decoded.id);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    req.user = user;
    req.userType = decoded.userType;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }
    
    return res.status(403).json({
      success: false,
      message: 'Invalid token'
    });
  }
};

/**
 * Admin-only middleware
 */
const requireAdmin = (req, res, next) => {
  if (req.userType !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access required'
    });
  }
  next();
};

/**
 * Voter-only middleware
 */
const requireVoter = (req, res, next) => {
  if (req.userType !== 'voter') {
    return res.status(403).json({
      success: false,
      message: 'Voter access required'
    });
  }
  next();
};

module.exports = {
  authenticateToken,
  requireAdmin,
  requireVoter
};

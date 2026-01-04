const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const otpService = require('../services/otpService');
const Admin = require('../models/Admin');
const Voter = require('../models/Voter');
const axios = require('axios');
const logger = require('../utils/logger');

/**
 * Send OTP to user's mobile number after face verification
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const sendOTP = async (req, res) => {
    logger.info('OTP request initiated', {
        userId: req.body.userId,
        mobileNumber: req.body.mobileNumber,
        ip: req.ip
    });
  try {
    const { userId, mobileNumber, purpose, sessionId } = req.body;
    
    if (!userId || !mobileNumber) {
      return res.status(400).json({
        success: false,
        message: 'User ID and mobile number are required'
      });
    }
    
    // Check if user is locked out from too many failed attempts
    if (otpService.isLockedOut(userId)) {
      logger.warn(`OTP request denied for locked user ${userId}`);
      return res.status(429).json({
        success: false,
        message: 'Too many failed verification attempts. Please try again after 5 minutes.',
        locked: true
      });
    }
    
    // Determine OTP purpose
    const otpPurpose = purpose || otpService.OTP_PURPOSES.VOTER_LOGIN;
    
    // Send OTP with purpose and session ID
    const result = await otpService.sendOTP(userId, mobileNumber, otpPurpose, sessionId);
    
    if (!result.success) {
      logger.error(`Failed to send OTP to ${mobileNumber} for user ${userId}: ${result.error}`);
      return res.status(500).json({
        success: false,
        message: result.message,
        error: result.error
      });
    }
    
    logger.info(`OTP sent successfully to ${mobileNumber} for user ${userId} for purpose: ${otpPurpose}`);
    
    return res.status(200).json({
      success: true,
      message: 'OTP sent successfully',
      expiresIn: result.expiresIn,
      purpose: result.purpose
    });
  } catch (error) {
    logger.error(`Error in sendOTP controller: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Verify OTP entered by user
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const verifyOTP = async (req, res) => {
  logger.info('OTP verification initiated', {
    userId: req.body.userId,
    ip: req.ip
  });
  try {
    const { userId, otp, purpose, sessionId } = req.body;
    
    if (!userId || !otp) {
      return res.status(400).json({
        success: false,
        message: 'User ID and OTP are required'
      });
    }
    
    // Determine OTP purpose
    const otpPurpose = purpose || otpService.OTP_PURPOSES.VOTER_LOGIN;
    
    // Verify OTP with purpose and session ID
    const result = await otpService.verifyOTP(userId, otp, otpPurpose, sessionId);
    
    if (!result.valid) {
      // Check if user is locked out
      if (result.locked) {
        logger.warn(`User ${userId} locked out from OTP verification due to too many attempts`);
        return res.status(429).json({
          success: false,
          message: result.message,
          locked: true
        });
      }
      
      logger.warn(`OTP verification failed for user ${userId}: ${result.message}`);
      return res.status(400).json({
        success: false,
        message: result.message
      });
    }
    
    // OTP verified successfully, get voter details and create JWT token
    const voter = await Voter.findById(userId);
    if (!voter || voter.status !== 'approved') {
      logger.warn(`OTP verified but voter not found or not approved: ${userId}`);
      return res.status(404).json({
        success: false,
        message: 'Unable to complete authentication. Please verify your registration status.'
      });
    }

    // Generate a session ID for this authentication session
    const authSessionId = require('crypto').randomBytes(16).toString('hex');

    // Generate JWT token for authenticated voter
    const token = jwt.sign(
      { 
        id: voter._id, 
        userType: 'voter',
        voterName: voter.name,
        voterPhone: voter.phone,
        sessionId: authSessionId,
        otpVerified: true,
        otpPurpose: result.purpose
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );
    
    logger.info(`OTP verified successfully for voter ${userId} (${voter.name})`);
    
    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully! You are now authenticated.',
      token,
      voter: {
        id: voter._id,
        name: voter.name,
        phone: voter.phone.replace(/.(?=.{4})/g, '*'), // Mask phone
        status: voter.status
      },
      sessionData: {
        userId: voter._id,
        sessionId: authSessionId,
        votingSessionExpiresIn: 300, // 5 minutes in seconds
        authTime: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error(`Error in verifyOTP controller: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get remaining time for OTP verification
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getOTPRemainingTime = (req, res) => {
  try {
    const { userId } = req.params;
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }
    
    // Check if user is locked out
    if (otpService.isLockedOut(userId)) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed verification attempts. Please try again after 5 minutes.',
        locked: true,
        remainingTime: 0
      });
    }
    
    const remainingTime = otpService.getRemainingTime(userId);
    
    return res.status(200).json({
      success: true,
      remainingTime,
      locked: false
    });
  } catch (error) {
    logger.error(`Error in getOTPRemainingTime controller: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Admin login
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
    const adminLogin = async (req, res) => {
        try {
            const { username, password } = req.body;
            logger.info('Admin login attempt', { 
                username: username ? username.substring(0, 3) + '***' : 'undefined',
                ip: req.ip 
            });

            if (!username || !password) {
                logger.warn('Admin login failed: missing credentials', { ip: req.ip });
                return res.status(400).json({
                    success: false,
                    message: 'Username and password are required'
                });
            }

            // Validate username format
            if (typeof username !== 'string' || username.trim().length < 3) {
                logger.warn('Admin login failed: invalid username format', { 
                    username: username.substring(0, 3) + '***',
                    ip: req.ip 
                });
                return res.status(400).json({
                    success: false,
                    message: 'Invalid username format'
                });
            }

            // Check if admin exists in database
            const normalizedUsername = username.toLowerCase().trim();
            const admin = await Admin.findOne({ username: normalizedUsername });
            
            // For debugging
            console.log('Admin login attempt:', { 
                normalizedUsername,
                adminFound: !!admin,
                adminUsername: admin ? admin.username : null
            });
            
            if (!admin) {
                logger.warn('Admin login failed: admin not found', { 
                    username: normalizedUsername.substring(0, 3) + '***',
                    ip: req.ip 
                });
                // Use generic error message to prevent username enumeration
                return res.status(401).json({
                    success: false,
                    message: 'Invalid credentials. Please verify your username and password.'
                });
            }

            // Check if admin account is active
            if (!admin.isActive) {
                logger.warn('Admin login failed: account deactivated', { 
                    username: normalizedUsername.substring(0, 3) + '***',
                    ip: req.ip 
                });
                return res.status(401).json({
                    success: false,
                    message: 'Admin account is deactivated. Please contact system administrator.'
                });
            }

            // Use proper bcrypt password comparison
            const isPasswordValid = await admin.comparePassword(password);
            
            if (!isPasswordValid) {
                logger.warn('Admin login failed: invalid password', { 
                    username: normalizedUsername.substring(0, 3) + '***',
                    ip: req.ip 
                });
                return res.status(401).json({
                    success: false,
                    message: 'Invalid credentials. Please verify your username and password.'
                });
            }

            // Generate JWT token with actual admin details - longer expiration for admins
            const token = jwt.sign(
                { 
                    id: admin._id.toString(), 
                    userType: 'admin',
                    username: admin.username,
                    fullName: admin.name,
                    role: admin.role,
                    permissions: admin.permissions
                },
                process.env.JWT_SECRET,
                { expiresIn: process.env.ADMIN_JWT_EXPIRE || '8h' } // 8 hours for admin
            );

            logger.info(`Admin login successful: ${admin.email}`, { 
                adminId: admin._id.toString(),
                role: admin.role,
                ip: req.ip 
            });

            return res.status(200).json({
                success: true,
                message: 'Admin login successful - Welcome to SecureVoter Admin Panel',
                token,
                user: {
                    id: admin._id,
                    username: admin.username,
                    fullName: admin.name,
                    role: admin.role,
                    email: admin.email,
                    permissions: admin.permissions,
                    lastLogin: new Date().toISOString()
                }
            });
        } catch (error) {
            logger.error('Error in admin login controller', error, { ip: req.ip });
            return res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    };

/**
 * Verify voter ID exists
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const verifyVoter = async (req, res) => {
  try {
    const { voterId, mobileNumber } = req.body;

    if (!voterId) {
      return res.status(400).json({
        success: false,
        message: 'Voter ID is required'
      });
    }

    logger.info(`Attempting to verify voter: ${voterId}`);

    let voter = null;
    
    // Try to find voter by different methods
    try {
      // First, try to find by MongoDB ObjectId if the voterId looks like an ObjectId
      if (mongoose.Types.ObjectId.isValid(voterId) && voterId.length === 24) {
        voter = await Voter.findById(voterId);
        logger.info(`Search by ObjectId: ${voter ? 'Found' : 'Not found'}`);
      }
      
      // If not found by ObjectId, try searching by other fields
      if (!voter) {
        // Search by idNumber (government ID), name, email, or phone
        voter = await Voter.findOne({
          $or: [
            { idNumber: voterId },
            { name: { $regex: new RegExp(voterId, 'i') } }, // Case-insensitive name search
            { email: voterId.toLowerCase() },
            { phone: voterId }
          ]
        });
        logger.info(`Search by other fields: ${voter ? 'Found' : 'Not found'}`);
      }
    } catch (searchError) {
      logger.error('Error during voter search:', searchError.message);
      // Continue with null voter to show appropriate message
    }
    
    if (!voter) {
      logger.warn(`Voter not found for identifier: ${voterId}`);
      return res.status(404).json({
        success: false,
        message: 'Voter not found. Please check your Voter ID or contact administrator.'
      });
    }

    if (voter.status !== 'approved') {
      logger.warn(`Voter ${voter._id} status is ${voter.status}`);
      return res.status(403).json({
        success: false,
        message: `Your voter registration is ${voter.status}. Please contact the administrator.`
      });
    }
    
    // If mobile number is provided, verify it matches
    if (mobileNumber && voter.phone !== mobileNumber) {
      logger.warn(`Mobile number mismatch for voter ${voter._id}: provided ${mobileNumber}, registered ${voter.phone}`);
      return res.status(400).json({
        success: false,
        message: 'Mobile number does not match registered number. Please verify your credentials.'
      });
    }

    logger.info(`Voter verification successful for ${voter._id} (${voter.name})`);
    
    return res.status(200).json({
      success: true,
      message: 'Voter verified successfully',
      voter: {
        id: voter._id,
        name: voter.name,
        phone: voter.phone, // Full phone number for OTP
        phoneDisplay: voter.phone.replace(/.(?=.{4})/g, '*'), // Masked phone for display
        status: voter.status,
        faceRegistered: voter.faceRegistered || false
      }
    });
  } catch (error) {
    logger.error('Error verifying voter:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Voter verification failed'
    });
  }
};

/**
 * Enhanced voter authentication with face verification and automatic OTP generation
 * This is the main endpoint for the complete voter authentication flow
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const authenticateVoterWithBiometric = async (req, res) => {
  try {
    const { voterId, imageData, challengeType, sessionId } = req.body;
    
    if (!voterId || !imageData) {
      return res.status(400).json({
        success: false,
        message: 'Voter ID and image data are required'
      });
    }
    
    logger.info(`🔍 Starting enhanced voter authentication for: ${voterId}`);
    
    // Step 1: Verify voter exists and is approved
    const voter = await Voter.findById(voterId);
    if (!voter || voter.status !== 'approved') {
      logger.warn(`Voter authentication failed: ${voterId} not found or not approved`);
      return res.status(404).json({
        success: false,
        message: 'Voter not found or not approved. Please verify your registration status.'
      });
    }
    
    // Step 2: Check if voter has face registered
    if (!voter.faceRegistered) {
      logger.warn(`Voter ${voterId} has no face registration`);
      return res.status(400).json({
        success: false,
        message: 'Face biometrics not registered. Please contact administrator to register your face.'
      });
    }
    
    // Step 3: Check if user is locked out
    if (otpService.isLockedOut(voterId)) {
      logger.warn(`Authentication denied for locked voter ${voterId}`);
      return res.status(429).json({
        success: false,
        message: 'Too many failed verification attempts. Please try again after 5 minutes.',
        locked: true
      });
    }
    
    // Step 4: Perform biometric verification
    try {
      const axios = require('axios');
      const FormData = require('form-data');
      
      // Convert base64 to form data for biometric service
      const formData = new FormData();
      const imageBlob = Buffer.from(imageData.split(',')[1], 'base64');
      formData.append('image', imageBlob, 'image.jpg');
      formData.append('voter_id', voterId);
      
      // Face verification
      const verifyResponse = await axios.post(`${process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002'}/verify-face`, formData, {
        headers: formData.getHeaders(),
        timeout: 15000
      });
      
      if (!verifyResponse.data.success || !verifyResponse.data.match) {
        logger.warn(`Face verification failed for voter ${voterId}`);
        return res.status(400).json({
          success: false,
          message: 'Face verification failed. Please ensure proper lighting and face positioning.',
          step: 'face_recognition',
          confidence: verifyResponse.data.confidence || 0
        });
      }
      
      logger.info(`✅ Face verification successful for voter ${voterId}`);
      
      // Step 5: Liveness detection (if challenge type provided)
      let livenessResult = { is_live: true, score: 1.0 };
      if (challengeType) {
        const livenessFormData = new FormData();
        livenessFormData.append('image', imageBlob, 'image.jpg');
        livenessFormData.append('challenge_type', challengeType);
        
        const livenessResponse = await axios.post(`${process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002'}/check-liveness`, livenessFormData, {
          headers: livenessFormData.getHeaders(),
          timeout: 10000
        });
        
        livenessResult = livenessResponse.data;
        
        if (!livenessResult.is_live) {
          logger.warn(`Liveness detection failed for voter ${voterId}`);
          return res.status(400).json({
            success: false,
            message: 'Liveness detection failed. Please ensure you are a real person performing the requested action.',
            step: 'liveness_detection',
            livenessScore: livenessResult.score || 0
          });
        }
      }
      
      logger.info(`✅ Liveness detection successful for voter ${voterId}`);
      
      // Step 6: Generate and send OTP automatically
      const otpResult = await otpService.sendOTP(
        voterId, 
        voter.phone, 
        otpService.OTP_PURPOSES.VOTER_VERIFICATION,
        sessionId
      );
      
      if (!otpResult.success) {
        logger.error(`OTP sending failed for voter ${voterId}: ${otpResult.error}`);
        return res.status(500).json({
          success: false,
          message: 'Face and liveness verification successful, but failed to send OTP. Please try again.',
          step: 'otp_sending',
          error: otpResult.message
        });
      }
      
      logger.info(`🔐 OTP sent successfully to voter ${voterId} (${voter.name})`);
      
      // Return comprehensive success response
      return res.status(200).json({
        success: true,
        message: 'Biometric verification successful! OTP sent to your registered mobile number.',
        data: {
          voterId: voter._id,
          voterName: voter.name,
          mobileNumber: voter.phone.replace(/.(?=.{4})/g, '*'), // Mask mobile number
          faceMatch: verifyResponse.data.match,
          faceConfidence: verifyResponse.data.confidence,
          isLive: livenessResult.is_live,
          livenessScore: livenessResult.score,
          otpSent: true,
          otpExpiresIn: 60, // seconds
          sessionId: sessionId,
          nextStep: 'otp_verification'
        }
      });
      
    } catch (biometricError) {
      logger.error(`Biometric verification error for voter ${voterId}: ${biometricError.message}`);
      
      if (biometricError.code === 'ECONNABORTED' || biometricError.code === 'ERR_NETWORK') {
        return res.status(503).json({
          success: false,
          message: 'Biometric verification service is temporarily unavailable. Please try again in a moment.',
          step: 'biometric_service_error'
        });
      }
      
      return res.status(500).json({
        success: false,
        message: 'Biometric verification failed. Please try again.',
        step: 'biometric_verification',
        error: process.env.NODE_ENV === 'development' ? biometricError.message : 'Verification service error'
      });
    }
    
  } catch (error) {
    logger.error(`Error in enhanced voter authentication: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Authentication service error. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

/**
 * Generate OTP after successful biometric verification (legacy endpoint)
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const generateOTPAfterBiometric = async (req, res) => {
  try {
    const { voterId, biometricResult, sessionId } = req.body;
    
    if (!voterId || !biometricResult) {
      return res.status(400).json({
        success: false,
        message: 'Voter ID and biometric verification result are required'
      });
    }
    
    // Verify the biometric result is valid
    if (!biometricResult.success || !biometricResult.voter_verified) {
      logger.warn(`Biometric verification failed for voter ${voterId}`);
      return res.status(400).json({
        success: false,
        message: 'Biometric verification must be completed successfully before OTP generation'
      });
    }
    
    // Check if user is locked out from too many failed attempts
    if (otpService.isLockedOut(voterId)) {
      logger.warn(`OTP generation denied for locked voter ${voterId}`);
      return res.status(429).json({
        success: false,
        message: 'Too many failed verification attempts. Please try again after 5 minutes.',
        locked: true
      });
    }
    
    // Check if voter exists
    const voter = await Voter.findById(voterId);
    if (!voter || voter.status !== 'approved') {
      logger.warn(`Voter not found or not approved: ${voterId}`);
      return res.status(404).json({
        success: false,
        message: 'Voter not found or not approved'
      });
    }
    
    // Generate and send OTP via SMS
    const result = await otpService.sendOTP(
      voterId, 
      voter.phone, 
      otpService.OTP_PURPOSES.VOTER_VERIFICATION,
      sessionId
    );
    
    if (!result.success) {
      logger.error(`Failed to send OTP to voter ${voterId}: ${result.error}`);
      return res.status(500).json({
        success: false,
        message: result.message,
        error: result.error
      });
    }
    
    logger.info(`🔐 OTP sent to voter ${voterId} (${voter.name}) after biometric verification`);
    
    return res.status(200).json({
      success: true,
      message: 'Biometric verification successful. OTP sent to your registered mobile number.',
      otpGenerated: true,
      voterInfo: {
        id: voter._id,
        name: voter.name,
        phone: voter.phone.replace(/.(?=.{4})/g, '*'), // Mask phone
        verificationScore: biometricResult.verification_details?.face_confidence || 0
      },
      // In production, don't return OTP. For demo purposes:
      demoOTP: process.env.NODE_ENV === 'development' ? result.otp : undefined,
      expiresIn: result.expiresIn
    });
  } catch (error) {
    logger.error(`Error generating OTP after biometric verification: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Complete voter authentication (Biometric + OTP)
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const completeVoterAuthentication = async (req, res) => {
  try {
    const { voterId, otp, biometricData, sessionId } = req.body;
    
    if (!voterId || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Voter ID and OTP are required'
      });
    }
    
    // Verify OTP with purpose and session ID
    const otpResult = await otpService.verifyOTP(
      voterId, 
      otp, 
      otpService.OTP_PURPOSES.VOTER_VERIFICATION,
      sessionId
    );
    
    if (!otpResult.valid) {
      // Check if user is locked out
      if (otpResult.locked) {
        logger.warn(`Voter ${voterId} locked out from OTP verification due to too many attempts`);
        return res.status(429).json({
          success: false,
          message: otpResult.message,
          locked: true
        });
      }
      
      logger.warn(`OTP verification failed for voter ${voterId}: ${otpResult.message}`);
      return res.status(400).json({
        success: false,
        message: otpResult.message
      });
    }
    
    // Get voter details
    const voter = await Voter.findById(voterId);
    if (!voter || voter.status !== 'approved') {
      logger.warn(`Voter not found or not approved: ${voterId}`);
      return res.status(404).json({
        success: false,
        message: 'Voter not found or not approved'
      });
    }
    
    // Update voter's last login information
    try {
      voter.lastLogin = new Date();
      voter.loginCount = (voter.loginCount || 0) + 1;
      voter.lastLoginIP = req.ip || req.connection.remoteAddress || 'unknown';
      await voter.save();
      logger.info(`Updated lastLogin for voter ${voterId}`);
    } catch (updateError) {
      logger.warn(`Failed to update voter lastLogin: ${updateError.message}`);
    }
    
    // Generate a new session ID for this voting session
    const votingSessionId = require('crypto').randomBytes(16).toString('hex');
    
    // Generate authentication token
    const token = jwt.sign(
      { 
        id: voter._id, 
        userType: 'voter',
        voterName: voter.name,
        voterPhone: voter.phone,
        biometricVerified: true,
        otpVerified: true,
        sessionId: votingSessionId,
        otpPurpose: otpResult.purpose,
        authTime: new Date().toISOString()
      },
      process.env.JWT_SECRET,
      { expiresIn: '2h' } // Shorter session for voting
    );
    
    logger.info(`✅ Complete voter authentication successful for ${voter.name} (${voterId})`);
    
    return res.status(200).json({
      success: true,
      message: 'Complete voter authentication successful',
      token,
      voter: {
        id: voter._id,
        name: voter.name,
        phone: voter.phone.replace(/.(?=.{4})/g, '*'),
        status: voter.status,
        biometricVerified: true,
        otpVerified: true
      },
      sessionData: {
        userId: voter._id,
        sessionId: votingSessionId,
        authenticationComplete: true,
        votingSessionExpiresIn: 300, // 5 minutes for voting
        securityLevel: 'maximum',
        authTime: new Date().toISOString(),
        biometricData: biometricData ? {
          confidence: biometricData.verification_details?.face_confidence,
          timestamp: biometricData.timestamp
        } : null
      }
    });
  } catch (error) {
    logger.error(`Error in complete voter authentication: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Logout user
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const logout = (req, res) => {
  logger.info('User logged out', {
    userId: req.body.userId || req.user?.id,
    ip: req.ip
  });
  try {
    // For stateless JWT, we just return success
    // Client should remove token from storage
    
    // If user ID is provided, reset OTP attempts
    const userId = req.body.userId || req.user?.id;
    if (userId) {
      otpService.resetOTPAttempts(userId);
      logger.info(`User ${userId} logged out and OTP attempts reset`);
    }
    
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    logger.error(`Error in logout: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Refresh JWT token
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const refreshToken = async (req, res) => {
  try {
    // Extract token from authorization header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'No token provided'
      });
    }
    
    const token = authHeader.split(' ')[1];
    
    // Verify the token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user exists based on user type
    let user;
    if (decoded.userType === 'admin') {
      user = await Admin.findById(decoded.id);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Admin not found'
        });
      }
      
      // Generate a new token with longer expiration for admin
      const newToken = jwt.sign(
        {
          id: user._id,
          userType: 'admin',
          username: user.username,
          fullName: user.name,
          role: user.role,
          permissions: user.permissions
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.ADMIN_JWT_EXPIRE || '8h' } // 8 hours for admin
      );
      
      logger.info(`Admin token refreshed: ${user.email}`, { 
        adminId: user._id.toString(),
        ip: req.ip 
      });
      
      // Set CORS headers to ensure proper cross-origin requests
      res.header('Access-Control-Allow-Credentials', 'true');
      
      return res.status(200).json({
        success: true,
        message: 'Token refreshed successfully',
        token: newToken
      });
    } else if (decoded.userType === 'voter') {
      user = await Voter.findById(decoded.id);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Voter not found'
        });
      }
      
      // Generate a new token
      const newToken = jwt.sign(
        {
          id: user._id,
          userType: 'voter',
          voterName: user.name,
          voterPhone: user.phone,
          sessionId: decoded.sessionId || require('crypto').randomBytes(16).toString('hex'),
          otpVerified: decoded.otpVerified || false
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRE || '24h' }
      );
      
      logger.info(`Voter token refreshed: ${user.phone}`, { 
        voterId: user._id.toString(),
        ip: req.ip 
      });
      
      // Set CORS headers to ensure proper cross-origin requests
      res.header('Access-Control-Allow-Credentials', 'true');
      
      return res.status(200).json({
        success: true,
        message: 'Token refreshed successfully',
        token: newToken
      });
    } else {
      return res.status(401).json({
        success: false,
        message: 'Invalid user type'
      });
    }
  } catch (error) {
    // If token verification fails
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }
    
    logger.error(`Error in refresh token controller: ${error.message}`, { ip: req.ip });
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Reset OTP attempts for a user
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const resetOTPAttempts = (req, res) => {
  try {
    const { userId } = req.params;
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }
    
    otpService.resetOTPAttempts(userId);
    logger.info(`OTP attempts reset for user ${userId}`);
    
    return res.status(200).json({
      success: true,
      message: 'OTP attempts reset successfully'
    });
  } catch (error) {
    logger.error(`Error in resetOTPAttempts controller: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  adminLogin,
  verifyVoter,
  sendOTP,
  verifyOTP,
  getOTPRemainingTime,
  authenticateVoterWithBiometric,
  generateOTPAfterBiometric,
  completeVoterAuthentication,
  resetOTPAttempts,
  logout,
  refreshToken
};

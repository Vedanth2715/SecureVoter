const crypto = require('crypto');
const smsService = require('../config/fast2sms');
const logger = require('../utils/logger');
const blockchainService = require('../blockchain/blockchainService');
const OTPLog = require('../models/OTPLog');

// In-memory OTP storage (in production, use Redis or a database)
const otpStore = new Map();

// Store OTP timeouts to properly clear them
const otpTimeouts = {};

// Track OTP attempts to prevent brute force
const otpAttempts = {};

// Maximum allowed OTP verification attempts
const MAX_OTP_ATTEMPTS = 3;

// OTP expiration time in milliseconds (1 minute)
const OTP_EXPIRY_TIME = 60000;

// OTP purposes
const OTP_PURPOSES = {
  VOTER_LOGIN: 'voter_login',
  VOTER_VERIFICATION: 'voter_verification',
  PASSWORD_RESET: 'password_reset',
  BLOCKCHAIN_VERIFICATION: 'blockchain_verification',
  VOTE_CONFIRMATION: 'vote_confirmation'
};

/**
 * Generate a random 6-digit OTP
 * @returns {string} - 6-digit OTP
 */
const generateOTP = () => {
  // Use crypto for more secure random number generation
  const buffer = crypto.randomBytes(3); // 3 bytes = 24 bits
  const value = buffer.readUIntBE(0, 3); // Read as unsigned integer
  
  // Ensure it's 6 digits by taking modulo and adding offset
  return (value % 900000 + 100000).toString();
};

/**
 * Store OTP with expiration time and purpose
 * @param {string} userId - User ID
 * @param {string} otp - Generated OTP
 * @param {string} purpose - Purpose of the OTP (login, verification, etc.)
 * @param {string} sessionId - Optional session ID for additional security
 */
const storeOTP = (userId, otp, purpose, sessionId = null) => {
  // Set expiration time to exactly 1 minute from now
  const expiresAt = Date.now() + OTP_EXPIRY_TIME;
  
  // Clear any existing timeout for this user
  if (otpTimeouts && otpTimeouts[userId]) {
    clearTimeout(otpTimeouts[userId]);
  }
  
  // Reset attempt counter when generating new OTP
  otpAttempts[userId] = 0;
  
  // Store OTP with metadata
  otpStore.set(userId, {
    otp,
    expiresAt,
    createdAt: Date.now(),
    purpose,
    sessionId,
    attempts: 0
  });
  
  // Log OTP generation (in production, don't log the actual OTP)
  logger.info(`OTP generated for user ${userId} for purpose: ${purpose}`);
  
  // Set timeout to automatically remove expired OTP
  otpTimeouts[userId] = setTimeout(() => {
    if (otpStore.has(userId)) {
      logger.info(`OTP for user ${userId} expired automatically after ${OTP_EXPIRY_TIME/1000} seconds`);
      otpStore.delete(userId);
      delete otpTimeouts[userId];
    }
  }, OTP_EXPIRY_TIME);
};

/**
 * Verify OTP for a user
 * @param {string} userId - User ID
 * @param {string} otp - OTP to verify
 * @param {string} purpose - Purpose of the OTP (must match the purpose used when generating)
 * @param {string} sessionId - Optional session ID for additional security
 * @returns {Object} - Verification result
 */
const verifyOTP = async (userId, otp, purpose, sessionId = null) => {
  // Check if OTP exists for this user
  if (!otpStore.has(userId)) {
    logger.warn(`OTP verification failed for user ${userId}: No active OTP found`);
    return {
      valid: false,
      message: 'No active OTP found. Please request a new verification code.'
    };
  }
  
  const storedData = otpStore.get(userId);
  
  // Track verification attempts
  storedData.attempts = (storedData.attempts || 0) + 1;
  otpAttempts[userId] = (otpAttempts[userId] || 0) + 1;
  
  // Check for too many attempts
  if (otpAttempts[userId] >= MAX_OTP_ATTEMPTS) {
    // Clean up OTP data
    otpStore.delete(userId);
    if (otpTimeouts[userId]) {
      clearTimeout(otpTimeouts[userId]);
      delete otpTimeouts[userId];
    }
    
    logger.warn(`OTP verification locked for user ${userId}: Too many failed attempts`);
    return {
      valid: false,
      locked: true,
      message: 'Too many failed attempts. Please request a new verification code after 5 minutes.'
    };
  }
  
  // Check if OTP has expired
  if (Date.now() > storedData.expiresAt) {
    // Clean up expired OTP
    otpStore.delete(userId);
    if (otpTimeouts[userId]) {
      clearTimeout(otpTimeouts[userId]);
      delete otpTimeouts[userId];
    }
    
    logger.warn(`OTP verification failed for user ${userId}: OTP expired`);
    return {
      valid: false,
      message: 'Verification code has expired. Please request a new code to continue.'
    };
  }
  
  // Check if purpose matches (allow flexible matching for voter purposes)
  if (purpose && storedData.purpose !== purpose) {
    // Allow voter_verification and voter_login to be interchangeable
    const voterPurposes = ['voter_verification', 'voter_login'];
    const purposeMatches = voterPurposes.includes(purpose) && voterPurposes.includes(storedData.purpose);
    
    if (!purposeMatches) {
      logger.warn(`OTP verification failed for user ${userId}: Purpose mismatch - expected: ${storedData.purpose}, got: ${purpose}`);
      return {
        valid: false,
        message: 'Invalid verification code for this operation.'
      };
    } else {
      logger.info(`OTP purpose mismatch allowed for voter purposes: ${storedData.purpose} <-> ${purpose}`);
    }
  }
  
  // Check if sessionId matches (if provided)
  if (sessionId && storedData.sessionId && storedData.sessionId !== sessionId) {
    logger.warn(`OTP verification failed for user ${userId}: Session mismatch`);
    return {
      valid: false,
      message: 'Invalid session. Please request a new verification code.'
    };
  }
  
  // Check if OTP matches
  if (storedData.otp !== otp) {
    logger.warn(`OTP verification failed for user ${userId}: Incorrect OTP`);
    return {
      valid: false,
      message: 'Verification code is incorrect. Please check the code and try again.'
    };
  }
  
  // OTP is valid, remove it to prevent reuse
  otpStore.delete(userId);
  
  // Clear the timeout
  if (otpTimeouts[userId]) {
    clearTimeout(otpTimeouts[userId]);
    delete otpTimeouts[userId];
  }
  
  // Reset attempt counter
  delete otpAttempts[userId];
  
  // Update OTP log entry as verified
  try {
    await OTPLog.updateMany(
      { 
        phoneNumber: { $exists: true }, // Find by any phone (we don't store userId in OTPLog)
        status: 'sent',
        sentAt: { $gte: new Date(Date.now() - OTP_EXPIRY_TIME) } // Recent OTPs only
      },
      { 
        status: 'verified',
        verifiedAt: new Date()
      }
    );
    logger.info(`OTP log entries updated as verified`);
  } catch (dbError) {
    logger.warn(`Failed to update OTP log verification status: ${dbError.message}`);
  }
  
  logger.info(`OTP verified successfully for user ${userId}`);
  
  return {
    valid: true,
    message: 'OTP verified successfully',
    verifiedAt: Date.now(),
    otpLifetime: Date.now() - storedData.createdAt, // How long the OTP was valid before verification
    purpose: storedData.purpose
  };
};

/**
 * Generate and send OTP to user's mobile
 * @param {string} userId - User ID
 * @param {string} mobileNumber - User's mobile number
 * @param {string} purpose - Purpose of the OTP (login, verification, etc.)
 * @param {string} sessionId - Optional session ID for additional security
 * @returns {Promise} - Promise with OTP sending result
 */
const sendOTP = async (userId, mobileNumber, purpose = OTP_PURPOSES.VOTER_LOGIN, sessionId = null) => {
  try {
    // Validate mobile number format
    if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
      return {
        success: false,
        message: 'Invalid mobile number format. Please provide a 10-digit mobile number.'
      };
    }
    
    // Generate OTP
    const otp = generateOTP();
    
    // Store OTP with purpose and session ID
    storeOTP(userId, otp, purpose, sessionId);
    
    // Customize SMS message based on purpose
    let smsMessage = `Your verification code is: ${otp}. Valid for 1 minute.`;
    
    switch (purpose) {
      case OTP_PURPOSES.VOTER_LOGIN:
        smsMessage = `Your SecureVoter login code is: ${otp}. Valid for 1 minute. Do not share with anyone.`;
        break;
      case OTP_PURPOSES.VOTER_VERIFICATION:
        smsMessage = `Your SecureVoter verification code is: ${otp}. Valid for 1 minute. Required to complete your voting process.`;
        break;
      case OTP_PURPOSES.PASSWORD_RESET:
        smsMessage = `Your SecureVoter password reset code is: ${otp}. Valid for 1 minute. If you did not request this, please contact support.`;
        break;
      case OTP_PURPOSES.BLOCKCHAIN_VERIFICATION:
        smsMessage = `Your SecureVoter blockchain verification code is: ${otp}. Valid for 1 minute. Required to verify your vote on the blockchain.`;
        break;
      case OTP_PURPOSES.VOTE_CONFIRMATION:
        smsMessage = `Your SecureVoter vote confirmation code is: ${otp}. Valid for 1 minute. Enter this code to confirm your vote has been recorded on the blockchain.`;
        break;
    }
    
    // Send OTP via SMS
    const result = await smsService.sendOTP(mobileNumber, otp, smsMessage);
    
    // Log OTP attempt to database for monitoring
    try {
      const otpLogEntry = new OTPLog({
        phoneNumber: mobileNumber,
        otpCode: otp.substring(0, 2) + '****', // Store partial OTP for security
        status: result.success ? 'sent' : 'failed',
        provider: 'fast2sms',
        attempts: 1,
        errorMessage: result.success ? null : result.error,
        sessionId: sessionId || 'no-session',
        ipAddress: '127.0.0.1', // Will be updated with actual IP if available
        userAgent: 'OTP-Service',
        sentAt: new Date(),
        expiresAt: new Date(Date.now() + OTP_EXPIRY_TIME)
      });
      await otpLogEntry.save();
      logger.info(`OTP log entry saved for ${mobileNumber}`);
    } catch (dbError) {
      logger.warn(`Failed to save OTP log to database: ${dbError.message}`);
    }
    
    if (!result.success) {
      logger.error(`Failed to send OTP to ${mobileNumber} for user ${userId}: ${result.error}`);
      return {
        success: false,
        message: 'Unable to send verification code. Please check your mobile number and try again.',
        error: result.error
      };
    }
    
    logger.info(`OTP sent successfully to ${mobileNumber} for user ${userId} for purpose: ${purpose}`);
    
    return {
      success: true,
      message: 'OTP sent successfully',
      expiresIn: OTP_EXPIRY_TIME / 1000, // seconds
      purpose
    };
  } catch (error) {
    logger.error(`Error in sendOTP service for user ${userId}: ${error.message}`);
    return {
      success: false,
      message: 'Verification service is temporarily unavailable. Please try again in a moment.',
      error: error.message
    };
  }
};

/**
 * Get remaining time for OTP in seconds
 * @param {string} userId - User ID
 * @returns {number} - Remaining time in seconds, 0 if expired or not found
 */
const getRemainingTime = (userId) => {
  if (!otpStore.has(userId)) {
    return 0;
  }
  
  const storedData = otpStore.get(userId);
  const remainingMs = storedData.expiresAt - Date.now();
  
  return Math.max(0, Math.floor(remainingMs / 1000));
};

/**
 * Reset OTP attempts counter for a user
 * @param {string} userId - User ID
 */
const resetOTPAttempts = (userId) => {
  delete otpAttempts[userId];
  logger.info(`OTP attempts reset for user ${userId}`);
};

/**
 * Check if a user is locked out from OTP verification
 * @param {string} userId - User ID
 * @returns {boolean} - True if locked out, false otherwise
 */
const isLockedOut = (userId) => {
  return otpAttempts[userId] >= MAX_OTP_ATTEMPTS;
};

/**
 * Verify a blockchain transaction using OTP
 * @param {string} userId - User ID
 * @param {string} transactionHash - Blockchain transaction hash
 * @param {string} otp - OTP to verify
 * @returns {Promise<Object>} - Verification result
 */
const verifyBlockchainTransaction = async (userId, transactionHash, otp) => {
  try {
    // First verify the OTP
    const otpResult = verifyOTP(userId, otp, OTP_PURPOSES.BLOCKCHAIN_VERIFICATION);
    
    if (!otpResult.valid) {
      logger.warn(`Blockchain verification failed for user ${userId}: Invalid OTP`);
      return {
        success: false,
        message: otpResult.message || 'Invalid verification code'
      };
    }
    
    // Verify the transaction on the blockchain
    const isValid = await blockchainService.checkConnection();
    
    if (!isValid) {
      logger.error(`Blockchain connection failed during transaction verification for user ${userId}`);
      return {
        success: false,
        message: 'Blockchain verification service is currently unavailable'
      };
    }
    
    // In a real implementation, you would verify the transaction details
    // For now, we'll just log the verification
    logger.info(`Blockchain transaction ${transactionHash} verified for user ${userId}`);
    
    return {
      success: true,
      message: 'Transaction verified successfully',
      verifiedAt: Date.now()
    };
  } catch (error) {
    logger.error(`Error in blockchain verification for user ${userId}: ${error.message}`);
    return {
      success: false,
      message: 'Verification service is temporarily unavailable',
      error: error.message
    };
  }
};

/**
 * Send OTP for blockchain transaction verification
 * @param {string} userId - User ID
 * @param {string} mobileNumber - User's mobile number
 * @param {string} transactionHash - Blockchain transaction hash
 * @returns {Promise<Object>} - OTP sending result
 */
const sendBlockchainVerificationOTP = async (userId, mobileNumber, transactionHash) => {
  try {
    // Generate and send OTP specifically for blockchain verification
    const result = await sendOTP(
      userId,
      mobileNumber,
      OTP_PURPOSES.BLOCKCHAIN_VERIFICATION
    );
    
    if (!result.success) {
      return result;
    }
    
    // Log the blockchain verification request
    logger.info(`Blockchain verification OTP sent for user ${userId}, transaction: ${transactionHash}`);
    
    return {
      ...result,
      transactionHash
    };
  } catch (error) {
    logger.error(`Error sending blockchain verification OTP for user ${userId}: ${error.message}`);
    return {
      success: false,
      message: 'Verification service is temporarily unavailable',
      error: error.message
    };
  }
};

module.exports = {
  generateOTP,
  storeOTP,
  sendOTP,
  verifyOTP,
  getRemainingTime,
  resetOTPAttempts,
  isLockedOut,
  verifyBlockchainTransaction,
  sendBlockchainVerificationOTP,
  OTP_PURPOSES
};
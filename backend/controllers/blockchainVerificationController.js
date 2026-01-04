const otpService = require('../services/otpService');
const blockchainService = require('../blockchain/blockchainService');
const logger = require('../utils/logger');

/**
 * Send OTP for blockchain transaction verification
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const sendVerificationOTP = async (req, res) => {
  try {
    const { userId, mobileNumber, transactionHash } = req.body;

    // Validate required fields
    if (!userId || !mobileNumber || !transactionHash) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: userId, mobileNumber, and transactionHash are required'
      });
    }

    // Send OTP for blockchain verification
    const result = await otpService.sendBlockchainVerificationOTP(
      userId,
      mobileNumber,
      transactionHash
    );

    if (!result.success) {
      return res.status(400).json(result);
    }

    return res.status(200).json({
      success: true,
      message: 'Verification code sent successfully',
      expiresIn: result.expiresIn
    });
  } catch (error) {
    logger.error(`Error in sendVerificationOTP: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to send verification code',
      error: error.message
    });
  }
};

/**
 * Verify blockchain transaction with OTP
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const verifyTransaction = async (req, res) => {
  try {
    const { userId, transactionHash, otp } = req.body;

    // Validate required fields
    if (!userId || !transactionHash || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: userId, transactionHash, and otp are required'
      });
    }

    // Verify the transaction using OTP
    const result = await otpService.verifyBlockchainTransaction(userId, transactionHash, otp);

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Get transaction details from blockchain
    try {
      const transactionStatus = await blockchainService.getTransactionStatus(transactionHash);
      
      return res.status(200).json({
        ...result,
        transaction: transactionStatus
      });
    } catch (blockchainError) {
      logger.error(`Error getting blockchain transaction: ${blockchainError.message}`);
      
      // Still return success for OTP verification, but note blockchain error
      return res.status(200).json({
        ...result,
        blockchainStatus: 'error',
        blockchainMessage: 'Could not retrieve transaction details from blockchain'
      });
    }
  } catch (error) {
    logger.error(`Error in verifyTransaction: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify transaction',
      error: error.message
    });
  }
};

/**
 * Get transaction status from blockchain
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getTransactionStatus = async (req, res) => {
  try {
    const { transactionHash } = req.params;

    if (!transactionHash) {
      return res.status(400).json({
        success: false,
        message: 'Transaction hash is required'
      });
    }

    // Check blockchain connection
    const isConnected = await blockchainService.checkConnection();
    if (!isConnected) {
      return res.status(503).json({
        success: false,
        message: 'Blockchain service is currently unavailable'
      });
    }

    // Get transaction status
    const transactionStatus = await blockchainService.getTransactionStatus(transactionHash);
    
    return res.status(200).json({
      success: true,
      transaction: transactionStatus
    });
  } catch (error) {
    logger.error(`Error in getTransactionStatus: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to get transaction status',
      error: error.message
    });
  }
};

module.exports = {
  sendVerificationOTP,
  verifyTransaction,
  getTransactionStatus
};
const blockchainService = require('../blockchain/blockchainService');
const logger = require('../utils/logger');

/**
 * Middleware to verify blockchain connection before proceeding
 */
const verifyBlockchainConnection = async (req, res, next) => {
  try {
    const connectionStatus = await blockchainService.checkConnection();
    
    if (!connectionStatus.connected) {
      logger.error(`Blockchain connection failed: ${connectionStatus.message}`);
      return res.status(503).json({
        success: false,
        message: 'Blockchain service is currently unavailable',
        details: connectionStatus.message
      });
    }
    
    // Add blockchain status to request for later use
    req.blockchainStatus = connectionStatus;
    next();
  } catch (error) {
    logger.error(`Error in blockchain verification middleware: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify blockchain connection',
      error: error.message
    });
  }
};

/**
 * Middleware to verify transaction exists on blockchain
 */
const verifyTransactionExists = async (req, res, next) => {
  try {
    const { transactionHash } = req.params.transactionHash ? req.params : req.body;
    
    if (!transactionHash) {
      return res.status(400).json({
        success: false,
        message: 'Transaction hash is required'
      });
    }
    
    try {
      // Attempt to get transaction status
      const transactionStatus = await blockchainService.getTransactionStatus(transactionHash);
      
      // Add transaction details to request for later use
      req.transactionDetails = transactionStatus.transaction;
      next();
    } catch (txError) {
      logger.error(`Transaction verification failed: ${txError.message}`);
      return res.status(404).json({
        success: false,
        message: 'Transaction not found or invalid',
        error: txError.message
      });
    }
  } catch (error) {
    logger.error(`Error in transaction verification middleware: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify transaction',
      error: error.message
    });
  }
};

module.exports = {
  verifyBlockchainConnection,
  verifyTransactionExists
};
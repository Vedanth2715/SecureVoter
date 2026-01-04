import axios from 'axios';
import API_CONFIG from './apiConfig';

/**
 * Enhanced Service for blockchain transaction verification and validation
 */
const blockchainVerificationService = {
  // Cache for verification results
  verificationCache: new Map(),
  
  // Network configuration
  networkConfig: {
    name: 'SecureVoter Chain',
    explorerUrl: 'https://explorer.securevoter.com',
    confirmationBlocks: 6
  },
  
  isDevelopmentMode: process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost',
  /**
   * Request OTP for blockchain transaction verification
   * @param {string} userId - User ID
   * @param {string} mobileNumber - User's mobile number
   * @param {string} transactionHash - Blockchain transaction hash
   * @returns {Promise<Object>} - API response
   */
  requestVerificationOTP: async (userId, mobileNumber, transactionHash) => {
    try {
      const response = await axios.post(
        API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.BLOCKCHAIN.VERIFY_SEND_OTP),
        { userId, mobileNumber, transactionHash },
        API_CONFIG.getAuthConfig()
      );
      return response.data;
    } catch (error) {
      console.error('Error requesting verification OTP:', error);
      throw error.response?.data || error;
    }
  },

  /**
   * Verify blockchain transaction with OTP
   * @param {string} userId - User ID
   * @param {string} transactionHash - Blockchain transaction hash
   * @param {string} otp - OTP code
   * @returns {Promise<Object>} - API response
   */
  verifyTransaction: async (userId, transactionHash, otp) => {
    try {
      const response = await axios.post(
        API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.BLOCKCHAIN.VERIFY_TRANSACTION),
        { userId, transactionHash, otp },
        API_CONFIG.getAuthConfig()
      );
      return response.data;
    } catch (error) {
      console.error('Error verifying transaction:', error);
      throw error.response?.data || error;
    }
  },

  /**
   * Get transaction status
   * @param {string} transactionHash - Blockchain transaction hash
   * @returns {Promise<Object>} - API response
   */
  getTransactionStatus: async (transactionHash) => {
    try {
      const response = await axios.get(
        `${API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.BLOCKCHAIN.TRANSACTION_STATUS)}/${transactionHash}`,
        API_CONFIG.getAuthConfig()
      );
      return response.data;
    } catch (error) {
      console.error('Error getting transaction status:', error);
      throw error.response?.data || error;
    }
  },

  /**
   * Enhanced transaction verification with detailed information
   * @param {string} transactionHash - Blockchain transaction hash
   * @returns {Promise<Object>} - Enhanced verification result
   */
  verifyTransactionDetails: async (transactionHash) => {
    if (!transactionHash) {
      return {
        success: false,
        error: 'Transaction hash is required'
      };
    }

    // Check cache first
    const cacheKey = `verify_${transactionHash}`;
    if (blockchainVerificationService.verificationCache.has(cacheKey)) {
      const cached = blockchainVerificationService.verificationCache.get(cacheKey);
      if (Date.now() - cached.timestamp < 5 * 60 * 1000) { // 5 minutes cache
        return cached.result;
      }
    }

    try {
      console.log(`🔗 Verifying blockchain transaction details: ${transactionHash}`);
      
      // In development mode, simulate detailed verification
      if (blockchainVerificationService.isDevelopmentMode) {
        const mockResult = blockchainVerificationService.simulateDetailedVerification(transactionHash);
        
        // Cache the result
        blockchainVerificationService.verificationCache.set(cacheKey, {
          result: mockResult,
          timestamp: Date.now()
        });
        
        return mockResult;
      }

      // Get basic transaction status from backend
      const statusResponse = await blockchainVerificationService.getTransactionStatus(transactionHash);
      
      if (!statusResponse.success) {
        throw new Error(statusResponse.message || 'Transaction not found');
      }

      const enhancedResult = {
        success: true,
        transactionHash: transactionHash,
        ...statusResponse.data,
        explorerUrl: `${blockchainVerificationService.networkConfig.explorerUrl}/tx/${transactionHash}`,
        network: blockchainVerificationService.networkConfig.name,
        formattedDetails: blockchainVerificationService.formatTransactionDetails(statusResponse.data)
      };

      // Cache the result
      blockchainVerificationService.verificationCache.set(cacheKey, {
        result: enhancedResult,
        timestamp: Date.now()
      });

      return enhancedResult;
    } catch (error) {
      console.error('Enhanced blockchain verification error:', error);
      return {
        success: false,
        error: error.message,
        transactionHash: transactionHash
      };
    }
  },

  /**
   * Simulate detailed verification for development
   * @param {string} transactionHash - Transaction hash
   * @returns {Object} - Mock verification result
   */
  simulateDetailedVerification: (transactionHash) => {
    const mockResult = {
      success: true,
      transactionHash: transactionHash,
      blockNumber: Math.floor(Math.random() * 1000000) + 500000,
      blockHash: blockchainVerificationService.generateMockHash('block'),
      confirmations: Math.floor(Math.random() * 20) + 6,
      timestamp: Date.now() - Math.floor(Math.random() * 300000),
      gasUsed: Math.floor(Math.random() * 50000) + 21000,
      gasPrice: '0.000000020',
      status: 'confirmed',
      network: blockchainVerificationService.networkConfig.name,
      explorerUrl: `${blockchainVerificationService.networkConfig.explorerUrl}/tx/${transactionHash}`,
      voteData: {
        encrypted: true,
        voterHash: blockchainVerificationService.generateMockHash('voter'),
        electionHash: blockchainVerificationService.generateMockHash('election'),
        candidateHash: blockchainVerificationService.generateMockHash('candidate'),
        timestamp: Date.now(),
        securityLevel: 'HIGH'
      },
      formattedDetails: null // Will be set below
    };

    mockResult.formattedDetails = blockchainVerificationService.formatTransactionDetails(mockResult);
    console.log('🔧 Development: Simulated detailed blockchain verification:', mockResult);
    return mockResult;
  },

  /**
   * Format transaction details for display
   * @param {Object} transactionData - Raw transaction data
   * @returns {Object} - Formatted details
   */
  formatTransactionDetails: (transactionData) => {
    if (!transactionData) {
      return { error: true, message: 'No transaction data available' };
    }

    const statusInfo = blockchainVerificationService.getTransactionStatusInfo(transactionData);
    
    return {
      transactionHash: transactionData.transactionHash,
      shortHash: transactionData.transactionHash ? 
        `${transactionData.transactionHash.slice(0, 10)}...${transactionData.transactionHash.slice(-8)}` : 'N/A',
      blockNumber: transactionData.blockNumber,
      confirmations: transactionData.confirmations || 0,
      timestamp: transactionData.timestamp ? new Date(transactionData.timestamp).toLocaleString() : 'Unknown',
      status: statusInfo.status,
      statusMessage: statusInfo.message,
      statusColor: statusInfo.color,
      explorerUrl: transactionData.explorerUrl,
      network: transactionData.network || blockchainVerificationService.networkConfig.name,
      gasUsed: transactionData.gasUsed,
      gasPrice: transactionData.gasPrice
    };
  },

  /**
   * Get transaction status information
   * @param {Object} transactionData - Transaction data
   * @returns {Object} - Status information
   */
  getTransactionStatusInfo: (transactionData) => {
    if (transactionData.status === 'failed') {
      return {
        status: 'failed',
        message: 'Transaction failed on blockchain',
        color: 'red'
      };
    }

    const confirmations = transactionData.confirmations || 0;
    const requiredConfirmations = blockchainVerificationService.networkConfig.confirmationBlocks;

    if (confirmations === 0) {
      return {
        status: 'pending',
        message: 'Transaction pending confirmation',
        color: 'yellow'
      };
    }

    if (confirmations < requiredConfirmations) {
      return {
        status: 'confirming',
        message: `${confirmations}/${requiredConfirmations} confirmations`,
        color: 'blue'
      };
    }

    return {
      status: 'confirmed',
      message: `Confirmed with ${confirmations} confirmations`,
      color: 'green'
    };
  },

  /**
   * Generate a mock hash for development
   * @param {string} type - Hash type
   * @returns {string} - Mock hash
   */
  generateMockHash: (type = 'transaction') => {
    const chars = '0123456789abcdef';
    let hash = '0x';
    
    for (let i = 0; i < 64; i++) {
      hash += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    return hash;
  },

  /**
   * Validate transaction hash format
   * @param {string} hash - Transaction hash
   * @returns {boolean} - Is valid
   */
  isValidTransactionHash: (hash) => {
    if (typeof hash !== 'string') return false;
    const hexRegex = /^0x[a-fA-F0-9]{64}$/;
    return hexRegex.test(hash);
  },

  /**
   * Clear verification cache
   */
  clearCache: () => {
    blockchainVerificationService.verificationCache.clear();
    console.log('🔗 Blockchain verification cache cleared');
  }
};

export default blockchainVerificationService;
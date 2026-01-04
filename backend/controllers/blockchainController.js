/**
 * Blockchain Controller
 * Handles blockchain-related API endpoints
 */

const blockchainService = require('../blockchain/blockchainService');

// Utility function to handle BigInt serialization
const sanitizeForJSON = (obj) => {
  return JSON.parse(JSON.stringify(obj, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
  ));
};
/**
 * Initialize blockchain connection
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const initBlockchain = async (req, res) => {
  try {
    console.log('🔗 Manually initializing blockchain connection...');
    const success = await blockchainService.initBlockchain();
    
    if (!success) {
      console.error('❌ Blockchain initialization failed');
      return res.status(500).json({
        success: false,
        message: 'Failed to initialize blockchain connection. Please ensure Ganache is running on port 8545 and contracts are deployed.'
      });
    }
    
    console.log('✅ Blockchain connection initialized successfully');
    return res.status(200).json({
      success: true,
      message: 'Blockchain connection initialized successfully'
    });
  } catch (error) {
    console.error('❌ Error initializing blockchain connection:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during blockchain initialization',
      error: error.message,
      details: 'Please ensure Ganache is running and contracts are deployed'
    });
  }
};

/**
 * Cast a vote on the blockchain
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const castVote = async (req, res) => {
  try {
    const { voterId, candidateId, electionId } = req.body;
    
    if (!voterId || !candidateId || !electionId) {
      return res.status(400).json({
        success: false,
        message: 'Voter ID, candidate ID, and election ID are required'
      });
    }
    
    // Cast vote on blockchain
    const result = await blockchainService.castVote(voterId, candidateId, electionId);
    
    return res.status(200).json({
      success: true,
      message: 'Vote cast successfully on blockchain',
      transactionData: result
    });
  } catch (error) {
    console.error('Error casting vote on blockchain:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Create a new election on the blockchain
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const createElection = async (req, res) => {
  try {
    const { name, description, startTime, endTime } = req.body;
    
    if (!name || !description || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'Name, description, start time, and end time are required'
      });
    }
    
    // Create election on blockchain
    const result = await blockchainService.createElection(
      name,
      description,
      startTime,
      endTime
    );
    
    return res.status(200).json({
      success: true,
      message: 'Election created successfully on blockchain',
      electionData: sanitizeForJSON(result)
    });
  } catch (error) {
    console.error('Error creating election on blockchain:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Add a candidate to an election on the blockchain
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const addCandidate = async (req, res) => {
  try {
    const { electionId, name, details, photoHash } = req.body;
    
    if (!electionId || !name || !details) {
      return res.status(400).json({
        success: false,
        message: 'Election ID, name, and details are required'
      });
    }
    
    // Add candidate on blockchain
    const result = await blockchainService.addCandidate(
      electionId,
      name,
      details,
      photoHash || ''
    );
    
    return res.status(200).json({
      success: true,
      message: 'Candidate added successfully to blockchain',
      candidateData: sanitizeForJSON(result)
    });
  } catch (error) {
    console.error('Error adding candidate on blockchain:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Get candidates for an election from the blockchain
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getCandidates = async (req, res) => {
  try {
    const { electionId } = req.params;
    
    if (!electionId) {
      return res.status(400).json({
        success: false,
        message: 'Election ID is required'
      });
    }
    
    // Get candidates from blockchain
    const candidateIds = await blockchainService.getCandidates(electionId);
    
    return res.status(200).json({
      success: true,
      candidateIds
    });
  } catch (error) {
    console.error('Error getting candidates from blockchain:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Get election results from blockchain
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getElectionResults = async (req, res) => {
  try {
    const { electionId } = req.params;
    
    if (!electionId) {
      return res.status(400).json({
        success: false,
        message: 'Election ID is required'
      });
    }
    
    console.log(`📊 Getting election results from blockchain for election ${electionId}`);
    
    // Get results from blockchain service
    const results = await blockchainService.getElectionResults(electionId);
    
    return res.status(200).json({
      success: true,
      message: 'Election results retrieved successfully from blockchain',
      data: sanitizeForJSON(results)
    });
  } catch (error) {
    console.error('Error getting election results from blockchain:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Check blockchain connection status
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const checkConnection = async (req, res) => {
  try {
    const status = await blockchainService.checkConnection();
    
    return res.status(200).json({
      success: true,
      message: 'Blockchain connection status retrieved',
      status: status
    });
  } catch (error) {
    console.error('Error checking blockchain connection:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

module.exports = {
  initBlockchain,
  castVote,
  createElection,
  addCandidate,
  getCandidates,
  getElectionResults,
  checkConnection
};

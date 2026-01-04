const express = require('express');
const router = express.Router();
const blockchainController = require('../controllers/blockchainController');
const resultSyncService = require('../services/resultSyncService');
const blockchainService = require('../blockchain/blockchainService');
const blockchainVerificationController = require('../controllers/blockchainVerificationController');
const { verifyBlockchainConnection, verifyTransactionExists } = require('../middleware/blockchainVerificationMiddleware');

// Check blockchain connection status
router.get('/status', async (req, res) => {
  try {
    const status = await blockchainService.checkConnection();
    return res.status(200).json({
      success: true,
      blockchain: status
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error checking blockchain status',
      error: error.message
    });
  }
});

// Initialize blockchain connection
router.post('/init', async (req, res) => {
  try {
    const success = await blockchainService.initBlockchain();
    return res.status(200).json({
      success,
      message: success ? 'Blockchain initialized successfully' : 'Failed to initialize blockchain'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error initializing blockchain',
      error: error.message
    });
  }
});

// Cast a vote
router.post('/cast-vote', blockchainController.castVote);

// Create a new election on the blockchain
router.post('/create-election', blockchainController.createElection);

// Add a candidate to an election on the blockchain
router.post('/add-candidate', blockchainController.addCandidate);

// Get candidates for an election from the blockchain
router.get('/candidates/:electionId', blockchainController.getCandidates);

// Get election results from the blockchain
router.get('/election/:electionId/results', blockchainController.getElectionResults);

// Check blockchain connection (additional endpoint)
router.get('/connection', blockchainController.checkConnection);

// Blockchain verification routes
// Send OTP for blockchain transaction verification
router.post('/verify/send-otp', verifyBlockchainConnection, blockchainVerificationController.sendVerificationOTP);

// Verify blockchain transaction with OTP
router.post('/verify/transaction', verifyBlockchainConnection, blockchainVerificationController.verifyTransaction);

// Get transaction status
router.get('/transaction/:transactionHash', verifyBlockchainConnection, verifyTransactionExists, blockchainVerificationController.getTransactionStatus);

// Result synchronization endpoints
// Synchronize specific election results
router.post('/sync/:electionId', async (req, res) => {
  try {
    const { electionId } = req.params;
    const result = await resultSyncService.syncElectionResults(electionId);
    
    return res.status(200).json({
      success: true,
      message: 'Result synchronization completed',
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error synchronizing results',
      error: error.message
    });
  }
});

// Synchronize all elections
router.post('/sync-all', async (req, res) => {
  try {
    const result = await resultSyncService.syncAllElections();
    
    return res.status(200).json({
      success: true,
      message: 'Batch synchronization completed',
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error synchronizing all elections',
      error: error.message
    });
  }
});

// Get synchronization status
router.get('/sync-status/:electionId', async (req, res) => {
  try {
    const { electionId } = req.params;
    const status = await resultSyncService.getSyncStatus(electionId);
    
    return res.status(200).json({
      success: true,
      message: 'Synchronization status retrieved',
      data: status
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error getting synchronization status',
      error: error.message
    });
  }
});

module.exports = router;

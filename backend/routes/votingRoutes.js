const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const votingController = require('../controllers/votingController');

// Start a new voting session
router.post('/start-session', authenticateToken, votingController.startVotingSession);

// Validate voting session
router.get('/validate-session/:sessionId', authenticateToken, votingController.validateVotingSession);

// Submit vote
router.post('/submit-vote', authenticateToken, votingController.submitVote);

// End voting session
router.post('/end-session/:sessionId', authenticateToken, votingController.endVotingSession);

// Get remaining time for voting session
router.get('/session-remaining-time/:sessionId', votingController.getSessionRemainingTime);

// Get vote count for a candidate
router.get('/vote-count/:candidateId/:electionId', votingController.getVoteCount);

// Get election results
router.get('/results/:electionId', votingController.getElectionResults);

// Check voting status for a user
router.get('/status/:electionId', authenticateToken, votingController.checkVotingStatus);

// Get voting statistics
router.get('/statistics/:electionId', votingController.getVotingStatistics);

module.exports = router;

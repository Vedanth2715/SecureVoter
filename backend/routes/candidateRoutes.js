const express = require('express');
const router = express.Router();
const candidateController = require('../controllers/candidateController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');
// Get all candidates (admin only)
router.get('/', authenticateToken, requireAdmin, candidateController.getAllCandidates);

// Get candidate statistics (admin only)
router.get('/stats/summary', authenticateToken, requireAdmin, candidateController.getCandidateStats);

// Add a candidate to an election (admin only)
router.post('/', authenticateToken, requireAdmin, candidateController.addCandidate);

// Get all candidates for an election
router.get('/election/:electionId', authenticateToken, requireAdmin, candidateController.getCandidatesByElection);

// Get candidate by ID
router.get('/:id', authenticateToken, requireAdmin, candidateController.getCandidateById);

// Update candidate
router.put('/:id', authenticateToken, requireAdmin, candidateController.updateCandidate);

// Update candidate status (admin only)
router.put('/:id/status', authenticateToken, requireAdmin, candidateController.updateCandidateStatus);

// Delete candidate (admin only)
router.delete('/:id', authenticateToken, requireAdmin, candidateController.deleteCandidate);

// Bulk operations (admin only)
router.post('/bulk', authenticateToken, requireAdmin, candidateController.bulkOperations);

module.exports = router;

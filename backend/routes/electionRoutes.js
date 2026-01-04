const express = require('express');
const router = express.Router();
const electionController = require('../controllers/electionController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');
const { updateElectionStatuses } = require('../middleware/electionStatusMiddleware');

// Get active elections (public endpoint for voters)
router.get('/active', authenticateToken, updateElectionStatuses, async (req, res) => {
  try {
    const Election = require('../models/Election');
    const currentDate = new Date();
    
    // Find elections that are currently active
    const activeElections = await Election.find({
      status: 'active',
      startTime: { $lte: currentDate },
      endTime: { $gte: currentDate }
    }).select('name description startTime endTime status');
    
    res.status(200).json({
      success: true,
      elections: activeElections || [],
      count: activeElections?.length || 0
    });
  } catch (error) {
    console.error('Error fetching active elections:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Create a new election
router.post('/', authenticateToken, requireAdmin, electionController.createElection);

// Get all elections
router.get('/', authenticateToken, requireAdmin, updateElectionStatuses, electionController.getAllElections);

// Get election by ID
router.get('/:id', authenticateToken, requireAdmin, electionController.getElectionById);

// Update election
router.put('/:id', authenticateToken, requireAdmin, electionController.updateElection);

// Delete election
router.delete('/:id', authenticateToken, requireAdmin, electionController.deleteElection);

// Get election statistics
router.get('/:id/stats', authenticateToken, requireAdmin, electionController.getElectionStats);

// Toggle election pause state
router.post('/:id/pause-toggle', authenticateToken, requireAdmin, electionController.togglePauseElection);

module.exports = router;

const express = require('express');
const router = express.Router();
const voterController = require('../controllers/voterController');

// Register a new voter
router.post('/register', voterController.registerVoter);

// Get all voters
router.get('/', voterController.getAllVoters);

// Get voter by ID
router.get('/:id', voterController.getVoterById);

// Update voter status (approve/reject)
router.put('/:id/status', voterController.updateVoterStatus);

// Delete voter
router.delete('/:id', voterController.deleteVoter);

module.exports = router;
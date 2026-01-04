/**
 * Election Controller
 * Handles election management for admin interface
 */

const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const blockchainService = require('../blockchain/blockchainService');
const blockchainElectionService = require('../services/blockchainElectionService');

/**
 * Create a new election
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const createElection = async (req, res) => {
  try {
    const { name, description, startTime, endTime } = req.body;
    
    console.log('📝 Creating election with data:', {
      name,
      description: description?.substring(0, 50) + '...',
      startTime,
      endTime
    });
    
    // Validate required fields
    if (!name || !description || !startTime || !endTime) {
      console.log('❌ Missing required fields');
      return res.status(400).json({
        success: false,
        message: 'Name, description, start time, and end time are required',
        error: 'MISSING_REQUIRED_FIELDS'
      });
    }
    
    // Parse and validate dates
    let parsedStartTime, parsedEndTime;
    try {
      parsedStartTime = new Date(startTime);
      parsedEndTime = new Date(endTime);
      
      // Check if dates are valid
      if (isNaN(parsedStartTime.getTime()) || isNaN(parsedEndTime.getTime())) {
        throw new Error('Invalid date format');
      }
      
      console.log('📅 Parsed dates:', {
        start: parsedStartTime.toISOString(),
        end: parsedEndTime.toISOString(),
        startBeforeEnd: parsedStartTime < parsedEndTime,
        timeDiff: (parsedEndTime - parsedStartTime) / 1000 / 60 + ' minutes'
      });
      
    } catch (dateError) {
      console.log('❌ Date parsing failed:', dateError.message);
      return res.status(400).json({
        success: false,
        message: 'Invalid date format provided',
        error: 'INVALID_DATE_FORMAT',
        details: dateError.message
      });
    }
    
    // Validate date logic
    if (parsedStartTime >= parsedEndTime) {
      console.log('❌ End time must be after start time');
      return res.status(400).json({
        success: false,
        message: 'End time must be after start time',
        error: 'INVALID_DATE_RANGE',
        details: {
          startTime: parsedStartTime.toISOString(),
          endTime: parsedEndTime.toISOString(),
          suggestion: 'Please ensure the end time is at least a few minutes after the start time'
        }
      });
    }
    
    // Create election with automatic blockchain integration
    console.log('🏢 Creating blockchain-enabled election...');
    const election = await blockchainElectionService.createBlockchainEnabledElection({
      name,
      description,
      startTime: parsedStartTime,
      endTime: parsedEndTime,
      createdBy: req.user.id // Admin ID from authentication middleware
    }, true); // Enable blockchain by default
    
    const blockchainData = election.blockchainEnabled ? {
      electionId: election.blockchainElectionId,
      enabled: true
    } : null;
    
    const blockchainError = election.blockchainEnabled ? null : 'Blockchain not available';
    
    console.log('✅ Election creation completed:', {
      id: election._id,
      name: election.name,
      blockchainEnabled: election.blockchainEnabled,
      blockchainElectionId: election.blockchainElectionId
    });
    
    // Return comprehensive response
    const responseData = {
      success: true,
      message: blockchainData ? 
        'Election created successfully with blockchain integration' : 
        'Election created in database (blockchain integration failed)',
      data: {
        election: election,
        blockchainIntegration: {
          enabled: true,
          success: blockchainData !== null,
          error: blockchainError,
          data: blockchainData
        }
      }
    };
    
    return res.status(201).json(responseData);
  } catch (error) {
    console.error('Error creating election:', error);
    
    // Handle Mongoose validation errors specifically
    if (error.name === 'ValidationError') {
      const validationErrors = {};
      Object.keys(error.errors).forEach(key => {
        validationErrors[key] = error.errors[key].message;
      });
      
      console.log('❌ Validation error details:', validationErrors);
      
      return res.status(400).json({
        success: false,
        message: 'Election validation failed',
        error: 'VALIDATION_ERROR',
        details: validationErrors,
        suggestion: 'Please check your input data and ensure all fields are properly formatted'
      });
    }
    
    // Handle other specific errors
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Election with this name already exists',
        error: 'DUPLICATE_ELECTION'
      });
    }
    
    // Generic server error
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get all elections
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getAllElections = async (req, res) => {
  try {
    const elections = await Election.find().sort({ createdAt: -1 });
    const currentTime = new Date();
    
    // Add computed status information to each election
    const electionsWithStatus = elections.map(election => {
      const electionObj = election.toObject();
      return {
        ...electionObj,
        isCurrentlyActive: election.isCurrentlyActive,
        computedStatus: election.computedStatus,
        timeUntilStart: election.startTime > currentTime ? election.startTime - currentTime : null,
        timeUntilEnd: election.endTime > currentTime ? election.endTime - currentTime : null,
        hasEnded: election.endTime < currentTime
      };
    });
    
    // Count actually active elections (not just marked as active)
    const actuallyActiveCount = electionsWithStatus.filter(e => e.isCurrentlyActive).length;
    
    return res.status(200).json({
      success: true,
      count: elections.length,
      activeCount: actuallyActiveCount,
      elections: electionsWithStatus
    });
  } catch (error) {
    console.error('Error getting elections:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get election by ID
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getElectionById = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Get candidates for this election
    const candidates = await Candidate.find({ electionId: election._id });
    
    return res.status(200).json({
      success: true,
      election,
      candidates
    });
  } catch (error) {
    console.error('Error getting election:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Update election
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const updateElection = async (req, res) => {
  try {
    const { name, description, startTime, endTime, active, status } = req.body;
    
    const election = await Election.findById(req.params.id);
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    console.log('Updating election:', req.params.id, 'with data:', req.body);
    
    // Update fields if provided
    if (name) election.name = name;
    if (description) election.description = description;
    if (startTime) election.startTime = new Date(startTime);
    if (endTime) election.endTime = new Date(endTime);
    if (active !== undefined) election.active = active;
    if (status) election.status = status;
    
    await election.save();
    
    // Update election status on blockchain if active status changed
    if (active !== undefined && election.blockchainElectionId) {
      try {
        await blockchainService.setElectionStatus(
          election.blockchainElectionId,
          active
        );
      } catch (blockchainError) {
        console.error('Error updating election status on blockchain:', blockchainError);
      }
    }
    
    return res.status(200).json({
      success: true,
      message: 'Election updated successfully',
      election
    });
  } catch (error) {
    console.error('Error updating election:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Delete election
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const deleteElection = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Check if election has candidates
    const candidateCount = await Candidate.countDocuments({ electionId: election._id });
    
    if (candidateCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete election with candidates. Remove candidates first.'
      });
    }
    
    // Deactivate on blockchain first if possible
    if (election.blockchainElectionId) {
      try {
        await blockchainService.setElectionStatus(
          election.blockchainElectionId,
          false
        );
      } catch (blockchainError) {
        console.error('Error deactivating election on blockchain:', blockchainError);
      }
    }
    
    await Election.findByIdAndDelete(req.params.id);
    
    return res.status(200).json({
      success: true,
      message: 'Election deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting election:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get election statistics
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getElectionStats = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Get candidate count
    const candidateCount = await Candidate.countDocuments({ electionId: election._id });
    
    // Get total votes (this would need actual vote counting logic)
    const totalVotes = 0; // Placeholder - implement actual vote counting
    
    return res.status(200).json({
      success: true,
      stats: {
        candidateCount,
        totalVotes,
        startTime: election.startTime,
        endTime: election.endTime,
        active: election.active,
        isPaused: election.isPaused || false
      }
    });
  } catch (error) {
    console.error('Error getting election stats:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Toggle election pause state
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const togglePauseElection = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Toggle pause state
    election.isPaused = !election.isPaused;
    await election.save();
    
    return res.status(200).json({
      success: true,
      message: `Election ${election.isPaused ? 'paused' : 'resumed'} successfully`,
      isPaused: election.isPaused
    });
  } catch (error) {
    console.error('Error toggling election pause state:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  createElection,
  getAllElections,
  getElectionById,
  updateElection,
  deleteElection,
  getElectionStats,
  togglePauseElection
};

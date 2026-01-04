/**
 * Enhanced Candidate Controller
 * Comprehensive candidate management with photo upload, party affiliation, and election roles
 */

const Candidate = require('../models/Candidate');
const Election = require('../models/Election');
const Admin = require('../models/Admin');
const blockchainElectionService = require('../services/blockchainElectionService');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { body, validationResult, param } = require('express-validator');

/**
 * Add a comprehensive candidate with photo upload
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
// Configure multer for photo uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads/candidates');
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `candidate-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Helper function to delete uploaded file
const deleteFile = async (filePath) => {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    console.error('Error deleting file:', error);
  }
};

/**
 * Get all candidates with pagination and filtering
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getAllCandidates = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;
    
    // Build filter query
    const filter = {};
    if (req.query.election) {
      filter.election = req.query.election;
    }
    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.electionRole) {
      filter.electionRole = req.query.electionRole;
    }
    
    const candidates = await Candidate.find(filter)
      .populate('election', 'name startDate endDate status')
      .populate('createdBy', 'username email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    
    const total = await Candidate.countDocuments(filter);
    
    res.json({
      success: true,
      candidates,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    console.error('Error fetching candidates:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch candidates'
    });
  }
};

const addCandidate = [upload.single('photo'), async (req, res) => {
  try {
    const {
      name,
      fullName,
      email,
      phone,
      dateOfBirth,
      gender,
      address,
      election,
      electionRole,
      candidateNumber,
      symbol,
      campaignSlogan,
      campaignDescription
    } = req.body;

    // Parse party data if it's a string
    let partyData = req.body.party;
    if (typeof partyData === 'string') {
      try {
        partyData = JSON.parse(partyData);
      } catch (e) {
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(400).json({
          success: false,
          message: 'Invalid party data format'
        });
      }
    }

    // Validate required fields
    if (!name || !fullName || !email || !phone || !election || !electionRole || !candidateNumber) {
      if (req.file) {
        await deleteFile(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // Check if election exists
    const electionDoc = await Election.findById(election);
    if (!electionDoc) {
      if (req.file) {
        await deleteFile(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }

    // Check if candidate number is unique
    const existingCandidate = await Candidate.findOne({ 
      candidateNumber, 
      election 
    });
    if (existingCandidate) {
      if (req.file) {
        await deleteFile(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Candidate number already exists for this election'
      });
    }

    // Check for duplicate email
    const existingEmail = await Candidate.findOne({ email });
    if (existingEmail) {
      if (req.file) {
        await deleteFile(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Email address already registered for another candidate'
      });
    }

    // Prepare candidate data
    const candidateData = {
      name,
      fullName,
      email,
      phone,
      dateOfBirth: dateOfBirth || undefined,
      gender: gender || undefined,
      address: address || undefined,
      election,
      electionRole,
      candidateNumber,
      symbol: symbol || undefined,
      party: partyData,
      campaignSlogan: campaignSlogan || undefined,
      campaignDescription: campaignDescription || undefined,
      status: 'pending',
      createdBy: req.user.id
    };

    // Add photo URL if file was uploaded
    if (req.file) {
      candidateData.photoUrl = `/uploads/candidates/${req.file.filename}`;
      candidateData.photoPath = req.file.path;
    }

    // Parse arrays if provided
    if (req.body.education) {
      try {
        candidateData.education = typeof req.body.education === 'string' 
          ? JSON.parse(req.body.education) 
          : req.body.education;
      } catch (e) {
        candidateData.education = [];
      }
    }

    if (req.body.experience) {
      try {
        candidateData.experience = typeof req.body.experience === 'string'
          ? JSON.parse(req.body.experience)
          : req.body.experience;
      } catch (e) {
        candidateData.experience = [];
      }
    }

    // Create candidate with automatic blockchain integration
    console.log('👤 Creating blockchain-enabled candidate...');
    const candidate = await blockchainElectionService.addBlockchainEnabledCandidate(election, candidateData);
    
    // Populate election data for response
    await candidate.populate('election', 'name startDate endDate status');
    
    console.log(`New candidate registered: ${candidate.name} for ${electionDoc.name}`, {
      blockchainEnabled: candidate.blockchainEnabled,
      blockchainCandidateId: candidate.blockchainCandidateId
    });
    
    return res.status(201).json({
      success: true,
      message: candidate.blockchainEnabled ? 
        'Candidate registered successfully with blockchain integration' :
        'Candidate registered successfully (blockchain integration failed)',
      candidate,
      blockchainIntegration: {
        enabled: candidate.blockchainEnabled,
        candidateId: candidate.blockchainCandidateId
      }
    });
  } catch (error) {
    // Delete uploaded file if candidate creation fails
    if (req.file) {
      await deleteFile(req.file.path);
    }
    
    console.error('Error adding candidate:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to register candidate'
    });
  }
}];

/**
 * Get all candidates for an election
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getCandidatesByElection = async (req, res) => {
  try {
    const { electionId } = req.params;

    const candidates = await Candidate.find({ election: electionId })
      .populate('election', 'name startTime endTime')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: candidates.length,
      candidates
    });
  } catch (error) {
    console.error('Error getting candidates:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get candidate by ID
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getCandidateById = async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id)
      .populate('election', 'name startTime endTime')
      .populate('createdBy', 'name email');

    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    return res.status(200).json({
      success: true,
      candidate
    });
  } catch (error) {
    console.error('Error getting candidate:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Update candidate with photo upload support
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const updateCandidate = [upload.single('photo'), async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      if (req.file) {
        await deleteFile(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    // Parse party data if it's a string
    let partyData = req.body.party;
    if (partyData && typeof partyData === 'string') {
      try {
        partyData = JSON.parse(partyData);
      } catch (e) {
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(400).json({
          success: false,
          message: 'Invalid party data format'
        });
      }
    }

    // Check if election exists if being updated
    if (req.body.election) {
      const election = await Election.findById(req.body.election);
      if (!election) {
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(404).json({
          success: false,
          message: 'Election not found'
        });
      }
    }

    // Check for duplicate candidate number (excluding current candidate)
    if (req.body.candidateNumber || req.body.election) {
      const candidateNumber = req.body.candidateNumber || candidate.candidateNumber;
      const electionId = req.body.election || candidate.election;
      
      const existingCandidate = await Candidate.findOne({
        _id: { $ne: req.params.id },
        election: electionId,
        candidateNumber: candidateNumber
      });
      
      if (existingCandidate) {
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(400).json({
          success: false,
          message: `Candidate number ${candidateNumber} already exists in this election`
        });
      }
    }

    // Check for duplicate email (excluding current candidate)
    if (req.body.email) {
      const existingEmail = await Candidate.findOne({ 
        _id: { $ne: req.params.id },
        email: req.body.email 
      });
      if (existingEmail) {
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(400).json({
          success: false,
          message: 'Email address already registered for another candidate'
        });
      }
    }

    // Prepare update data
    const updateData = {
      ...req.body,
      updatedBy: req.user.id,
      updatedAt: new Date()
    };

    if (partyData) {
      updateData.party = partyData;
    }

    // Handle photo update
    if (req.file) {
      // Delete old photo if it exists
      if (candidate.photoPath) {
        await deleteFile(candidate.photoPath);
      }
      updateData.photoUrl = `/uploads/candidates/${req.file.filename}`;
      updateData.photoPath = req.file.path;
    }

    // Parse arrays if provided
    if (req.body.education) {
      try {
        updateData.education = typeof req.body.education === 'string'
          ? JSON.parse(req.body.education)
          : req.body.education;
      } catch (e) {
        updateData.education = candidate.education;
      }
    }

    if (req.body.experience) {
      try {
        updateData.experience = typeof req.body.experience === 'string'
          ? JSON.parse(req.body.experience)
          : req.body.experience;
      } catch (e) {
        updateData.experience = candidate.experience;
      }
    }

    // Update candidate
    const updatedCandidate = await Candidate.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).populate('election', 'name startDate endDate status');

    console.log(`Candidate updated: ${updatedCandidate.name}`);

    return res.status(200).json({
      success: true,
      message: 'Candidate updated successfully',
      candidate: updatedCandidate
    });
  } catch (error) {
    if (req.file) {
      await deleteFile(req.file.path);
    }
    
    console.error('Error updating candidate:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update candidate'
    });
  }
}];

/**
 * Delete candidate with safety checks
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const deleteCandidate = async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    // Check if candidate can be deleted (e.g., not in an active election)
    const election = await Election.findById(candidate.election);
    if (election && election.status === 'active') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete candidate from an active election'
      });
    }

    // Delete candidate photo if it exists
    if (candidate.photoPath) {
      await deleteFile(candidate.photoPath);
    }

    // Delete candidate
    await Candidate.findByIdAndDelete(req.params.id);

    console.log(`Candidate deleted: ${candidate.name} (ID: ${req.params.id})`);

    return res.status(200).json({
      success: true,
      message: 'Candidate deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting candidate:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete candidate'
    });
  }
};

/**
 * Update candidate status
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const updateCandidateStatus = async (req, res) => {
  try {
    const { status, statusReason } = req.body;
    
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be: pending, approved, or rejected'
      });
    }

    const candidate = await Candidate.findById(req.params.id).populate('election');
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    const updateData = {
      status,
      statusUpdatedBy: req.user.id,
      statusUpdatedAt: new Date(),
      updatedBy: req.user.id,
      updatedAt: new Date()
    };

    if (statusReason) {
      updateData.statusReason = statusReason;
    }

    // If candidate is being approved, add to blockchain
    if (status === 'approved' && candidate.status !== 'approved' && candidate.election.blockchainElectionId) {
      try {
        const blockchainService = require('../blockchain/blockchainService');
        console.log(`🔗 Adding approved candidate ${candidate.name} to blockchain...`);
        
        const blockchainResult = await blockchainService.addCandidate(
          candidate.election.blockchainElectionId,
          candidate.name,
          candidate.campaignDescription || candidate.fullName || candidate.name,
          candidate.photoUrl || ''
        );
        
        if (blockchainResult.success) {
          updateData.blockchainCandidateId = blockchainResult.candidateId;
          console.log(`✅ Candidate ${candidate.name} added to blockchain with ID: ${blockchainResult.candidateId}`);
        } else {
          console.warn(`⚠️ Failed to add candidate ${candidate.name} to blockchain:`, blockchainResult);
        }
      } catch (blockchainError) {
        console.error(`❌ Blockchain error for candidate ${candidate.name}:`, blockchainError.message);
        // Don't fail the status update if blockchain fails
      }
    }

    const updatedCandidate = await Candidate.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    ).populate('election', 'name startDate endDate status blockchainElectionId');

    console.log(`Candidate status updated: ${candidate.name} -> ${status}`);
    if (updateData.blockchainCandidateId) {
      console.log(`Blockchain candidate ID: ${updateData.blockchainCandidateId}`);
    }

    return res.status(200).json({
      success: true,
      message: status === 'approved' && updateData.blockchainCandidateId 
        ? 'Candidate approved and added to blockchain successfully'
        : 'Candidate status updated successfully',
      candidate: updatedCandidate,
      blockchainEnabled: !!updateData.blockchainCandidateId
    });
  } catch (error) {
    console.error('Error updating candidate status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update candidate status'
    });
  }
};

/**
 * Get comprehensive candidate statistics
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getCandidateStats = async (req, res) => {
  try {
    const totalCandidates = await Candidate.countDocuments();
    const approvedCandidates = await Candidate.countDocuments({ status: 'approved' });
    const pendingCandidates = await Candidate.countDocuments({ status: 'pending' });
    const rejectedCandidates = await Candidate.countDocuments({ status: 'rejected' });
    
    // Get candidates by election
    const candidatesByElection = await Candidate.aggregate([
      {
        $group: {
          _id: '$election',
          count: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } }
        }
      },
      {
        $lookup: {
          from: 'elections',
          localField: '_id',
          foreignField: '_id',
          as: 'election'
        }
      },
      {
        $unwind: '$election'
      },
      {
        $project: {
          electionName: '$election.name',
          electionId: '$_id',
          totalCandidates: '$count',
          approved: '$approved',
          pending: '$pending'
        }
      }
    ]);
    
    // Get recent registrations (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const recentRegistrations = await Candidate.countDocuments({
      createdAt: { $gte: sevenDaysAgo }
    });
    
    return res.status(200).json({
      success: true,
      stats: {
        total: totalCandidates,
        approved: approvedCandidates,
        pending: pendingCandidates,
        rejected: rejectedCandidates,
        recentRegistrations,
        byElection: candidatesByElection
      }
    });
  } catch (error) {
    console.error('Error fetching candidate statistics:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch candidate statistics'
    });
  }
};

/**
 * Bulk candidate operations
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const bulkOperations = async (req, res) => {
  try {
    const { operation, data } = req.body;

    if (operation === 'bulk_add') {
      const candidates = await Candidate.insertMany(data);
      return res.status(201).json({
        success: true,
        message: 'Candidates added successfully',
        count: candidates.length
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Invalid operation'
    });
  } catch (error) {
    console.error('Error bulk operations:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  getAllCandidates,
  addCandidate,
  getCandidatesByElection,
  getCandidateById,
  updateCandidate,
  updateCandidateStatus,
  deleteCandidate,
  getCandidateStats,
  bulkOperations
};

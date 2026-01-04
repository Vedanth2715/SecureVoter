const express = require('express');
const router = express.Router();
const Voter = require('../models/Voter');
const Candidate = require('../models/Candidate');
const Election = require('../models/Election');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');
const { updateElectionStatuses } = require('../middleware/electionStatusMiddleware');
const { upload, processCandidatePhoto, handleUploadError } = require('../middleware/uploadMiddleware');
const { 
  upload: voterUpload, 
  processVoterFace, 
  handleVoterUploadError,
  saveBase64Image 
} = require('../middleware/voterUploadMiddleware');
const blockchainService = require('../blockchain/blockchainService');
const axios = require('axios');
const FormData = require('form-data');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

const BIOMETRIC_SERVICE_URL = process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002';

/**
 * Admin Dashboard - Get comprehensive system statistics
 */
router.get('/dashboard', authenticateToken, requireAdmin, updateElectionStatuses, async (req, res) => {
  try {
    const Vote = require('../models/Vote');
    
    const totalCandidates = await Candidate.countDocuments();
    const totalVoters = await Voter.countDocuments();
    
    // Get actually active elections based on current time
    const currentTime = new Date();
    const activeElections = await Election.countDocuments({
      status: 'active',
      startTime: { $lte: currentTime },
      endTime: { $gte: currentTime }
    });
    
    // Get total votes from database
    const totalVotes = await Vote.countDocuments();
    
    // Get blockchain-enabled elections
    const blockchainElections = await Election.countDocuments({
      blockchainElectionId: { $exists: true, $ne: null }
    });
    
    const blockchainStatus = await blockchainService.checkConnection();
    
    // Get recent voting activity (last 24 hours)
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentVotes = await Vote.countDocuments({
      timestamp: { $gte: last24Hours }
    });
    
    // Get blockchain-verified votes
    const blockchainVerifiedVotes = await Vote.countDocuments({
      'blockchain.confirmed': true
    });

    res.json({
      success: true,
      data: {
        totalCandidates: totalCandidates,
        totalVoters: totalVoters,
        activeElections: activeElections,
        totalVotes: totalVotes,
        blockchainElections: blockchainElections,
        recentVotes: recentVotes,
        blockchainVerifiedVotes: blockchainVerifiedVotes,
        blockchainStatus: blockchainStatus.connected ? 'Active' : 'Inactive',
        blockchainDetails: {
          connected: blockchainStatus.connected,
          networkId: blockchainStatus.networkId,
          blockNumber: blockchainStatus.blockNumber,
          contractAddress: blockchainStatus.contractAddress
        }
      }
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard data',
      error: error.message
    });
  }
});

/**
 * Complete voter registration by admin
 * This endpoint handles the complete voter registration including face registration
 */
router.post('/voters/register-complete', authenticateToken, requireAdmin, async (req, res) => {
  try {
    console.log('🏛️ Admin registering new voter...');
    
    const {
      name, email, phone, address, dateOfBirth, idNumber, idType,
      gender, occupation, emergencyContact, emergencyPhone,
      status, faceRegistered, registeredBy, registrationDate,
      tempVoterId, faceQualityMetrics
    } = req.body;

    // Validate required fields
    const requiredFields = ['name', 'email', 'phone', 'address', 'dateOfBirth', 'idNumber', 'gender'];
    const missingFields = requiredFields.filter(field => !req.body[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate email format
    const emailRegex = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format'
      });
    }
    
    // Validate phone number format
    const phoneRegex = /^\+?[0-9]{10,15}$/;
    if (!phoneRegex.test(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number format'
      });
    }

    // Check if voter already exists with same email or ID
    const existingVoter = await Voter.findOne({
      $or: [
        { email: email.toLowerCase() },
        { idNumber: idNumber }
      ]
    });

    if (existingVoter) {
      return res.status(400).json({
        success: false,
        message: 'Voter already exists with this email or ID number'
      });
    }

    // Create new voter
    const voterData = {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      phone: phone.trim(),
      address: address.trim(),
      dateOfBirth: new Date(dateOfBirth),
      idNumber: idNumber.trim(),
      idType: idType || 'aadhaar',
      gender: gender.toLowerCase(),
      occupation: occupation?.trim() || '',
      emergencyContact: emergencyContact?.trim() || '',
      emergencyPhone: emergencyPhone?.trim() || '',
      status: status || 'approved', // Admin can directly approve
      faceRegistered: faceRegistered || false,
      registeredBy: 'admin',
      registrationDate: new Date(registrationDate || Date.now()),
      tempVoterId: tempVoterId || undefined,
      faceQualityMetrics: faceQualityMetrics || {},
      createdBy: req.user.id, // Admin who created this voter
      approvedBy: req.user.id, // Same admin approves
      approvedAt: new Date()
    };

    const newVoter = new Voter(voterData);
    await newVoter.save();

    console.log(`✅ Voter registered successfully: ${newVoter._id}`);

    // Return success response
    res.status(201).json({
      success: true,
      message: 'Voter registered successfully',
      data: {
        voterId: newVoter._id,
        name: newVoter.name,
        email: newVoter.email,
        phone: newVoter.phone,
        status: newVoter.status,
        faceRegistered: newVoter.faceRegistered,
        registrationDate: newVoter.registrationDate
      }
    });

  } catch (error) {
    console.error('❌ Admin voter registration error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors
      });
    }

    if (error.code === 11000) {
      // Duplicate key error
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        success: false,
        message: `A voter with this ${field} already exists in the system`
      });
    }

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid data format provided',
        error: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error during voter registration',
      error: error.message
    });
  }
});

/**
 * Get all voters (admin only)
 */
router.get('/voters', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;
    
    const query = {};
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { idNumber: { $regex: search, $options: 'i' } }
      ];
    }

    const voters = await Voter.find(query)
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Voter.countDocuments(query);

    res.json({
      success: true,
      data: voters,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching voters:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching voters',
      error: error.message
    });
  }
});

/**
 * Get voter by ID (admin only)
 */
router.get('/voters/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const voter = await Voter.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email');

    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }

    res.json({
      success: true,
      data: voter
    });

  } catch (error) {
    console.error('Error fetching voter:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching voter',
      error: error.message
    });
  }
});

/**
 * Update voter status (approve/reject)
 */
router.patch('/voters/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status, reason } = req.body;
    
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be approved or rejected'
      });
    }

    const voter = await Voter.findById(req.params.id);
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }

    voter.status = status;
    voter.approvedBy = req.user.id;
    voter.approvedAt = new Date();
    if (reason) voter.rejectionReason = reason;

    await voter.save();

    res.json({
      success: true,
      message: `Voter ${status} successfully`,
      data: voter
    });

  } catch (error) {
    console.error('Error updating voter status:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating voter status',
      error: error.message
    });
  }
});

/**
 * Update voter information (including face registration status)
 */
router.patch('/voters/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { faceRegistered, faceRegistrationDate, ...otherUpdates } = req.body;
    
    const voter = await Voter.findById(req.params.id);
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }

    // Update voter with provided fields
    Object.assign(voter, otherUpdates);
    
    // Handle face registration specific updates
    if (faceRegistered !== undefined) {
      voter.faceRegistered = faceRegistered;
      if (faceRegistered && !voter.faceRegistrationDate) {
        voter.faceRegistrationDate = faceRegistrationDate || new Date();
      }
    }
    
    voter.updatedAt = new Date();
    voter.updatedBy = req.user.id;

    await voter.save();
    
    console.log(`✅ Voter ${voter._id} updated successfully by admin ${req.user.id}`);

    res.json({
      success: true,
      message: 'Voter updated successfully',
      data: {
        voterId: voter._id,
        name: voter.name,
        email: voter.email,
        faceRegistered: voter.faceRegistered,
        faceRegistrationDate: voter.faceRegistrationDate,
        updatedAt: voter.updatedAt
      }
    });

  } catch (error) {
    console.error('❌ Error updating voter:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating voter',
      error: error.message
    });
  }
});


/**
 * Delete voter (admin only)
 */
router.delete('/voters/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const voter = await Voter.findById(req.params.id);
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }

    console.log(`Admin deleting voter: ${voter.name} (ID: ${voter._id})`);
    
    // Delete associated face encoding file if it exists
    if (voter.faceRegistered) {
      const fs = require('fs');
      const path = require('path');
      const faceEncodingPath = path.join(__dirname, '../../face_encodings', `${voter._id}.pkl`);
      
      try {
        if (fs.existsSync(faceEncodingPath)) {
          fs.unlinkSync(faceEncodingPath);
          console.log(`Face encoding file deleted: ${faceEncodingPath}`);
        }
      } catch (fileError) {
        console.warn(`Could not delete face encoding file: ${fileError.message}`);
        // Don't fail the deletion for this
      }
    }

    await Voter.findByIdAndDelete(req.params.id);
    
    console.log(`Voter deleted successfully by admin: ${voter.name}`);

    res.json({
      success: true,
      message: 'Voter and associated biometric data deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting voter:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting voter',
      error: error.message
    });
  }
});

/**
 * Get voter statistics (admin dashboard)
 */
router.get('/stats/voters', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const stats = await Promise.all([
      Voter.countDocuments({ status: 'pending' }),
      Voter.countDocuments({ status: 'approved' }),
      Voter.countDocuments({ status: 'rejected' }),
      Voter.countDocuments(),
      Voter.countDocuments({ faceRegistered: true }),
      Voter.countDocuments({ registeredBy: 'admin' })
    ]);

    res.json({
      success: true,
      data: {
        pending: stats[0],
        approved: stats[1],
        rejected: stats[2],
        total: stats[3],
        withBiometrics: stats[4],
        adminRegistered: stats[5]
      }
    });

  } catch (error) {
    console.error('Error fetching voter stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message
    });
  }
});

/**
 * Enhanced voter registration with file upload support
 * Supports both file upload and base64 image data
 */
router.post('/voters/register-with-image', 
  authenticateToken, 
  requireAdmin, 
  voterUpload.single('faceImage'), 
  processVoterFace, 
  handleVoterUploadError, 
  async (req, res) => {
    try {
      console.log('🏛️ Admin registering voter with image upload...');
      
      const {
        name, email, phone, address, dateOfBirth, idNumber, idType,
        gender, occupation, emergencyContact, emergencyPhone, imageData
      } = req.body;

      // Validate required fields
      const requiredFields = ['name', 'email', 'phone', 'address', 'dateOfBirth', 'idNumber', 'gender'];
      const missingFields = requiredFields.filter(field => !req.body[field]);
      
      if (missingFields.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Missing required fields: ${missingFields.join(', ')}`
        });
      }

      // Check if voter already exists
      const existingVoter = await Voter.findOne({
        $or: [
          { email: email.toLowerCase() },
          { idNumber: idNumber },
          { phone: phone }
        ]
      });

      if (existingVoter) {
        return res.status(400).json({
          success: false,
          message: 'Voter already exists with this email, ID number, or phone'
        });
      }

      // Handle image storage
      let faceImageUrl = null;
      let savedImageFile = null;
      
      try {
        if (req.file) {
          // File was uploaded via multipart/form-data
          faceImageUrl = `/uploads/voters/${req.file.filename}`;
          console.log('Face image uploaded as file:', faceImageUrl);
        } else if (imageData) {
          // Base64 image data provided
          console.log('Processing base64 image data...');
          
          // Create voter first to get ID
          const tempVoter = new Voter({
            name: name.trim(),
            email: email.toLowerCase().trim(),
            phone: phone.trim(),
            address: address.trim(),
            dateOfBirth: new Date(dateOfBirth),
            idNumber: idNumber.trim(),
            idType: idType || 'aadhaar',
            gender: gender.toLowerCase(),
            occupation: occupation?.trim() || '',
            emergencyContact: emergencyContact?.trim() || '',
            emergencyPhone: emergencyPhone?.trim() || '',
            status: 'approved',
            registeredBy: 'admin',
            createdBy: req.user.id,
            approvedBy: req.user.id,
            approvedAt: new Date()
          });
          
          await tempVoter.save();
          
          // Save base64 image as file
          savedImageFile = await saveBase64Image(imageData, tempVoter._id);
          faceImageUrl = savedImageFile.url;
          
          // Update voter with image URL
          tempVoter.faceDataUrl = faceImageUrl;
          await tempVoter.save();
          
          // Store voter reference for later use
          savedImageFile.voterId = tempVoter._id;
          
          console.log('Base64 image saved as:', faceImageUrl);
        }
      } catch (imageError) {
        console.error('Error processing image:', imageError);
        return res.status(400).json({
          success: false,
          message: 'Failed to process face image. Please try again with a different image.'
        });
      }

      // If we didn't create voter yet (file upload case), create it now
      let voter;
      if (!savedImageFile) {
        voter = new Voter({
          name: name.trim(),
          email: email.toLowerCase().trim(),
          phone: phone.trim(),
          address: address.trim(),
          dateOfBirth: new Date(dateOfBirth),
          idNumber: idNumber.trim(),
          idType: idType || 'aadhaar',
          gender: gender.toLowerCase(),
          occupation: occupation?.trim() || '',
          emergencyContact: emergencyContact?.trim() || '',
          emergencyPhone: emergencyPhone?.trim() || '',
          faceDataUrl: faceImageUrl,
          status: 'approved',
          registeredBy: 'admin',
          createdBy: req.user.id,
          approvedBy: req.user.id,
          approvedAt: new Date()
        });
        
        await voter.save();
      } else {
        // Use the voter we created for base64 case
        voter = await Voter.findById(savedImageFile.voterId || tempVoter._id);
      }

      console.log(`✅ Voter registered successfully: ${voter._id}`);

      // Return success response
      res.status(201).json({
        success: true,
        message: 'Voter registered successfully with face image',
        data: {
          voterId: voter._id,
          name: voter.name,
          email: voter.email,
          phone: voter.phone,
          idNumber: voter.idNumber,
          status: voter.status,
          faceImageUrl: faceImageUrl,
          registrationDate: voter.registrationDate || voter.createdAt
        }
      });

    } catch (error) {
      console.error('❌ Admin voter registration with image error:', error);
      
      // Clean up uploaded file if registration fails
      if (req.file && fs.existsSync(req.file.path)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (cleanupError) {
          console.warn('Could not clean up uploaded file:', cleanupError.message);
        }
      }
      
      return res.status(500).json({
        success: false,
        message: 'Internal server error during voter registration',
        error: error.message
      });
    }
  }
);

/**
 * Enhanced admin voter registration with integrated face capture
 * Single endpoint that creates voter and registers face in one operation
 * Includes comprehensive error handling and biometric service integration
 */
router.post('/voters/register-with-face', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { 
      name, email, phone, address, dateOfBirth, idNumber, idType,
      gender, occupation, emergencyContact, emergencyPhone, imageData,
      qualityValidated, faceQuality
    } = req.body;
    
    // Enhanced validation
    const requiredFields = ['name', 'email', 'phone', 'address', 'dateOfBirth', 'idNumber', 'gender', 'imageData'];
    const missingFields = requiredFields.filter(field => !req.body[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`,
        missingFields
      });
    }
    
    // Enhanced email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format'
      });
    }
    
    // Enhanced phone validation
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    if (!phoneRegex.test(phone.replace(/\s/g, ''))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number format'
      });
    }
    
    // Check if voter already exists
    const existingVoter = await Voter.findOne({
      $or: [
        { email: email.toLowerCase() },
        { idNumber: idNumber },
        { phone: phone }
      ]
    });
    
    if (existingVoter) {
      return res.status(400).json({
        success: false,
        message: 'Voter already exists with this email, ID number, or phone',
        existingFields: {
          email: existingVoter.email === email.toLowerCase(),
          idNumber: existingVoter.idNumber === idNumber,
          phone: existingVoter.phone === phone
        }
      });
    }
    
    console.log('📝 Creating voter with integrated face registration...');
    
    // Create voter with enhanced data
    const voter = new Voter({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      phone: phone.trim(),
      address: address.trim(),
      dateOfBirth: new Date(dateOfBirth),
      idNumber: idNumber.trim(),
      idType: idType || 'aadhaar',
      gender: gender.toLowerCase(),
      occupation: occupation?.trim() || '',
      emergencyContact: emergencyContact?.trim() || '',
      emergencyPhone: emergencyPhone?.trim() || '',
      status: 'approved',
      registeredBy: 'admin',
      createdBy: req.user.id,
      approvedBy: req.user.id,
      approvedAt: new Date(),
      faceDataUrl: imageData,  // Store the image data
      faceQualityMetrics: faceQuality || {},
      registrationDate: new Date()
    });
    
    await voter.save();
    console.log(`✅ Voter created successfully: ${voter._id}`);
    
    // Enhanced face registration with biometric service
    let faceRegistrationResult = {
      success: false,
      message: 'Face registration not attempted',
      qualityMetrics: {}
    };
    
    try {
      console.log(`🔐 Registering face for voter ${voter._id} with biometric service...`);
      
      // Validate image data format
      if (!imageData || !imageData.startsWith('data:image/')) {
        throw new Error('Invalid image data format');
      }
      
      // Clean image data for biometric service
      const cleanImageData = imageData.includes(',') ? imageData : `data:image/jpeg;base64,${imageData}`;
      
      const biometricResponse = await axios.post(`${BIOMETRIC_SERVICE_URL}/register-face-base64`, {
        voter_id: voter._id.toString(),
        imageData: cleanImageData,
        qualityValidated: qualityValidated || false
      }, {
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'SecureVoter-Backend/2.0'
        },
        timeout: 15000  // Reduced from 30s to 15s
      });
      
      if (biometricResponse.data && biometricResponse.data.success) {
        // Update voter with face registration status
        voter.faceRegistered = true;
        voter.faceRegistrationDate = new Date();
        voter.faceQualityMetrics = biometricResponse.data.quality_metrics || faceQuality || {};
        await voter.save();
        
        faceRegistrationResult = {
          success: true,
          message: 'Face registered successfully with biometric service',
          qualityMetrics: voter.faceQualityMetrics
        };
        
        console.log(`✅ Complete registration successful for voter ${voter._id}`);
      } else {
        faceRegistrationResult = {
          success: false,
          message: biometricResponse.data?.message || 'Face registration failed',
          qualityMetrics: biometricResponse.data?.quality_metrics || {}
        };
        console.warn(`Biometric registration failed for voter ${voter._id}: ${faceRegistrationResult.message}`);
      }
    } catch (biometricError) {
      console.error('Biometric service error:', biometricError.message);
      
      let errorMessage = 'Biometric service unavailable';
      if (biometricError.code === 'ECONNREFUSED') {
        errorMessage = 'Biometric service is not running';
      } else if (biometricError.code === 'ECONNABORTED') {
        errorMessage = 'Biometric service timed out';
      } else if (biometricError.code === 'ERR_NETWORK') {
        errorMessage = 'Cannot connect to biometric service';
      }
      
      faceRegistrationResult = {
        success: false,
        message: errorMessage,
        error: biometricError.message,
        qualityMetrics: faceQuality || {},
        canRetry: true
      };
    }
    
    // Return comprehensive response
    const responseData = {
      voterId: voter._id,
      name: voter.name,
      email: voter.email,
      phone: voter.phone,
      idNumber: voter.idNumber,
      status: voter.status,
      faceRegistered: faceRegistrationResult.success,
      faceRegistrationDate: faceRegistrationResult.success ? voter.faceRegistrationDate : null,
      qualityMetrics: faceRegistrationResult.qualityMetrics,
      registrationDate: voter.registrationDate
    };
    
    if (faceRegistrationResult.success) {
      return res.status(201).json({
        success: true,
        message: 'Voter registered successfully with face biometrics',
        data: responseData
      });
    } else {
      return res.status(201).json({
        success: true,
        message: 'Voter created successfully, but face registration needs attention',
        data: responseData,
        biometricWarning: {
          message: faceRegistrationResult.message,
          canRetry: true,
          retryEndpoint: `/api/admin/voters/${voter._id}/register-face`
        }
      });
    }
    
  } catch (error) {
    console.error('❌ Admin integrated registration error:', error);
    
    // Enhanced error handling
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors
      });
    }
    
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        success: false,
        message: `A voter with this ${field} already exists`
      });
    }
    
    return res.status(500).json({
      success: false,
      message: 'Internal server error during voter registration',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Registration service temporarily unavailable'
    });
  }
});

/**
 * Register voter face with biometric service
 * Separate endpoint for face registration after voter creation
 */
router.post('/voters/:id/register-face', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { imageData } = req.body;
    const voterId = req.params.id;
    
    if (!imageData) {
      return res.status(400).json({
        success: false,
        message: 'Image data is required for face registration'
      });
    }
    
    // Get voter
    const voter = await Voter.findById(voterId);
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    console.log(`Registering face for voter ${voterId} with biometric service...`);
    
    // Save image data to voter record first
    voter.faceDataUrl = imageData;
    await voter.save();
    
    // Try to register with biometric service if available
    try {
      // Clean the image data for biometric service
      const cleanImageData = imageData.replace(/^data:image\/[a-z]+;base64,/, '');
      
      const biometricResponse = await axios.post(`${BIOMETRIC_SERVICE_URL}/register-face-base64`, {
        voter_id: voterId,
        imageData: `data:image/jpeg;base64,${cleanImageData}`
      }, {
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'SecureVoter-Backend/2.0'
        },
        timeout: 30000
      });
      
      if (biometricResponse.data.success) {
        // Update voter with face registration status
        voter.faceRegistered = true;
        voter.faceRegistrationDate = new Date();
        voter.faceQualityMetrics = biometricResponse.data.quality_metrics || {};
        await voter.save();
        
        console.log(`✅ Face registered successfully with biometric service for voter ${voterId}`);
        
        return res.status(200).json({
          success: true,
          message: 'Face registered successfully with biometric service',
          data: {
            voterId: voter._id,
            faceRegistered: true,
            qualityMetrics: voter.faceQualityMetrics
          }
        });
      } else {
        // Biometric service failed, but we still have the image stored
        console.warn(`Biometric service registration failed for voter ${voterId}, but image is saved`);
        
        return res.status(200).json({
          success: true,
          message: 'Face image saved successfully. Biometric processing will be attempted later.',
          data: {
            voterId: voter._id,
            faceRegistered: false,
            imageSaved: true,
            biometricWarning: 'Biometric service temporarily unavailable'
          }
        });
      }
    } catch (biometricError) {
      console.warn('Biometric service error, but image is saved:', biometricError.message);
      
      // Even if biometric service fails, we have the image saved
      return res.status(200).json({
        success: true,
        message: 'Face image saved successfully. Biometric registration will be processed when service is available.',
        data: {
          voterId: voter._id,
          faceRegistered: false,
          imageSaved: true,
          biometricWarning: 'Biometric service temporarily unavailable'
        }
      });
    }
    
  } catch (error) {
    console.error('❌ Face registration error:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Failed to save face image',
      error: error.message
    });
  }
});

/**
 * Get voter face image
 */
router.get('/voters/:id/face-image', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const voter = await Voter.findById(req.params.id);
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    if (!voter.faceDataUrl) {
      return res.status(404).json({
        success: false,
        message: 'No face image found for this voter'
      });
    }
    
    // If it's a file path, serve the file
    if (voter.faceDataUrl.startsWith('/uploads/')) {
      const imagePath = path.join(__dirname, '..', voter.faceDataUrl);
      
      if (!fs.existsSync(imagePath)) {
        return res.status(404).json({
          success: false,
          message: 'Face image file not found'
        });
      }
      
      return res.sendFile(imagePath);
    } else {
      // Return base64 data
      return res.json({
        success: true,
        imageData: voter.faceDataUrl
      });
    }
    
  } catch (error) {
    console.error('Error serving voter face image:', error);
    res.status(500).json({
      success: false,
      message: 'Error serving face image'
    });
  }
});

/**
 * Upload candidate photo
 */
router.post('/candidates/:id/photo', authenticateToken, requireAdmin, upload.single('photo'), processCandidatePhoto, handleUploadError, async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No photo uploaded'
      });
    }

    // Update candidate with photo information
    candidate.photoUrl = `/uploads/candidates/${req.file.filename}`;
    candidate.photoMimeType = req.file.mimetype;
    candidate.photoSize = req.file.size;
    
    await candidate.save();

    res.json({
      success: true,
      message: 'Photo uploaded successfully',
      photoUrl: candidate.photoUrl
    });

  } catch (error) {
    console.error('Error uploading photo:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading photo',
      error: error.message
    });
  }
});

/**
 * Get candidate photo
 */
router.get('/candidates/:id/photo', authenticateToken, requireAdmin, (req, res) => {
  try {
    const photoPath = path.join(__dirname, '../uploads/candidates', req.params.filename);
    
    if (!fs.existsSync(photoPath)) {
      return res.status(404).json({
        success: false,
        message: 'Photo not found'
      });
    }

    res.sendFile(photoPath);
  } catch (error) {
    console.error('Error serving photo:', error);
    res.status(500).json({
      success: false,
      message: 'Error serving photo'
    });
  }
});

/**
 * Register new candidate with full details
 */
router.post('/candidates/register', authenticateToken, requireAdmin, async (req, res) => {
  try {
    console.log('🏛️ Admin registering new candidate...');
    
    const {
      name,
      fullName,
      dateOfBirth,
      gender,
      email,
      phone,
      address,
      electionRole,
      candidateNumber,
      symbol,
      party,
      campaignSlogan,
      campaignDescription,
      manifestoUrl,
      education,
      experience,
      electionId
    } = req.body;

    // Validate required fields
    const requiredFields = [
      'name', 'fullName', 'dateOfBirth', 'gender', 'email', 'phone', 
      'address', 'electionRole', 'candidateNumber', 'symbol', 'electionId'
    ];
    
    const missingFields = requiredFields.filter(field => !req.body[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }

    // Check if election exists
    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }

    // Check if candidate already exists with same email or candidate number
    const existingCandidate = await Candidate.findOne({
      $or: [
        { email: email.toLowerCase() },
        { candidateNumber: candidateNumber }
      ]
    });

    if (existingCandidate) {
      return res.status(400).json({
        success: false,
        message: 'Candidate already exists with this email or candidate number'
      });
    }

    // Create new candidate
    const candidateData = {
      name: name.trim(),
      fullName: fullName.trim(),
      dateOfBirth: new Date(dateOfBirth),
      gender: gender.toLowerCase(),
      email: email.toLowerCase().trim(),
      phone: phone.trim(),
      address: address.trim(),
      electionRole,
      candidateNumber: candidateNumber.trim(),
      symbol: symbol.trim(),
      party: {
        name: party.name.trim(),
        symbol: party.symbol.trim(),
        color: party.color
      },
      campaignSlogan: campaignSlogan?.trim() || null,
      campaignDescription: campaignDescription?.trim() || null,
      manifestoUrl: manifestoUrl?.trim() || null,
      education: education || [],
      experience: experience || [],
      election: electionId,
      createdBy: req.user.id,
      status: 'approved',
      approvedBy: req.user.id,
      approvedAt: new Date()
    };

    const newCandidate = new Candidate(candidateData);
    await newCandidate.save();

    console.log(`✅ Candidate registered successfully: ${newCandidate._id}`);

    // Add candidate to blockchain if election is blockchain-enabled
    let blockchainData = null;
    let blockchainError = null;
    
    if (election.blockchainElectionId) {
      try {
        console.log(`🔗 Adding candidate to blockchain election ${election.blockchainElectionId}`);
        
        const blockchainService = require('../blockchain/blockchainService');
        
        // Initialize blockchain service if not already done
        await blockchainService.initBlockchain();
        
        const candidateResult = await blockchainService.addCandidate(
          election.blockchainElectionId,
          newCandidate.name,
          newCandidate.campaignDescription || `${newCandidate.name} representing ${newCandidate.party.name}`,
          newCandidate.photoUrl || 'candidate-photo-hash'
        );
        
        if (candidateResult.success) {
          // Update candidate with blockchain ID
          newCandidate.blockchainCandidateId = candidateResult.candidateId.toString();
          newCandidate.blockchainElectionId = election.blockchainElectionId;
          await newCandidate.save();
          
          blockchainData = {
            candidateId: candidateResult.candidateId.toString(),
            transactionHash: candidateResult.transactionHash,
            blockNumber: candidateResult.blockNumber?.toString() || null
          };
          
          console.log(`✅ Candidate added to blockchain with ID: ${candidateResult.candidateId}`);
        } else {
          blockchainError = 'Failed to add candidate to blockchain';
          console.warn(`⚠️  Failed to add candidate ${newCandidate.name} to blockchain`);
        }
      } catch (error) {
        blockchainError = error.message;
        console.error(`❌ Error adding candidate to blockchain:`, error.message);
      }
    } else {
      console.log(`⚠️  Election ${election.name} is not blockchain-enabled - skipping blockchain integration`);
    }

    // Return success response
    const responseData = {
      success: true,
      message: `Candidate registered successfully for election: ${election.name}`,
      data: newCandidate
    };
    
    // Include blockchain status in response
    if (election.blockchainElectionId) {
      responseData.blockchainIntegration = {
        enabled: true,
        success: blockchainData !== null,
        error: blockchainError,
        data: blockchainData
      };
    } else {
      responseData.blockchainIntegration = {
        enabled: false,
        reason: 'Election is not blockchain-enabled'
      };
    }
    
    res.status(201).json(responseData);

  } catch (error) {
    console.error('❌ Admin candidate registration error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors
      });
    }

    if (error.code === 11000) {
      // Duplicate key error
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        success: false,
        message: `${field} already exists`
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error during candidate registration',
      error: error.message
    });
  }
});

/**
 * Get all candidates (admin only)
 */
router.get('/candidates', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 10, election, status, search } = req.query;
    
    const query = {};
    if (election) query.election = election;
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { candidateNumber: { $regex: search, $options: 'i' } },
        { 'party.name': { $regex: search, $options: 'i' } }
      ];
    }

    const candidates = await Candidate.find(query)
      .populate('election', 'name startTime endTime')
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Candidate.countDocuments(query);

    res.json({
      success: true,
      data: candidates,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching candidates:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching candidates',
      error: error.message
    });
  }
});

/**
 * Get candidate by ID (admin only)
 */
router.get('/candidates/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id)
      .populate('election', 'name startTime endTime')
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email');

    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    res.json({
      success: true,
      data: candidate
    });

  } catch (error) {
    console.error('Error fetching candidate:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching candidate',
      error: error.message
    });
  }
});

/**
 * Update candidate status (approve/reject)
 */
router.patch('/candidates/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status, reason } = req.body;
    
    if (!['approved', 'rejected', 'withdrawn'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be approved, rejected, or withdrawn'
      });
    }

    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    candidate.status = status;
    candidate.approvedBy = req.user.id;
    candidate.approvedAt = new Date();
    if (reason) candidate.rejectionReason = reason;

    await candidate.save();

    res.json({
      success: true,
      message: `Candidate ${status} successfully`,
      data: candidate
    });

  } catch (error) {
    console.error('Error updating candidate status:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating candidate status',
      error: error.message
    });
  }
});

/**
 * Update candidate details
 */
router.put('/candidates/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    const updates = req.body;
    Object.assign(candidate, updates);
    candidate.updatedAt = new Date();
    
    await candidate.save();

    res.json({
      success: true,
      message: 'Candidate updated successfully',
      data: candidate
    });

  } catch (error) {
    console.error('Error updating candidate:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating candidate',
      error: error.message
    });
  }
});

/**
 * Delete candidate (admin only)
 */
router.delete('/candidates/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    // Delete associated photo if exists
    if (candidate.photoUrl) {
      const photoPath = path.join(__dirname, '..', candidate.photoUrl);
      if (fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
    }

    await Candidate.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Candidate deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting candidate:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting candidate',
      error: error.message
    });
  }
});

/**
 * Get candidate statistics (admin dashboard)
 */
router.get('/stats/candidates', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const stats = await Promise.all([
      Candidate.countDocuments(),
      Candidate.countDocuments({ status: 'approved' }),
      Candidate.countDocuments({ status: 'submitted' }),
      Candidate.countDocuments({ status: 'rejected' }),
      Candidate.countDocuments({ photoUrl: { $exists: true, $ne: null } }),
      Candidate.countDocuments({ createdBy: req.user.id })
    ]);

    res.json({
      success: true,
      data: {
        total: stats[0],
        approved: stats[1],
        submitted: stats[2],
        rejected: stats[3],
        withPhotos: stats[4],
        adminCreated: stats[5]
      }
    });

  } catch (error) {
    console.error('Error fetching candidate stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message
    });
  }
});

/**
 * Get election results directly from blockchain
 */
router.get('/elections/:id/blockchain-results', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Find election
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Check if election is blockchain-enabled
    if (!election.blockchainElectionId) {
      return res.status(400).json({
        success: false,
        message: 'Election is not blockchain-enabled'
      });
    }
    
    // Get results from blockchain
    console.log(`📊 Fetching blockchain results for election ${election.blockchainElectionId}`);
    const blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
    
    if (!blockchainResults.success) {
      throw new Error('Failed to retrieve results from blockchain');
    }
    
    // Get all candidates for this election to merge with blockchain data
    const allCandidates = await Candidate.find({ election: id })
      .select('name party symbol candidateNumber photoUrl blockchainCandidateId');
    
    // Create candidate mapping by blockchain ID
    const candidateMap = new Map();
    allCandidates.forEach(candidate => {
      if (candidate.blockchainCandidateId) {
        candidateMap.set(candidate.blockchainCandidateId.toString(), candidate);
      }
    });
    
    // Map blockchain results to candidate details
    const candidateResults = blockchainResults.results.map(result => {
      const candidate = candidateMap.get(result.candidateId);
      return {
        candidateId: candidate ? candidate._id : null,
        blockchainCandidateId: result.candidateId,
        name: candidate ? candidate.name : result.name,
        party: candidate ? candidate.party : { name: 'Unknown' },
        symbol: candidate ? candidate.symbol : '',
        candidateNumber: candidate ? candidate.candidateNumber : '',
        photoUrl: candidate ? candidate.photoUrl : null,
        voteCount: result.voteCount,
        percentage: blockchainResults.totalVotes > 0 ? 
          ((result.voteCount / blockchainResults.totalVotes) * 100).toFixed(2) : '0.00'
      };
    }).sort((a, b) => b.voteCount - a.voteCount);
    
    // Determine winner(s)
    const maxVotes = candidateResults.length > 0 ? candidateResults[0].voteCount : 0;
    const winners = candidateResults.filter(c => c.voteCount === maxVotes && maxVotes > 0);
    
    res.json({
      success: true,
      source: 'blockchain',
      election: {
        id: election._id,
        name: election.name,
        description: election.description,
        startTime: election.startTime,
        endTime: election.endTime,
        status: election.status,
        resultsAnnounced: election.resultsAnnounced,
        blockchainElectionId: election.blockchainElectionId
      },
      blockchainElection: blockchainResults.election,
      results: candidateResults,
      winners: winners,
      statistics: {
        totalVotes: blockchainResults.totalVotes,
        totalCandidates: candidateResults.length,
        blockchainConfirmed: true,
        lastUpdated: new Date()
      }
    });
    
  } catch (error) {
    console.error('Error fetching blockchain election results:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching blockchain election results',
      error: error.message
    });
  }
});

/**
 * Get election results for admin view (before publishing)
 */
router.get('/elections/:id/results', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const Vote = require('../models/Vote');
    
    // Find election
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Get detailed results from Vote model
    const results = await Vote.getElectionResults(id);
    const statistics = await Vote.getVotingStatistics(id);
    
    // Get all candidates for this election
    const allCandidates = await Candidate.find({ election: id })
      .select('name party symbol candidateNumber photoUrl');
    
    // Merge results with candidate details
    const candidateResults = allCandidates.map(candidate => {
      const result = results.find(r => r._id.toString() === candidate._id.toString());
      return {
        candidateId: candidate._id,
        name: candidate.name,
        party: candidate.party,
        symbol: candidate.symbol,
        candidateNumber: candidate.candidateNumber,
        photoUrl: candidate.photoUrl,
        voteCount: result ? result.voteCount : 0,
        percentage: statistics.totalVotes > 0 ? 
          ((result ? result.voteCount : 0) / statistics.totalVotes * 100).toFixed(2) : '0.00'
      };
    }).sort((a, b) => b.voteCount - a.voteCount);
    
    // Determine winner(s)
    const maxVotes = candidateResults.length > 0 ? candidateResults[0].voteCount : 0;
    const winners = candidateResults.filter(c => c.voteCount === maxVotes && maxVotes > 0);
    
    res.json({
      success: true,
      election: {
        id: election._id,
        name: election.name,
        description: election.description,
        startTime: election.startTime,
        endTime: election.endTime,
        status: election.status,
        resultsAnnounced: election.resultsAnnounced
      },
      results: candidateResults,
      winners: winners,
      statistics: {
        totalVotes: statistics.totalVotes,
        validVotes: statistics.validVotes,
        totalCandidates: allCandidates.length,
        participationRate: election.totalEligibleVoters ? 
          ((statistics.totalVotes / election.totalEligibleVoters) * 100).toFixed(2) : null,
        avgVotingDuration: Math.round(statistics.avgVotingDuration / 1000) || 0, // Convert to seconds
        highSecurityVotes: statistics.highSecurityVotes,
        biometricVerifiedVotes: statistics.biometricVerifiedVotes
      }
    });
    
  } catch (error) {
    console.error('Error fetching election results:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching election results',
      error: error.message
    });
  }
});

/**
 * Publish election results (admin only)
 */
router.post('/elections/:id/publish-results', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const Vote = require('../models/Vote');
    
    // Find election
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Check if election has ended
    const now = new Date();
    if (now < election.endTime) {
      return res.status(400).json({
        success: false,
        message: 'Cannot publish results before election ends'
      });
    }
    
    // Get election results to determine winners
    const results = await Vote.getElectionResults(id);
    const statistics = await Vote.getVotingStatistics(id);
    
    // Update candidate vote counts in the database
    for (const result of results) {
      await Candidate.findByIdAndUpdate(
        result._id,
        { voteCount: result.voteCount }
      );
    }
    
    // Determine winners
    let winners = [];
    if (results.length > 0) {
      const maxVotes = Math.max(...results.map(r => r.voteCount));
      winners = results
        .filter(r => r.voteCount === maxVotes)
        .map(r => r._id);
    }
    
    // Update election
    election.resultsAnnounced = true;
    election.resultsAnnouncedAt = new Date();
    election.status = 'closed';
    election.totalVotes = statistics.totalVotes;
    election.winners = winners;
    
    await election.save();
    
    console.log(`✅ Results published for election: ${election.name}`);
    
    res.json({
      success: true,
      message: 'Results published successfully',
      data: {
        electionId: election._id,
        electionName: election.name,
        totalVotes: statistics.totalVotes,
        winnersCount: winners.length,
        publishedAt: election.resultsAnnouncedAt
      }
    });
    
  } catch (error) {
    console.error('Error publishing results:', error);
    res.status(500).json({
      success: false,
      message: 'Error publishing results',
      error: error.message
    });
  }
});

/**
 * Unpublish election results (admin only)
 */
router.post('/elections/:id/unpublish-results', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    election.resultsAnnounced = false;
    election.resultsAnnouncedAt = null;
    election.status = 'completed';
    
    await election.save();
    
    res.json({
      success: true,
      message: 'Results unpublished successfully'
    });
    
  } catch (error) {
    console.error('Error unpublishing results:', error);
    res.status(500).json({
      success: false,
      message: 'Error unpublishing results',
      error: error.message
    });
  }
});

/**
 * Get latest election results (admin only)
 */
// (Removed duplicate results/latest route; using simplified latest route below)

// Monitoring and Results (minimal implementations to support frontend)
// In-memory election pause state (demo-level)
let electionPaused = false;

/**
 * Get comprehensive admin analytics dashboard
 */
router.get('/analytics/dashboard', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const Vote = require('../models/Vote');
    
    // Get overall statistics
    const [totalVoters, totalElections, totalCandidates] = await Promise.all([
      Voter.countDocuments(),
      Election.countDocuments(),
      Candidate.countDocuments()
    ]);
    
    // Get voter registration statistics
    const voterStats = await Voter.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          faceRegistered: { $sum: { $cond: ['$faceRegistered', 1, 0] } },
          registeredToday: {
            $sum: {
              $cond: [
                {
                  $gte: ['$createdAt', new Date(new Date().setHours(0, 0, 0, 0))]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]);
    
    // Get voting statistics from all elections
    const votingStats = await Vote.aggregate([
      {
        $group: {
          _id: null,
          totalVotes: { $sum: 1 },
          validVotes: {
            $sum: {
              $cond: [
                { $and: [
                  { $eq: ['$isValid', true] },
                  { $not: { $in: ['$status', ['invalid', 'disputed']] } }
                ]},
                1,
                0
              ]
            }
          },
          biometricVerified: {
            $sum: { $cond: ['$verification.biometricVerified', 1, 0] }
          },
          highSecurity: {
            $sum: { $cond: [{ $eq: ['$verification.securityLevel', 'HIGH'] }, 1, 0] }
          },
          avgVotingTime: { $avg: '$verification.votingDuration' },
          votesToday: {
            $sum: {
              $cond: [
                {
                  $gte: ['$timestamp', new Date(new Date().setHours(0, 0, 0, 0))]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]);
    
    // Get election statistics
    const now = new Date();
    const electionStats = await Election.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    { $lte: ['$startTime', now] },
                    { $gte: ['$endTime', now] }
                  ]
                },
                1,
                0
              ]
            }
          },
          completed: { $sum: { $cond: [{ $gt: ['$endTime', now] }, 1, 0] } },
          resultsPublished: { $sum: { $cond: ['$resultsAnnounced', 1, 0] } },
          draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } }
        }
      }
    ]);
    
    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentActivity = await Promise.all([
      Voter.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      Vote.countDocuments({ timestamp: { $gte: sevenDaysAgo } }),
      Election.countDocuments({ createdAt: { $gte: sevenDaysAgo } })
    ]);
    
    // System health checks
    const blockchainStatus = await blockchainService.checkConnection();
    
    // Response with comprehensive analytics
    res.json({
      success: true,
      data: {
        overview: {
          totalVoters,
          totalElections,
          totalCandidates,
          totalVotes: votingStats[0]?.totalVotes || 0,
          systemHealth: blockchainStatus.connected ? 'Healthy' : 'Warning'
        },
        voters: {
          total: voterStats[0]?.total || 0,
          approved: voterStats[0]?.approved || 0,
          pending: voterStats[0]?.pending || 0,
          faceRegistered: voterStats[0]?.faceRegistered || 0,
          registeredToday: voterStats[0]?.registeredToday || 0,
          approvalRate: voterStats[0]?.total > 0 ? 
            ((voterStats[0]?.approved || 0) / voterStats[0].total * 100).toFixed(1) : '0.0'
        },
        voting: {
          totalVotes: votingStats[0]?.totalVotes || 0,
          validVotes: votingStats[0]?.validVotes || 0,
          biometricVerified: votingStats[0]?.biometricVerified || 0,
          highSecurity: votingStats[0]?.highSecurity || 0,
          avgVotingTime: votingStats[0]?.avgVotingTime ? 
            Math.round(votingStats[0].avgVotingTime / 1000) : 0, // seconds
          votesToday: votingStats[0]?.votesToday || 0,
          securityRate: votingStats[0]?.totalVotes > 0 ? 
            ((votingStats[0]?.biometricVerified || 0) / votingStats[0].totalVotes * 100).toFixed(1) : '0.0'
        },
        elections: {
          total: electionStats[0]?.total || 0,
          active: electionStats[0]?.active || 0,
          completed: electionStats[0]?.completed || 0,
          resultsPublished: electionStats[0]?.resultsPublished || 0,
          draft: electionStats[0]?.draft || 0
        },
        recentActivity: {
          newVoters: recentActivity[0],
          newVotes: recentActivity[1],
          newElections: recentActivity[2]
        },
        systemStatus: {
          blockchain: blockchainStatus.connected ? 'Connected' : 'Disconnected',
          database: 'Connected', // MongoDB is connected if we reach here
          uptime: process.uptime(),
          timestamp: new Date()
        }
      }
    });
    
  } catch (error) {
    console.error('Error fetching admin analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching analytics',
      error: error.message
    });
  }
});

/**
 * Get election-specific analytics
 */
router.get('/analytics/election/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const Vote = require('../models/Vote');
    
    // Find election
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Get voting statistics for this election
    const votingStats = await Vote.getVotingStatistics(id);
    
    // Get hourly voting pattern
    // Ensure id is a valid ObjectId for aggregation matches
    const electionObjectId = new mongoose.Types.ObjectId(id);

    const votingPattern = await Vote.aggregate([
      { $match: { election: electionObjectId } },
      {
        $group: {
          _id: { $hour: '$timestamp' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id': 1 } }
    ]);
    
    // Get security level breakdown
    const securityBreakdown = await Vote.aggregate([
      { $match: { election: electionObjectId } },
      {
        $group: {
          _id: '$verification.securityLevel',
          count: { $sum: 1 }
        }
      }
    ]);
    
    // Get voter participation by demographics (if available)
    const participationStats = await Vote.aggregate([
      { $match: { election: electionObjectId } },
      {
        $lookup: {
          from: 'voters',
          localField: 'voter',
          foreignField: '_id',
          as: 'voterInfo'
        }
      },
      { $unwind: '$voterInfo' },
      {
        $group: {
          _id: '$voterInfo.gender',
          count: { $sum: 1 }
        }
      }
    ]);
    
    res.json({
      success: true,
      election: {
        id: election._id,
        name: election.name,
        status: election.status,
        startTime: election.startTime,
        endTime: election.endTime,
        resultsAnnounced: election.resultsAnnounced
      },
      analytics: {
        voting: {
          total: votingStats.totalVotes,
          valid: votingStats.validVotes,
          biometricVerified: votingStats.biometricVerifiedVotes,
          highSecurity: votingStats.highSecurityVotes,
          avgDuration: Math.round(votingStats.avgVotingDuration / 1000) || 0
        },
        patterns: {
          hourly: votingPattern.map(p => ({ hour: p._id, votes: p.count })),
          security: securityBreakdown.map(s => ({ level: s._id, count: s.count })),
          demographics: participationStats.map(d => ({ gender: d._id, count: d.count }))
        }
      }
    });
    
  } catch (error) {
    console.error('Error fetching election analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching election analytics',
      error: error.message
    });
  }
});

// Enhanced monitoring summary with real tracking
router.get('/monitoring/summary', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const Vote = require('../models/Vote');
    const OTPLog = require('../models/OTPLog');
    const Voter = require('../models/Voter');
    const blockchainService = require('../blockchain/blockchainService');
    
    console.log('📊 AdminRoutes - Fetching monitoring summary...');
    
    // Get current active voters (based on recent login activity)
    const activeVoters = await Voter.countDocuments({
      lastLogin: { $gte: new Date(Date.now() - 15 * 60 * 1000) } // Last 15 minutes
    });
    
    // Get today's stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Real OTP stats using OTPLog model (improved fallback)
    let otpStats;
    try {
      otpStats = await OTPLog.getTodaysStats();
      console.log('📱 OTP Stats from OTPLog:', otpStats);
      
      // If no OTP data in database, check for recent voter logins
      if (otpStats.sent === 0 && otpStats.verified === 0) {
        const recentLogins = await Voter.countDocuments({ 
          lastLogin: { $gte: today } 
        });
        if (recentLogins > 0) {
          otpStats = {
            sent: recentLogins,
            failed: 0,
            verified: recentLogins,
            expired: 0
          };
          console.log('📱 Using recent voter logins for OTP stats:', otpStats);
        }
      }
    } catch (otpError) {
      console.log('⚠️ OTPLog error, using voter login data:', otpError.message);
      // Fallback to voter login data
      try {
        const recentLogins = await Voter.countDocuments({ 
          lastLogin: { $gte: today } 
        });
        otpStats = {
          sent: recentLogins > 0 ? recentLogins : 0,
          failed: 0,
          verified: recentLogins,
          expired: 0
        };
      } catch (fallbackError) {
        console.log('⚠️ Complete fallback to zero stats');
        otpStats = {
          sent: 0,
          failed: 0,
          verified: 0,
          expired: 0
        };
      }
    }
    
    // Votes cast today
    const votesToday = await Vote.countDocuments({ 
      timestamp: { $gte: today },
      isValid: true 
    });
    
    // Total system votes
    const totalSystemVotes = await Vote.countDocuments({ isValid: true });
    
    // System alerts
    const alerts = [];
    
    // Check blockchain connection
    try {
      const blockchainStatus = await blockchainService.checkConnection();
      if (!blockchainStatus.connected) {
        alerts.push({
          type: 'error',
          severity: 'high',
          message: 'Blockchain connection lost',
          time: new Date().toLocaleTimeString()
        });
      }
    } catch (blockchainError) {
      alerts.push({
        type: 'error',
        severity: 'high', 
        message: 'Blockchain service unavailable',
        time: new Date().toLocaleTimeString()
      });
    }
    
    // Check for unusual voting patterns
    const recentVotes = await Vote.countDocuments({
      timestamp: { $gte: new Date(Date.now() - 60 * 60 * 1000) }, // Last hour
      isValid: true
    });
    
    if (recentVotes > 50) { // Threshold for unusual activity
      alerts.push({
        type: 'warning',
        severity: 'medium',
        message: `High voting activity: ${recentVotes} votes in the last hour`,
        time: new Date().toLocaleTimeString()
      });
    }
    
    // Check OTP failure rate
    const otpFailureRate = otpStats.sent > 0 ? (otpStats.failed / otpStats.sent * 100) : 0;
    if (otpFailureRate > 20) { // > 20% failure rate
      alerts.push({
        type: 'warning',
        severity: 'medium',
        message: `High OTP failure rate: ${otpFailureRate.toFixed(1)}%`,
        time: new Date().toLocaleTimeString()
      });
    }
    
    const responseData = {
      activeVoters,
      otpSentSuccess: otpStats.sent - otpStats.failed,
      otpSentFailure: otpStats.failed,
      votesCast: votesToday,
      totalSystemVotes,
      alerts,
      lastUpdated: new Date(),
      additionalStats: {
        otpVerified: otpStats.verified,
        otpExpired: otpStats.expired,
        otpFailureRate: otpFailureRate.toFixed(1) + '%'
      }
    };
    
    console.log('✅ AdminRoutes - Monitoring summary prepared:', {
      activeVoters,
      otpSentSuccess: otpStats.sent - otpStats.failed,
      otpSentFailure: otpStats.failed,
      votesCast: votesToday,
      alertsCount: alerts.length
    });

    return res.json({
      success: true,
      data: responseData
    });
  } catch (error) {
    console.error('❌ AdminRoutes - Error fetching monitoring summary:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Error fetching monitoring summary',
      error: error.message 
    });
  }
});

// Toggle election pause (demo-level)
router.post('/elections/pause-toggle', authenticateToken, requireAdmin, async (req, res) => {
  try {
    electionPaused = !electionPaused;
    return res.json({ success: true, paused: electionPaused });
  } catch (error) {
    console.error('Error toggling pause:', error);
    return res.status(500).json({ success: false, message: 'Failed to toggle pause' });
  }
});

/**
 * Get all elections for admin management
 */
router.get('/elections', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status, page = 1, limit = 10, search } = req.query;
    
    // Build query
    const query = {};
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Get elections with pagination
    const elections = await Election.find(query)
      .populate('createdBy', 'name email')
      .select('name description startTime endTime status resultsAnnounced totalVotes winners createdAt')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    // Get total count
    const total = await Election.countDocuments(query);
    
    // Enhance elections with candidate counts and voting stats
    const enhancedElections = await Promise.all(
      elections.map(async (election) => {
        const candidateCount = await Candidate.countDocuments({ election: election._id });
        const now = new Date();
        
        // Determine computed status
        let computedStatus = election.status;
        if (election.status === 'active') {
          if (now < election.startTime) computedStatus = 'scheduled';
          else if (now > election.endTime) computedStatus = 'ended';
        }
        
        return {
          ...election.toJSON(),
          candidateCount,
          computedStatus,
          canPublishResults: now > election.endTime && !election.resultsAnnounced,
          isActive: election.status === 'active' && now >= election.startTime && now <= election.endTime
        };
      })
    );
    
    res.json({
      success: true,
      elections: enhancedElections,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        count: elections.length,
        totalRecords: total
      }
    });
    
  } catch (error) {
    console.error('Error fetching admin elections:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching elections',
      error: error.message
    });
  }
});

// Latest results (simplified; replace with blockchain aggregation)
router.get('/results/latest', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const Vote = require('../models/Vote');
    
    // Get most recent election with published results
    const election = await Election.findOne({ 
      resultsAnnounced: true 
    }).sort({ resultsAnnouncedAt: -1 });
    
    if (!election) {
      return res.json({
        success: true,
        data: {
          election: null,
          candidates: [],
          totalVotes: 0,
          message: 'No published results available'
        }
      });
    }
    
    // Get results from Vote model
    const results = await Vote.getElectionResults(election._id);
    const statistics = await Vote.getVotingStatistics(election._id);
    
    const candidates = results.map(r => ({
      name: r.candidateInfo.name,
      party: r.candidateInfo.party || {},
      votes: r.voteCount,
      percentage: statistics.totalVotes > 0 ? 
        ((r.voteCount / statistics.totalVotes) * 100).toFixed(2) : '0.00'
    })).sort((a, b) => b.votes - a.votes);

    return res.json({
      success: true,
      data: {
        election: { 
          _id: election._id, 
          name: election.name,
          publishedAt: election.resultsAnnouncedAt 
        },
        candidates,
        totalVotes: statistics.totalVotes,
        statistics: {
          validVotes: statistics.validVotes,
          biometricVerified: statistics.biometricVerifiedVotes
        }
      }
    });
  } catch (error) {
    console.error('Error fetching latest results:', error);
    return res.status(500).json({ success: false, message: 'Error fetching results' });
  }
});

/**
 * Setup blockchain integration for all elections and candidates
 */
router.post('/blockchain/setup-integration', authenticateToken, requireAdmin, async (req, res) => {
  try {
    console.log('🚀 Admin triggered blockchain integration setup...');
    
    const blockchainIntegrationService = require('../services/blockchainIntegrationService');
    const result = await blockchainIntegrationService.setupCompleteBlockchainIntegration();
    
    if (result.success) {
      res.json({
        success: true,
        message: 'Blockchain integration setup completed successfully',
        data: result
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Blockchain integration setup failed',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ Error in blockchain integration setup:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during blockchain integration setup',
      error: error.message
    });
  }
});

/**
 * Setup blockchain integration for specific election
 */
router.post('/elections/:id/setup-blockchain', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const election = await Election.findById(id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    if (election.blockchainElectionId) {
      return res.status(400).json({
        success: false,
        message: 'Election already has blockchain integration'
      });
    }
    
    const blockchainIntegrationService = require('../services/blockchainIntegrationService');
    const result = await blockchainIntegrationService.setupElectionBlockchain(election);
    
    if (result.success) {
      res.json({
        success: true,
        message: 'Blockchain integration setup completed for election',
        data: result
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Failed to setup blockchain integration for election',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ Error setting up election blockchain:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during election blockchain setup',
      error: error.message
    });
  }
});

/**
 * Setup blockchain integration for specific candidate
 */
router.post('/candidates/:id/setup-blockchain', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const candidate = await Candidate.findById(id).populate('election');
    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }
    
    if (candidate.blockchainCandidateId) {
      return res.status(400).json({
        success: false,
        message: 'Candidate already has blockchain integration'
      });
    }
    
    const blockchainIntegrationService = require('../services/blockchainIntegrationService');
    const result = await blockchainIntegrationService.setupCandidateBlockchain(candidate, candidate.election);
    
    if (result.success) {
      res.json({
        success: true,
        message: 'Blockchain integration setup completed for candidate',
        data: result
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Failed to setup blockchain integration for candidate',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ Error setting up candidate blockchain:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during candidate blockchain setup',
      error: error.message
    });
  }
});

module.exports = router;


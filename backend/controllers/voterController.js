/**
 * Voter Controller
 * Handles voter registration and management for admin interface
 */

const Voter = require('../models/Voter');
const axios = require('axios');

// Get biometric service URL from environment variables
const BIOMETRIC_SERVICE_URL = process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002';

/**
 * Register a new voter with face image support
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const registerVoter = async (req, res) => {
  try {
    const { 
      name, email, phone, address, dateOfBirth, idNumber, idType,
      gender, occupation, emergencyContact, emergencyPhone,
      faceDataUrl, imageData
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
    
    // Check if voter already exists with the same email, phone, or ID number
    const existingVoter = await Voter.findOne({
      $or: [{ email }, { phone }, { idNumber }]
    });
    
    if (existingVoter) {
      return res.status(400).json({
        success: false,
        message: 'Voter with this email, phone, or ID number already exists'
      });
    }
    
    // Determine face data source (either from file upload or base64)
    const faceImage = req.file ? 
      `/uploads/voters/${req.file.filename}` : 
      (faceDataUrl || imageData);
    
    // Create new voter with enhanced data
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
      faceDataUrl: faceImage,
      status: 'pending',
      registeredBy: 'admin',
      createdBy: req.user ? req.user.id : (req.admin ? req.admin.id : null),
      createdAt: Date.now()
    });
    
    await voter.save();
    
    // If face data is provided, register with biometric service
    if (faceImage) {
      try {
        console.log(`Registering face for voter ${voter._id} with biometric service at ${BIOMETRIC_SERVICE_URL}`);
        
        const biometricResponse = await axios.post(`${BIOMETRIC_SERVICE_URL}/register-face-base64`, {
          voter_id: voter._id.toString(),
          imageData: faceImage
        }, {
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'SecureVoter-Backend/2.0'
          },
          timeout: 30000 // 30 seconds timeout
        });
        
        if (biometricResponse.data.success) {
          // Update voter with face registration status
          voter.faceRegistered = true;
          voter.faceRegistrationDate = new Date();
          voter.faceQualityMetrics = biometricResponse.data.quality_metrics || {};
          await voter.save();
          console.log(`Face registered successfully for voter ${voter._id}`);
        } else {
          console.warn(`Face registration failed for voter ${voter._id}: ${biometricResponse.data.message}`);
        }
      } catch (biometricError) {
        console.error('Error registering face with biometric service:', biometricError.message);
        // Continue with voter registration even if biometric registration fails
      }
    }
    
    return res.status(201).json({
      success: true,
      message: 'Voter registered successfully',
      voter: {
        id: voter._id,
        name: voter.name,
        email: voter.email,
        phone: voter.phone,
        idNumber: voter.idNumber,
        status: voter.status,
        faceRegistered: voter.faceRegistered,
        faceDataUrl: voter.faceDataUrl
      }
    });
  } catch (error) {
    console.error('Error registering voter:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get all voters
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getAllVoters = async (req, res) => {
  try {
    const voters = await Voter.find().select('-faceDataUrl -faceEncoding');
    
    return res.status(200).json({
      success: true,
      count: voters.length,
      voters
    });
  } catch (error) {
    console.error('Error getting voters:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Get voter by ID
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const getVoterById = async (req, res) => {
  try {
    const voter = await Voter.findById(req.params.id).select('-faceDataUrl -faceEncoding');
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    return res.status(200).json({
      success: true,
      voter
    });
  } catch (error) {
    console.error('Error getting voter:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Update voter status (approve/reject)
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const updateVoterStatus = async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!status || !['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Valid status (approved/rejected) is required'
      });
    }
    
    const voter = await Voter.findById(req.params.id);
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    // Update voter status
    voter.status = status;
    voter.approvedBy = req.admin ? req.admin.id : null;
    voter.approvedAt = Date.now();
    
    await voter.save();
    
    return res.status(200).json({
      success: true,
      message: `Voter ${status} successfully`,
      voter: {
        id: voter._id,
        name: voter.name,
        email: voter.email,
        phone: voter.phone,
        status: voter.status
      }
    });
  } catch (error) {
    console.error('Error updating voter status:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

/**
 * Delete voter and associated biometric data
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
const deleteVoter = async (req, res) => {
  try {
    const voter = await Voter.findById(req.params.id);
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    console.log(`Deleting voter: ${voter.name} (ID: ${voter._id})`);
    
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
    
    // Delete voter from database using modern Mongoose method
    await Voter.findByIdAndDelete(req.params.id);
    
    console.log(`Voter deleted successfully: ${voter.name}`);
    
    return res.status(200).json({
      success: true,
      message: 'Voter and associated biometric data deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting voter:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  registerVoter,
  getAllVoters,
  getVoterById,
  updateVoterStatus,
  deleteVoter
};
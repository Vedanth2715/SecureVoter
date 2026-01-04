/**
 * Voter Model
 */

const mongoose = require('mongoose');

const VoterSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please fill a valid email address']
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  dateOfBirth: {
    type: Date,
    required: true
  },
  idNumber: {
    type: String,
    required: true,
    trim: true,
    unique: true
  },
  idType: {
    type: String,
    required: true,
    enum: ['aadhaar', 'passport', 'driving_license', 'voter_id', 'pan_card'],
    default: 'aadhaar'
  },
  gender: {
    type: String,
    required: true,
    enum: ['male', 'female', 'other']
  },
  occupation: {
    type: String,
    required: false,
    trim: true
  },
  emergencyContact: {
    type: String,
    required: false,
    trim: true
  },
  emergencyPhone: {
    type: String,
    required: false,
    trim: true
  },
  faceDataUrl: {
    type: String,
    required: false
  },
  faceImagePath: {
    type: String,
    required: false // File system path to stored face image
  },
  faceImageMimeType: {
    type: String,
    required: false,
    enum: ['image/jpeg', 'image/png', 'image/webp']
  },
  faceImageSize: {
    type: Number,
    required: false
  },
  faceEncoding: {
    type: String, // Base64 encoded face data
    required: false
  },
  faceRegistered: {
    type: Boolean,
    default: false
  },
  faceRegistrationDate: {
    type: Date,
    required: false
  },
  faceQualityMetrics: {
    type: Object,
    required: false // Stores face quality data from biometric service
  },
  tempVoterId: {
    type: String,
    required: false // Used during registration process
  },
  registeredBy: {
    type: String,
    enum: ['self', 'admin'],
    default: 'self'
  },
  registrationDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: false
  },
  approvedAt: {
    type: Date,
    required: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: false // Not required for self-registration
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date,
    required: false
  },
  loginCount: {
    type: Number,
    default: 0
  },
  lastLoginIP: {
    type: String,
    required: false
  }
});

// Update the updatedAt field before saving
VoterSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Voter', VoterSchema);
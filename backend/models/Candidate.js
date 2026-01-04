/**
 * Enhanced Candidate Model
 * Supports proper candidate registration with photo upload, party affiliation, and election roles
 */

const mongoose = require('mongoose');

const CandidateSchema = new mongoose.Schema({
  // Basic Information
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  fullName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  dateOfBirth: {
    type: Date,
    required: true
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other'],
    required: true
  },
  
  // Contact Information
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  phone: {
    type: String,
    required: true,
    trim: true,
    match: [/^[0-9+\-\s()]+$/, 'Please enter a valid phone number']
  },
  address: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500
  },
  
  // Election Details
  election: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Election',
    required: true
  },
  electionRole: {
    type: String,
    required: true,
    enum: [
      'president',
      'vice_president',
      'governor',
      'senator',
      'representative',
      'mayor',
      'council_member',
      'commissioner',
      'treasurer',
      'secretary',
      'other'
    ]
  },
  candidateNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  symbol: {
    type: String,
    required: true,
    trim: true
  },
  
  // Party Affiliation
  party: {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    symbol: {
      type: String,
      required: true,
      trim: true
    },
    color: {
      type: String,
      required: true,
      match: [/^#[0-9A-F]{6}$/i, 'Please enter a valid hex color']
    }
  },
  
  // Photo and Media
  photoUrl: {
    type: String,
    required: false
  },
  photoHash: {
    type: String,
    required: false
  },
  photoMimeType: {
    type: String,
    required: false,
    enum: ['image/jpeg', 'image/png', 'image/webp']
  },
  photoSize: {
    type: Number,
    required: false
  },
  
  // Campaign Information
  campaignSlogan: {
    type: String,
    required: false,
    maxlength: 200
  },
  campaignDescription: {
    type: String,
    required: false,
    maxlength: 2000
  },
  manifestoUrl: {
    type: String,
    required: false
  },
  
  // Professional Background
  education: [{
    degree: String,
    institution: String,
    year: Number
  }],
  experience: [{
    position: String,
    organization: String,
    duration: String
  }],
  
  // Blockchain Integration
  blockchainCandidateId: {
    type: Number,
    required: false,
    default: 0 // Default to 0 for database-only mode
  },
  blockchainElectionId: {
    type: String,
    required: false
  },
  blockchainEnabled: {
    type: Boolean,
    default: false
  },
  
  // Status and Metadata
  status: {
    type: String,
    enum: ['draft', 'submitted', 'approved', 'rejected', 'withdrawn'],
    default: 'approved'  // Changed from 'draft' to 'approved' for auto-approval
  },
  voteCount: {
    type: Number,
    default: 0
  },
  submittedAt: {
    type: Date,
    required: false
  },
  approvedAt: {
    type: Date,
    required: false
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: false
  },
  
  // Audit Fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  lastSyncAt: {
    type: Date
  }
});

// Indexes for efficient querying
CandidateSchema.index({ election: 1, status: 1 });
CandidateSchema.index({ election: 1, candidateNumber: 1 }, { unique: true });
CandidateSchema.index({ email: 1 });
CandidateSchema.index({ 'party.name': 1 });

// Update the updatedAt field before saving and track if this is a new document
CandidateSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  // Store the isNew state for use in post-save middleware
  this.$locals.wasNew = this.isNew;
  next();
});

// Automatic blockchain integration for new candidates with graceful fallback
CandidateSchema.post('save', async function(doc) {
  // Check if this is a new approved candidate without blockchain ID
  const wasNew = this.$locals.wasNew;
  
  if (wasNew && doc.status === 'approved' && !doc.blockchainCandidateId) {
    console.log(`🔗 Setting up candidate: ${doc.name}`);
    
    try {
      const Election = require('./Election');
      const blockchainService = require('../blockchain/blockchainService');
      
      // Get the election to find blockchain election ID
      const election = await Election.findById(doc.election);
      if (!election) {
        console.warn(`⚠️ Election not found for candidate ${doc.name}`);
        throw new Error('Election not found');
      }
      
      // Check if election is blockchain-enabled
      if (!election.blockchainElectionId || election.blockchainElectionId === '0') {
        console.log(`📝 Election "${election.name}" is database-only, setting candidate as database-only too`);
        throw new Error('Election is database-only');
      }
      
      // Try blockchain integration with timeout
      const blockchainReady = await Promise.race([
        blockchainService.initBlockchain(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Blockchain initialization timeout')), 10000)
        )
      ]);
      
      if (blockchainReady) {
        console.log(`🔄 Adding candidate to blockchain: ${doc.name}`);
        
        const candidateResult = await blockchainService.addCandidate(
          election.blockchainElectionId,
          doc.name,
          doc.campaignDescription || `${doc.name} representing ${doc.party?.name || 'Independent'}`,
          '0x0' // Photo hash placeholder
        );
        
        if (candidateResult.success && candidateResult.candidateId) {
          // Update with real blockchain ID
          await mongoose.model('Candidate').updateOne(
            { _id: doc._id },
            { 
              $set: { 
                blockchainCandidateId: Number(candidateResult.candidateId),
                blockchainElectionId: election.blockchainElectionId,
                blockchainEnabled: true,
                lastSyncAt: new Date()
              } 
            }
          );
          
          console.log(`✅ Candidate "${doc.name}" created on blockchain with ID: ${candidateResult.candidateId}`);
        } else {
          throw new Error('Blockchain candidate creation failed');
        }
      } else {
        throw new Error('Blockchain not available');
      }
      
    } catch (error) {
      console.log(`⚠️  Blockchain setup failed for candidate "${doc.name}": ${error.message}`);
      console.log(`📝 Setting up as database-only candidate to prevent errors`);
      
      // Fallback: Set as database-only candidate (blockchain ID = 0)
      try {
        await mongoose.model('Candidate').updateOne(
          { _id: doc._id },
          { 
            $set: { 
              blockchainCandidateId: 0,
              blockchainEnabled: false,
              fallbackMode: 'database-only',
              lastSyncAt: new Date()
            } 
          }
        );
        
        console.log(`✅ Candidate "${doc.name}" configured as database-only (no blockchain errors)`);
      } catch (fallbackError) {
        console.error(`❌ Failed to set database-only mode for candidate "${doc.name}":`, fallbackError.message);
      }
    }
  }
});

// Virtual for age calculation
CandidateSchema.virtual('age').get(function() {
  if (!this.dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(this.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
});

// Virtual for formatted date of birth
CandidateSchema.virtual('formattedDateOfBirth').get(function() {
  if (!this.dateOfBirth) return '';
  return this.dateOfBirth.toISOString().split('T')[0];
});

module.exports = mongoose.model('Candidate', CandidateSchema);

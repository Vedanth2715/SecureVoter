/**
 * Election Model
 */

const mongoose = require('mongoose');

const ElectionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  startTime: {
    type: Date,
    required: true
  },
  endTime: {
    type: Date,
    required: true
  },
  active: {
    type: Boolean,
    default: true
  },
  isPaused: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['draft', 'active', 'completed', 'published', 'closed', 'archived'],
    default: 'active'  // Changed from 'draft' to 'active' for auto-approval
  },
  blockchainElectionId: {
    type: String,
    required: false,
    default: '0' // Default to '0' for database-only mode
  },
  blockchainEnabled: {
    type: Boolean,
    default: false
  },
  // Results tracking
  resultsAnnounced: {
    type: Boolean,
    default: false
  },
  resultsAnnouncedAt: {
    type: Date
  },
  totalVotes: {
    type: Number,
    default: 0
  },
  totalEligibleVoters: {
    type: Number,
    default: 0
  },
  winners: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Candidate'
  }],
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

// Validate that end time is after start time
ElectionSchema.pre('validate', function(next) {
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate('endTime', 'End time must be after start time');
  }
  next();
});

// Update the updatedAt field before saving and track if this is a new document
ElectionSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  // Store the isNew state for use in post-save middleware
  this.$locals.wasNew = this.isNew;
  next();
});

// Automatic blockchain integration for new elections with graceful fallback
ElectionSchema.post('save', async function(doc, next) {
  // Check if this is a new election without blockchain ID
  const wasNew = this.$locals.wasNew;
  
  if (wasNew && !doc.blockchainElectionId) {
    console.log(`🔗 Setting up election: ${doc.name}`);
    
    try {
      const blockchainService = require('../blockchain/blockchainService');
      
      // Try to initialize blockchain connection with timeout
      const blockchainReady = await Promise.race([
        blockchainService.initBlockchain(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Blockchain initialization timeout')), 10000)
        )
      ]);
      
      if (blockchainReady) {
        console.log(`🔄 Creating blockchain election: ${doc.name}`);
        
        const startTime = Math.floor((doc.startTime || new Date()).getTime() / 1000);
        const endTime = Math.floor((doc.endTime || new Date(Date.now() + 7*24*60*60*1000)).getTime() / 1000);
        
        const electionResult = await blockchainService.createElection(
          doc.name,
          doc.description || 'Blockchain-enabled election',
          startTime,
          endTime
        );
        
        if (electionResult.success && electionResult.electionId) {
          // Update with real blockchain ID
          await mongoose.model('Election').updateOne(
            { _id: doc._id },
            { 
              $set: { 
                blockchainElectionId: electionResult.electionId.toString(),
                blockchainEnabled: true,
                lastSyncAt: new Date()
              } 
            }
          );
          
          console.log(`✅ Election "${doc.name}" created on blockchain with ID: ${electionResult.electionId}`);
        } else {
          throw new Error('Blockchain election creation failed');
        }
      } else {
        throw new Error('Blockchain not available');
      }
      
    } catch (error) {
      console.log(`⚠️  Blockchain setup failed for "${doc.name}": ${error.message}`);
      console.log(`📝 Setting up as database-only election to prevent errors`);
      
      // Fallback: Set as database-only election (blockchain ID = '0')
      try {
        await mongoose.model('Election').updateOne(
          { _id: doc._id },
          { 
            $set: { 
              blockchainElectionId: '0',
              blockchainEnabled: false,
              fallbackMode: 'database-only',
              lastSyncAt: new Date()
            } 
          }
        );
        
        console.log(`✅ Election "${doc.name}" configured as database-only (no blockchain errors)`);
      } catch (fallbackError) {
        console.error(`❌ Failed to set database-only mode for "${doc.name}":`, fallbackError.message);
      }
    }
  }
});

// Virtual field for computed active status based on current time
ElectionSchema.virtual('isCurrentlyActive').get(function() {
  const now = new Date();
  return this.status === 'active' && 
         this.startTime <= now && 
         this.endTime >= now;
});

// Virtual field for computed status description
ElectionSchema.virtual('computedStatus').get(function() {
  const now = new Date();
  
  if (this.status === 'draft') {
    return 'draft';
  }
  
  if (this.status === 'archived') {
    return 'archived';
  }
  
  if (now < this.startTime) {
    return 'scheduled';
  }
  
  if (now >= this.startTime && now <= this.endTime && this.status === 'active') {
    return this.isPaused ? 'paused' : 'active';
  }
  
  if (now > this.endTime) {
    return 'completed';
  }
  
  return this.status;
});

// Ensure virtual fields are serialized
ElectionSchema.set('toJSON', { virtuals: true });
ElectionSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Election', ElectionSchema);

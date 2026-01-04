/**
 * Vote Model
 * Tracks all votes with comprehensive security and audit trail
 * Prevents multiple voting and provides vote counting functionality
 */

const mongoose = require('mongoose');
const crypto = require('crypto');

const voteSchema = new mongoose.Schema({
  // Core vote information
  voter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Voter',
    required: true,
    index: true
  },
  candidate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Candidate',
    required: true,
    index: true
  },
  election: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Election',
    required: true,
    index: true
  },
  
  // Security and tracking information
  hashedVoterId: {
    type: String,
    required: true,
    index: true
  },
  sessionId: {
    type: String,
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  // Blockchain integration
  blockchain: {
    transactionHash: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    blockNumber: {
      type: Number,
      required: true
    },
    gasUsed: {
      type: Number,
      required: true
    },
    confirmed: {
      type: Boolean,
      default: false
    },
    confirmationCount: {
      type: Number,
      default: 0
    }
  },
  
  // Vote validation and integrity
  verification: {
    faceDetectionActive: {
      type: Boolean,
      default: false
    },
    biometricVerified: {
      type: Boolean,
      default: false
    },
    otpVerified: {
      type: Boolean,
      default: false
    },
    securityLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM'
    },
    votingDuration: {
      type: Number, // milliseconds
      required: true
    }
  },
  
  // Audit trail
  audit: {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Voter',
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    lastVerified: {
      type: Date,
      default: Date.now
    },
    verificationCount: {
      type: Number,
      default: 1
    }
  },
  
  // Status and flags
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'verified', 'disputed', 'invalid'],
    default: 'pending',
    index: true
  },
  isValid: {
    type: Boolean,
    default: true,
    index: true
  },
  isAnonymized: {
    type: Boolean,
    default: false
  },
  
  // Additional metadata
  metadata: {
    deviceInfo: String,
    browserInfo: String,
    geolocation: {
      latitude: Number,
      longitude: Number,
      accuracy: Number
    },
    networkInfo: {
      connectionType: String,
      isVpn: Boolean
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes for performance and security
voteSchema.index({ voter: 1, election: 1 }, { unique: true }); // Prevent multiple votes per election
voteSchema.index({ election: 1, candidate: 1 }); // Fast vote counting
voteSchema.index({ hashedVoterId: 1, election: 1 }); // Blockchain verification
voteSchema.index({ 'blockchain.transactionHash': 1 }, { unique: true }); // Blockchain uniqueness
voteSchema.index({ timestamp: -1, election: 1 }); // Chronological queries
voteSchema.index({ status: 1, isValid: 1 }); // Status filtering

// Virtual for anonymized display
voteSchema.virtual('anonymizedVote').get(function() {
  return {
    id: this._id,
    election: this.election,
    candidate: this.candidate,
    timestamp: this.timestamp,
    status: this.status,
    blockchain: {
      transactionHash: this.blockchain.transactionHash,
      blockNumber: this.blockchain.blockNumber,
      confirmed: this.blockchain.confirmed
    },
    verification: this.verification
  };
});

// Pre-save middleware
voteSchema.pre('save', function(next) {
  if (this.isNew) {
    // Generate hashed voter ID for blockchain
    if (!this.hashedVoterId) {
      this.hashedVoterId = '0x' + crypto
        .createHash('sha256')
        .update(this.voter.toString())
        .digest('hex');
    }
    
    // Set audit information
    this.audit.createdBy = this.voter;
    this.audit.createdAt = new Date();
  }
  
  // Update last verified timestamp
  this.audit.lastVerified = new Date();
  this.audit.verificationCount = (this.audit.verificationCount || 0) + 1;
  
  next();
});

// Static methods
voteSchema.statics.hasVoted = async function(voterId, electionId) {
  try {
    // Get election to find blockchain election ID
    const Election = require('./Election');
    const election = await Election.findById(electionId);
    
    if (election && election.blockchainElectionId) {
      // Check blockchain first for accurate voting status
      const blockchainService = require('../blockchain/blockchainService');
      try {
        await blockchainService.initBlockchain();
        const verification = await blockchainService.verifyVoteIntegrity(voterId, election.blockchainElectionId);
        
        if (verification.success) {
          console.log(`🔍 Blockchain verification result: ${verification.hasVoted ? 'VOTED' : 'NOT_VOTED'}`);
          return verification.hasVoted;
        } else {
          console.warn('Blockchain verification failed, falling back to database:', verification.message);
        }
      } catch (blockchainError) {
        console.warn('Blockchain connection failed, falling back to database:', blockchainError.message);
      }
    } else {
      console.log('Election not blockchain-enabled, checking database only');
    }
  } catch (error) {
    console.error('Error checking vote status on blockchain:', error.message);
    console.log('Falling back to database query...');
  }
  
  // Fallback to database check
  const vote = await this.findOne({
    voter: voterId,
    election: electionId,
    isValid: true,
    status: { $nin: ['invalid', 'disputed'] }
  });
  return !!vote;
};

voteSchema.statics.getVoteCount = async function(candidateId, electionId) {
  return await this.countDocuments({
    candidate: candidateId,
    election: electionId,
    isValid: true,
    status: { $nin: ['invalid', 'disputed'] }
  });
};

voteSchema.statics.getElectionResults = async function(electionId) {
  try {
    // First, get the election to find the blockchain election ID
    const Election = require('./Election');
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    // Try to get results from blockchain using blockchain election ID
    let blockchainResults = null;
    if (election.blockchainElectionId) {
      try {
        const blockchainService = require('../blockchain/blockchainService');
        await blockchainService.initBlockchain();
        console.log(`📈 Fetching results from blockchain for election ID: ${election.blockchainElectionId}`);
        blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
        console.log(`✅ Successfully retrieved blockchain results with ${blockchainResults?.totalVotes || 0} total votes`);
      } catch (blockchainError) {
        console.log('🔄 Blockchain not available for results:', blockchainError.message.substring(0, 100));
        blockchainResults = null;
      }
    } else {
      console.log('⚠️ Election does not have blockchain ID, using database only');
    }
    
    if (blockchainResults && blockchainResults.success && blockchainResults.totalVotes > 0) {
      // Get candidate info from database to merge with blockchain vote counts
      const Candidate = require('./Candidate');
      const candidates = await Candidate.find({ election: electionId })
        .select('name party symbol candidateNumber photoUrl blockchainCandidateId');
      
      // Merge blockchain vote counts with database candidate info
      const results = candidates.map(candidate => {
        const blockchainResult = blockchainResults.results.find(
          r => r.candidateId.toString() === candidate.blockchainCandidateId?.toString()
        );
        
        return {
          _id: candidate._id,
          voteCount: blockchainResult ? parseInt(blockchainResult.voteCount) : 0,
          lastVote: new Date(), // Current time as approximation
          candidateInfo: {
            _id: candidate._id,
            name: candidate.name,
            party: candidate.party,
            symbol: candidate.symbol,
            candidateNumber: candidate.candidateNumber,
            photoUrl: candidate.photoUrl,
            blockchainCandidateId: candidate.blockchainCandidateId
          }
        };
      }).sort((a, b) => b.voteCount - a.voteCount);
      
      return results;
    } else {
      console.warn('Failed to get results from blockchain, falling back to database');
      // Fallback to database aggregation if blockchain fails
      return await this.aggregate([
        {
          $match: {
            election: new mongoose.Types.ObjectId(electionId),
            isValid: true,
            status: { $nin: ['invalid'] }
          }
        },
        {
          $group: {
            _id: '$candidate',
            voteCount: { $sum: 1 },
            lastVote: { $max: '$timestamp' }
          }
        },
        {
          $lookup: {
            from: 'candidates',
            localField: '_id',
            foreignField: '_id',
            as: 'candidateInfo'
          }
        },
        {
          $unwind: '$candidateInfo'
        },
        {
          $sort: { voteCount: -1 }
        }
      ]);
    }
  } catch (error) {
    console.error('Error getting election results from blockchain:', error.message);
    console.log('Falling back to database query...');
    
    // Fallback to database aggregation
    return await this.aggregate([
      {
        $match: {
          election: new mongoose.Types.ObjectId(electionId),
          isValid: true,
          status: { $nin: ['invalid'] }
        }
      },
      {
        $group: {
          _id: '$candidate',
          voteCount: { $sum: 1 },
          lastVote: { $max: '$timestamp' }
        }
      },
      {
        $lookup: {
          from: 'candidates',
          localField: '_id',
          foreignField: '_id',
          as: 'candidateInfo'
        }
      },
      {
        $unwind: '$candidateInfo'
      },
      {
        $sort: { voteCount: -1 }
      }
    ]);
  }
};

voteSchema.statics.getVotingStatistics = async function(electionId) {
  try {
    // First, get the election to find the blockchain election ID
    const Election = require('./Election');
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    // Try to get results from blockchain for vote counts using blockchain election ID
    let blockchainResults = null;
    if (election.blockchainElectionId) {
      try {
        const blockchainService = require('../blockchain/blockchainService');
        blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
      } catch (blockchainError) {
        console.log('🔄 Blockchain not available for statistics:', blockchainError.message.substring(0, 100));
        blockchainResults = null;
      }
    }
    
    let blockchainStats = {
      totalVotes: 0,
      validVotes: 0
    };
    
    if (blockchainResults && blockchainResults.success && blockchainResults.totalVotes > 0) {
      blockchainStats.totalVotes = blockchainResults.totalVotes || 0;
      blockchainStats.validVotes = blockchainResults.totalVotes || 0; // Assuming all blockchain votes are valid
    }
    
    // Get verification statistics from database (security metrics)
    const dbStats = await this.aggregate([
      {
        $match: {
          election: new mongoose.Types.ObjectId(electionId),
          isValid: true
        }
      },
      {
        $group: {
          _id: null,
          totalVotes: { $sum: 1 },
          validVotes: {
            $sum: {
              $cond: [
                { $not: { $in: ['$status', ['invalid']] } },
                1,
                0
              ]
            }
          },
          avgVotingDuration: { $avg: '$verification.votingDuration' },
          highSecurityVotes: {
            $sum: {
              $cond: [
                { $eq: ['$verification.securityLevel', 'HIGH'] },
                1,
                0
              ]
            }
          },
          biometricVerifiedVotes: {
            $sum: {
              $cond: ['$verification.biometricVerified', 1, 0]
            }
          }
        }
      }
    ]);
    
    const dbStatsResult = dbStats[0] || {};
    
    // If blockchain shows 0 votes but we have database votes, use database stats for vote counts
    if (blockchainStats.totalVotes === 0 && dbStatsResult.totalVotes > 0) {
      return {
        totalVotes: dbStatsResult.totalVotes || 0,
        validVotes: dbStatsResult.validVotes || 0,
        avgVotingDuration: dbStatsResult.avgVotingDuration || 0,
        highSecurityVotes: dbStatsResult.highSecurityVotes || 0,
        biometricVerifiedVotes: dbStatsResult.biometricVerifiedVotes || 0
      };
    }
    
    // Merge blockchain vote counts with database verification stats
    return {
      totalVotes: blockchainStats.totalVotes,
      validVotes: blockchainStats.validVotes,
      avgVotingDuration: dbStatsResult.avgVotingDuration || 0,
      highSecurityVotes: dbStatsResult.highSecurityVotes || 0,
      biometricVerifiedVotes: dbStatsResult.biometricVerifiedVotes || 0
    };
  } catch (error) {
    console.error('Error getting voting statistics from blockchain:', error.message);
    console.log('Falling back to database-only statistics...');
    
    // Fallback to database aggregation
    const stats = await this.aggregate([
      {
        $match: {
          election: new mongoose.Types.ObjectId(electionId),
          isValid: true
        }
      },
      {
        $group: {
          _id: null,
          totalVotes: { $sum: 1 },
          validVotes: {
            $sum: {
              $cond: [
                { $not: { $in: ['$status', ['invalid']] } },
                1,
                0
              ]
            }
          },
          avgVotingDuration: { $avg: '$verification.votingDuration' },
          highSecurityVotes: {
            $sum: {
              $cond: [
                { $eq: ['$verification.securityLevel', 'HIGH'] },
                1,
                0
              ]
            }
          },
          biometricVerifiedVotes: {
            $sum: {
              $cond: ['$verification.biometricVerified', 1, 0]
            }
          }
        }
      }
    ]);
    
    return stats[0] || {
      totalVotes: 0,
      validVotes: 0,
      avgVotingDuration: 0,
      highSecurityVotes: 0,
      biometricVerifiedVotes: 0
    };
  }
};

// Instance methods
voteSchema.methods.verifyBlockchainIntegrity = async function() {
  const blockchainService = require('../blockchain/blockchainService');
  
  try {
    const verification = await blockchainService.verifyVoteIntegrity(
      this.voter.toString(),
      this.election.toString()
    );
    
    if (verification.success && verification.hasVoted) {
      this.blockchain.confirmed = true;
      this.status = 'verified';
      await this.save();
      return true;
    }
    
    return false;
  } catch (error) {
    console.error('Blockchain verification failed:', error);
    return false;
  }
};

voteSchema.methods.anonymize = function() {
  if (this.isAnonymized) return this;
  
  // Remove personally identifiable information
  this.voter = undefined;
  this.ipAddress = 'xxx.xxx.xxx.xxx';
  this.userAgent = '[REDACTED]';
  this.sessionId = '[REDACTED]';
  this.metadata = {};
  this.isAnonymized = true;
  
  return this;
};

// Security middleware
voteSchema.pre('findOneAndUpdate', function() {
  // Prevent modification of critical fields
  const update = this.getUpdate();
  if (update.$set) {
    delete update.$set.voter;
    delete update.$set.candidate;
    delete update.$set.election;
    delete update.$set.hashedVoterId;
    delete update.$set.blockchain;
    delete update.$set.timestamp;
  }
});

// Export model
const Vote = mongoose.model('Vote', voteSchema);

module.exports = Vote;

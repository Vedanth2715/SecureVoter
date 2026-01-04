const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const Election = require('./models/Election');
const Candidate = require('./models/Candidate');
const Voter = require('./models/Voter');

async function debugVoteError() {
  try {
    // Connect to database
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost/SecureVoter');
    console.log('✅ Connected to MongoDB');

    // IDs from the error log
    const electionId = '68d4c2b67a3138779630705a';
    const candidateId = '68d4c3c405265b3e03ff7149';
    const voterId = '68d4db3f3006fda6efad7193';

    console.log('🔍 Checking Election ID:', electionId);
    const election = await Election.findById(electionId);
    if (election) {
      console.log('✅ Election found:', {
        name: election.name,
        status: election.status,
        startTime: election.startTime,
        endTime: election.endTime,
        blockchainElectionId: election.blockchainElectionId
      });
      
      // Check if election timing is valid
      const now = new Date();
      const isInRange = now >= election.startTime && now <= election.endTime;
      console.log('⏰ Election timing check:', {
        now: now.toISOString(),
        startTime: election.startTime.toISOString(),
        endTime: election.endTime.toISOString(),
        isInTimeRange: isInRange
      });
    } else {
      console.log('❌ Election not found');
    }

    console.log('\n🔍 Checking Candidate ID:', candidateId);
    const candidate = await Candidate.findById(candidateId);
    if (candidate) {
      console.log('✅ Candidate found:', {
        name: candidate.name,
        election: candidate.election.toString(),
        blockchainCandidateId: candidate.blockchainCandidateId,
        status: candidate.status
      });
      
      // Check if candidate belongs to the election
      const belongsToElection = candidate.election.toString() === electionId;
      console.log('🔗 Candidate-Election match:', belongsToElection);
    } else {
      console.log('❌ Candidate not found');
    }

    console.log('\n🔍 Checking Voter ID:', voterId);
    const voter = await Voter.findById(voterId);
    if (voter) {
      console.log('✅ Voter found:', {
        name: voter.name,
        phone: voter.phone,
        status: voter.status,
        faceRegistered: voter.faceRegistered
      });
    } else {
      console.log('❌ Voter not found');
    }

    // Check if voter has already voted
    const Vote = require('./models/Vote');
    console.log('\n🔍 Checking for existing votes...');
    const existingVote = await Vote.findOne({
      voter: new mongoose.Types.ObjectId(voterId),
      election: new mongoose.Types.ObjectId(electionId),
      isValid: true,
      status: { $nin: ['invalid', 'disputed'] }
    });
    
    if (existingVote) {
      console.log('⚠️ Voter has already voted:', {
        voteId: existingVote._id,
        candidate: existingVote.candidate,
        timestamp: existingVote.timestamp,
        status: existingVote.status
      });
    } else {
      console.log('✅ No existing vote found');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
}

debugVoteError();

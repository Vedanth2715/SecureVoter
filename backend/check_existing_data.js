const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const Election = require('./models/Election');
const Candidate = require('./models/Candidate');
const Voter = require('./models/Voter');

async function checkExistingData() {
  try {
    // Connect to database
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost/SecureVoter');
    console.log('✅ Connected to MongoDB');

    // Check existing elections
    console.log('\n📊 Existing Elections:');
    const elections = await Election.find().select('_id name status startTime endTime blockchainElectionId').limit(10);
    if (elections.length === 0) {
      console.log('❌ No elections found in database');
    } else {
      elections.forEach(election => {
        console.log(`  - ${election._id} | ${election.name} | ${election.status} | Blockchain: ${election.blockchainElectionId || 'None'}`);
      });
    }

    // Check existing candidates
    console.log('\n🗳️  Existing Candidates:');
    const candidates = await Candidate.find().select('_id name election blockchainCandidateId status').populate('election', 'name').limit(10);
    if (candidates.length === 0) {
      console.log('❌ No candidates found in database');
    } else {
      candidates.forEach(candidate => {
        console.log(`  - ${candidate._id} | ${candidate.name} | Election: ${candidate.election?.name || 'Unknown'} | Blockchain: ${candidate.blockchainCandidateId || 'None'}`);
      });
    }

    // Check existing voters
    console.log('\n👥 Existing Voters:');
    const voters = await Voter.find().select('_id name phone status faceRegistered').limit(10);
    if (voters.length === 0) {
      console.log('❌ No voters found in database');
    } else {
      voters.forEach(voter => {
        console.log(`  - ${voter._id} | ${voter.name} | ${voter.phone} | Status: ${voter.status} | Face: ${voter.faceRegistered ? 'Registered' : 'Not Registered'}`);
      });
    }

    // Check for active elections
    console.log('\n⏰ Active Elections (status=active):');
    const now = new Date();
    const activeElections = await Election.find({
      status: 'active',
      startTime: { $lte: now },
      endTime: { $gte: now }
    }).select('_id name startTime endTime blockchainElectionId');
    
    if (activeElections.length === 0) {
      console.log('❌ No active elections found');
    } else {
      activeElections.forEach(election => {
        console.log(`  - ${election._id} | ${election.name} | ${election.startTime.toISOString()} - ${election.endTime.toISOString()}`);
      });
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

checkExistingData();

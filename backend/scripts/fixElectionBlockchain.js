/**
 * Fix Blockchain Integration for Existing Election
 */

const mongoose = require('mongoose');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const blockchainService = require('../blockchain/blockchainService');

const fixElectionBlockchain = async () => {
  try {
    console.log('🔧 Starting blockchain integration fix...');
    
    // Connect to database
    await mongoose.connect('mongodb://localhost:27017/secureVoter');
    console.log('✅ Connected to MongoDB');
    
    // Find the specific election
    const electionId = '68d3c069e54981996c760620';
    const election = await Election.findById(electionId);
    
    if (!election) {
      console.log('❌ Election not found');
      return;
    }
    
    console.log(`📋 Found election: ${election.name}`);
    console.log(`   Current blockchain ID: ${election.blockchainElectionId || 'NOT SET'}`);
    
    if (election.blockchainElectionId) {
      console.log('✅ Election already has blockchain integration');
      await mongoose.connection.close();
      return;
    }
    
    // Initialize blockchain
    console.log('🔗 Initializing blockchain connection...');
    const blockchainInit = await blockchainService.initBlockchain();
    
    if (!blockchainInit) {
      throw new Error('Failed to initialize blockchain');
    }
    
    // Create election on blockchain
    console.log('📝 Creating election on blockchain...');
    const startTime = Math.floor(election.startTime.getTime() / 1000);
    const endTime = Math.floor(election.endTime.getTime() / 1000);
    
    const result = await blockchainService.createElection(
      election.name,
      election.description || 'Blockchain-enabled election',
      startTime,
      endTime
    );
    
    console.log('✅ Blockchain election created:', {
      electionId: result.electionId,
      transactionHash: result.transactionHash,
      blockNumber: result.blockNumber
    });
    
    // Update election with blockchain ID
    const updatedElection = await Election.findByIdAndUpdate(
      election._id,
      { blockchainElectionId: Number(result.electionId) },
      { new: true }
    );
    
    console.log(`✅ Election "${election.name}" successfully linked to blockchain ID: ${result.electionId}`);
    
    // Now fix candidates if they exist
    const candidates = await Candidate.find({ election: election._id, status: 'approved' });
    console.log(`📋 Found ${candidates.length} candidates to integrate`);
    
    for (const candidate of candidates) {
      if (!candidate.blockchainCandidateId) {
        try {
          console.log(`  📝 Adding candidate to blockchain: ${candidate.name}`);
          
          const candidateResult = await blockchainService.addCandidate(
            result.electionId,
            candidate.name,
            `${candidate.name} representing ${candidate.party?.name || 'Independent'}`,
            'candidate-photo-hash'
          );
          
          await Candidate.findByIdAndUpdate(
            candidate._id,
            { blockchainCandidateId: Number(candidateResult.candidateId) },
            { new: true }
          );
          
          console.log(`  ✅ Candidate "${candidate.name}" linked to blockchain ID: ${candidateResult.candidateId}`);
          
        } catch (candidateError) {
          console.error(`  ❌ Failed to add candidate ${candidate.name}:`, candidateError.message);
        }
      }
    }
    
    console.log('🎉 Blockchain integration completed successfully!');
    console.log('You can now submit votes to this election.');
    
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
    
  } catch (error) {
    console.error('❌ Error fixing blockchain integration:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
};

// Run the fix
fixElectionBlockchain();

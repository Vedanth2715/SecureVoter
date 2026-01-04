/**
 * Fix Existing Elections and Candidates
 * This script adds blockchain integration to existing elections and candidates
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function fixExistingElections() {
  try {
    console.log('🔧 Starting automatic blockchain integration for existing elections...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to database');
    
    const Election = require('../models/Election');
    const Candidate = require('../models/Candidate');
    const blockchainService = require('../blockchain/blockchainService');
    
    // Initialize blockchain
    await blockchainService.initBlockchain();
    console.log('✅ Blockchain initialized');
    
    // Get all elections without blockchain integration
    const electionsToFix = await Election.find({
      $or: [
        { blockchainElectionId: null },
        { blockchainElectionId: { $exists: false } }
      ]
    });
    
    console.log(`\n📊 Found ${electionsToFix.length} elections to fix:`);
    
    for (const election of electionsToFix) {
      console.log(`\n🗳️  Processing election: ${election.name}`);
      
      try {
        // Create election on blockchain
        const startTime = Math.floor((election.startTime || new Date()).getTime() / 1000);
        const endTime = Math.floor((election.endTime || new Date(Date.now() + 7*24*60*60*1000)).getTime() / 1000);
        
        const electionResult = await blockchainService.createElection(
          election.name,
          election.description || 'Blockchain-enabled election',
          startTime,
          endTime
        );
        
        // Update election with blockchain ID
        election.blockchainElectionId = Number(electionResult.electionId);
        await election.save();
        
        console.log(`   ✅ Election linked to blockchain ID: ${electionResult.electionId}`);
        
        // Get candidates for this election
        const candidates = await Candidate.find({ election: election._id });
        console.log(`   👥 Found ${candidates.length} candidates`);
        
        for (const candidate of candidates) {
          if (!candidate.blockchainCandidateId) {
            try {
              console.log(`   🔗 Adding candidate ${candidate.name} to blockchain...`);
              
              // Set candidate status to approved if not already
              if (candidate.status !== 'approved') {
                candidate.status = 'approved';
              }
              
              const candidateResult = await blockchainService.addCandidate(
                electionResult.electionId,
                candidate.name,
                `${candidate.name} representing ${candidate.party?.name || 'Independent'}`,
                'candidate-photo-hash'
              );
              
              candidate.blockchainCandidateId = Number(candidateResult.candidateId);
              await candidate.save();
              
              console.log(`   ✅ Candidate ${candidate.name} linked to blockchain ID: ${candidateResult.candidateId}`);
              
            } catch (candidateError) {
              console.error(`   ❌ Failed to add candidate ${candidate.name}:`, candidateError.message);
            }
          } else {
            console.log(`   ✓ Candidate ${candidate.name} already has blockchain ID: ${candidate.blockchainCandidateId}`);
          }
        }
        
      } catch (electionError) {
        console.error(`❌ Failed to process election ${election.name}:`, electionError.message);
      }
    }
    
    console.log('\n🎉 Blockchain integration setup complete!');
    console.log('\n📋 Summary:');
    
    // Get updated statistics
    const totalElections = await Election.countDocuments({});
    const blockchainElections = await Election.countDocuments({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    const totalCandidates = await Candidate.countDocuments({});
    const blockchainCandidates = await Candidate.countDocuments({ 
      blockchainCandidateId: { $exists: true, $ne: null } 
    });
    
    console.log(`   📊 Elections: ${blockchainElections}/${totalElections} blockchain-enabled`);
    console.log(`   👥 Candidates: ${blockchainCandidates}/${totalCandidates} blockchain-enabled`);
    
    await mongoose.disconnect();
    console.log('\n✅ Database disconnected. Fix complete!');
    
  } catch (error) {
    console.error('❌ Fix failed:', error.message);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(1);
  }
}

// Run the fix
if (require.main === module) {
  fixExistingElections();
}

module.exports = { fixExistingElections };

#!/usr/bin/env node

const mongoose = require('mongoose');
const blockchainService = require('./blockchain/blockchainService');
require('dotenv').config();

async function syncBlockchainToDatabase() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/secureVoter');
    console.log('✅ Connected to MongoDB');

    const Election = require('./models/Election');
    const Candidate = require('./models/Candidate');
    
    console.log('🔍 Finding elections with blockchain integration...');
    const elections = await Election.find({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    
    console.log(`📊 Found ${elections.length} blockchain-enabled elections`);
    
    for (const election of elections) {
      try {
        console.log(`\n🗳️  Processing election: ${election.name} (ID: ${election.blockchainElectionId})`);
        
        // Get blockchain results
        const blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
        
        if (blockchainResults.success) {
          // Update election total votes
          election.totalVotes = blockchainResults.totalVotes;
          election.lastSyncAt = new Date();
          await election.save();
          console.log(`📊 Updated election total votes: ${blockchainResults.totalVotes}`);
          
          // Update candidate vote counts
          for (const result of blockchainResults.results) {
            const candidate = await Candidate.findOne({
              election: election._id,
              blockchainCandidateId: result.candidateId
            });
            
            if (candidate) {
              candidate.voteCount = result.voteCount;
              candidate.lastSyncAt = new Date();
              await candidate.save();
              console.log(`📈 Updated candidate ${candidate.name}: ${result.voteCount} votes`);
            } else {
              console.log(`⚠️  Candidate with blockchain ID ${result.candidateId} not found in database`);
            }
          }
          
          console.log(`✅ Successfully synced election: ${election.name}`);
        } else {
          console.log(`❌ Failed to get blockchain results for election ${election.blockchainElectionId}`);
        }
      } catch (electionError) {
        console.error(`❌ Error syncing election ${election.name}:`, electionError.message);
      }
    }
    
    console.log('\n🎉 Blockchain synchronization completed!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Synchronization failed:', error.message);
    process.exit(1);
  }
}

syncBlockchainToDatabase();

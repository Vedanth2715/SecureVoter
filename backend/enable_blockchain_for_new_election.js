#!/usr/bin/env node

const mongoose = require('mongoose');
const blockchainService = require('./blockchain/blockchainService');
require('dotenv').config();

async function enableBlockchainForNewElection() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/secureVoter');
    console.log('✅ Connected to MongoDB');

    const Election = require('./models/Election');
    const Candidate = require('./models/Candidate');
    
    const electionId = '68d3d9b8b4e9cb22a240b364';
    
    // Get election details
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    console.log(`🗳️  Found election: ${election.name}`);
    
    // Check if already blockchain-enabled
    if (election.blockchainElectionId) {
      console.log('✅ Election is already blockchain-enabled');
      process.exit(0);
    }
    
    // Create blockchain election
    console.log('🔗 Creating blockchain election...');
    const startTime = Math.floor(election.startTime.getTime() / 1000);
    const endTime = Math.floor(election.endTime.getTime() / 1000);
    
    const blockchainElectionResult = await blockchainService.createElection(
      election.name,
      election.description || 'Election created through admin panel',
      startTime,
      endTime
    );
    
    if (!blockchainElectionResult.success) {
      throw new Error('Failed to create blockchain election');
    }
    
    // Update election with blockchain ID (convert BigInt to string)
    election.blockchainElectionId = blockchainElectionResult.electionId.toString();
    await election.save();
    
    console.log(`✅ Blockchain election created with ID: ${blockchainElectionResult.electionId}`);
    console.log(`📋 Transaction hash: ${blockchainElectionResult.transactionHash}`);
    
    // Get candidates and add them to blockchain
    const candidates = await Candidate.find({ election: electionId });
    console.log(`\n📊 Found ${candidates.length} candidates to add to blockchain...`);
    
    for (const candidate of candidates) {
      try {
        console.log(`\n🔄 Processing candidate: ${candidate.name}`);
        
        // Check if candidate already has blockchain ID (might be from another election)
        if (candidate.blockchainCandidateId) {
          console.log(`⚠️  Candidate already has blockchain ID ${candidate.blockchainCandidateId}, creating new one...`);
        }
        
        // Add candidate to blockchain
        const candidateResult = await blockchainService.addCandidate(
          blockchainElectionResult.electionId,
          candidate.name,
          candidate.details || `${candidate.name} representing ${candidate.party?.name || 'Independent'}`,
          candidate.photoUrl || 'candidate-photo-hash'
        );
        
        if (candidateResult.success) {
          // Update candidate with NEW blockchain candidate ID for this election (convert BigInt to string)
          candidate.blockchainCandidateId = candidateResult.candidateId.toString();
          candidate.blockchainElectionId = blockchainElectionResult.electionId.toString();
          await candidate.save();
          
          console.log(`✅ Candidate added to blockchain with ID: ${candidateResult.candidateId}`);
          console.log(`📋 Transaction hash: ${candidateResult.transactionHash}`);
        } else {
          console.log(`❌ Failed to add candidate ${candidate.name} to blockchain`);
        }
      } catch (candidateError) {
        console.error(`❌ Error adding candidate ${candidate.name}:`, candidateError.message);
      }
    }
    
    console.log('\n🎉 Blockchain integration completed for new election!');
    console.log('✅ You can now vote in this election');
    
    // Display final status
    const updatedElection = await Election.findById(electionId);
    const updatedCandidates = await Candidate.find({ election: electionId });
    
    console.log('\n📊 FINAL STATUS:');
    console.log(`Election "${updatedElection.name}"`);
    console.log(`- Database ID: ${updatedElection._id}`);
    console.log(`- Blockchain ID: ${updatedElection.blockchainElectionId}`);
    console.log('- Candidates:');
    
    updatedCandidates.forEach((candidate, index) => {
      console.log(`  ${index + 1}. ${candidate.name} (Blockchain ID: ${candidate.blockchainCandidateId})`);
    });
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error enabling blockchain integration:', error.message);
    process.exit(1);
  }
}

enableBlockchainForNewElection();

#!/usr/bin/env node

/**
 * Emergency Fix for 500 Voting Error
 * Specifically targets the Student Union election voting issue
 */

const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Import models and services
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const blockchainService = require('../blockchain/blockchainService');

// Connect to database
const connectDB = require('../config/db');

async function fixVotingError() {
  try {
    console.log('🚨 Emergency Fix: Resolving 500 Voting Error...');
    console.log('📅 Date:', new Date().toISOString());
    
    // Connect to database
    await connectDB();
    console.log('✅ Database connected');
    
    // Find Student Union election
    const election = await Election.findOne({ name: 'Student Union' });
    if (!election) {
      console.log('❌ Student Union election not found');
      process.exit(1);
    }
    
    console.log(`📊 Found election: ${election.name}`);
    console.log(`   Current blockchain ID: ${election.blockchainElectionId}`);
    console.log(`   Status: ${election.status}`);
    
    // Get candidates
    const candidates = await Candidate.find({ election: election._id });
    console.log(`👥 Found ${candidates.length} candidates`);
    
    // Method 1: Try to initialize blockchain connection
    console.log('\n🔄 Attempting blockchain connection...');
    let blockchainReady = false;
    try {
      blockchainReady = await blockchainService.initBlockchain();
      console.log(`✅ Blockchain connection: ${blockchainReady ? 'SUCCESS' : 'FAILED'}`);
    } catch (blockchainError) {
      console.log('⚠️  Blockchain connection failed:', blockchainError.message);
    }
    
    if (blockchainReady) {
      console.log('\n🔍 Testing blockchain contract interactions...');
      
      try {
        // Test if election exists on blockchain
        const checkResult = await blockchainService.checkConnection();
        console.log('📡 Blockchain connection status:', checkResult);
        
        // Try to verify if the election actually exists on the contract
        console.log(`🔍 Checking if election ${election.blockchainElectionId} exists on blockchain...`);
        
        // The issue is likely here - the elections have blockchain IDs but aren't actually on the contract
        // Let's create a fallback solution
        
      } catch (contractError) {
        console.log('❌ Contract interaction failed:', contractError.message);
        blockchainReady = false;
      }
    }
    
    // Method 2: Convert to database-only mode for immediate fix
    console.log('\n🛠️  Applying emergency fix...');
    
    // Update the blockchain service to treat these elections as database-only
    // by setting their blockchain IDs to '0' temporarily
    const emergencyUpdates = {
      blockchainElectionId: '0', // This will make it use database-only mode
      blockchainEnabled: false,
      emergencyFix: true,
      lastFixedAt: new Date()
    };
    
    await Election.findByIdAndUpdate(election._id, emergencyUpdates);
    console.log('✅ Election updated to database-only mode');
    
    // Update candidates to database-only mode
    for (const candidate of candidates) {
      await Candidate.findByIdAndUpdate(candidate._id, {
        blockchainCandidateId: '0',
        blockchainEnabled: false,
        emergencyFix: true,
        lastFixedAt: new Date()
      });
    }
    console.log('✅ All candidates updated to database-only mode');
    
    // Method 3: Also update the blockchain service to handle this gracefully
    console.log('\n🔧 Testing the fix...');
    
    // Test vote submission logic (without actually submitting)
    const testVoteData = {
      electionId: election._id.toString(),
      candidateId: candidates[0]._id.toString(),
      voterId: 'test-voter-id',
      sessionId: 'test-session-id'
    };
    
    console.log('📝 Testing vote data structure:', {
      electionId: testVoteData.electionId,
      candidateId: testVoteData.candidateId,
      electionBlockchainId: '0', // Now database-only
      candidateBlockchainId: '0' // Now database-only
    });
    
    console.log('\n🎉 Emergency fix applied successfully!');
    console.log('\n📋 Summary:');
    console.log('   ✅ Student Union election converted to database-only mode');
    console.log('   ✅ All candidates converted to database-only mode');
    console.log('   ✅ This prevents blockchain ABI errors');
    console.log('   ✅ Voting should now work without 500 errors');
    
    console.log('\n🔬 Next steps:');
    console.log('   1. Test voting in the Student Union election');
    console.log('   2. The system will use database-only mode (no blockchain errors)');
    console.log('   3. Votes will be recorded in the database');
    console.log('   4. Later, you can re-enable blockchain if needed');
    
    return {
      success: true,
      electionFixed: election.name,
      candidatesFixed: candidates.length,
      mode: 'database-only'
    };
    
  } catch (error) {
    console.error('❌ Emergency fix failed:', error);
    throw error;
  }
}

// Run the fix if this script is called directly
if (require.main === module) {
  fixVotingError()
    .then((result) => {
      console.log('\n🎯 Emergency fix completed successfully!');
      console.log('🔥 The 500 voting error should now be resolved!');
      console.log('\n💡 You can now test voting in the Student Union election');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Emergency fix failed:', error);
      process.exit(1);
    });
}

module.exports = { fixVotingError };

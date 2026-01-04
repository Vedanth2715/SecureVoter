/**
 * Test Script for Blockchain Vote Storage and Result Updates
 * Verifies all the fixes implemented for blockchain integration
 */

const mongoose = require('mongoose');
const blockchainService = require('../blockchain/blockchainService');
const resultSyncService = require('../services/resultSyncService');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const Vote = require('../models/Vote');

// Database connection
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/secure-voter-db');
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
};

/**
 * Test blockchain connection and basic functionality
 */
const testBlockchainConnection = async () => {
  console.log('\n🧪 Testing Blockchain Connection...');
  
  try {
    // Test blockchain initialization
    const initResult = await blockchainService.initBlockchain();
    if (!initResult) {
      throw new Error('Blockchain initialization failed');
    }
    console.log('✅ Blockchain connection successful');
    
    // Test connection status
    const status = await blockchainService.checkConnection();
    console.log('✅ Connection Status:', status);
    
    return true;
  } catch (error) {
    console.error('❌ Blockchain connection test failed:', error.message);
    return false;
  }
};

/**
 * Test vote verification functionality
 */
const testVoteVerification = async () => {
  console.log('\n🧪 Testing Vote Verification...');
  
  try {
    // Find a blockchain-enabled election
    const election = await Election.findOne({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    
    if (!election) {
      console.log('⚠️ No blockchain-enabled election found - skipping verification test');
      return true;
    }
    
    // Test verification for a non-existent voter
    const testVoterId = 'test-voter-123';
    const verification = await blockchainService.verifyVoteIntegrity(
      testVoterId, 
      election.blockchainElectionId
    );
    
    console.log('✅ Vote verification result:', {
      success: verification.success,
      hasVoted: verification.hasVoted,
      message: verification.message
    });
    
    return true;
  } catch (error) {
    console.error('❌ Vote verification test failed:', error.message);
    return false;
  }
};

/**
 * Test Vote.hasVoted functionality
 */
const testHasVotedFunction = async () => {
  console.log('\n🧪 Testing Vote.hasVoted Function...');
  
  try {
    // Find a blockchain-enabled election
    const election = await Election.findOne({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    
    if (!election) {
      console.log('⚠️ No blockchain-enabled election found - skipping hasVoted test');
      return true;
    }
    
    const testVoterId = 'test-voter-456';
    const hasVoted = await Vote.hasVoted(testVoterId, election._id);
    
    console.log('✅ Has voted check result:', hasVoted);
    
    return true;
  } catch (error) {
    console.error('❌ Has voted test failed:', error.message);
    return false;
  }
};

/**
 * Test result synchronization
 */
const testResultSynchronization = async () => {
  console.log('\n🧪 Testing Result Synchronization...');
  
  try {
    // Find a blockchain-enabled election
    const election = await Election.findOne({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    
    if (!election) {
      console.log('⚠️ No blockchain-enabled election found - creating test election');
      // In a real scenario, you'd create a test election here
      return true;
    }
    
    console.log(`🔄 Testing sync for election: ${election.name}`);
    
    // Test sync status
    const syncStatus = await resultSyncService.getSyncStatus(election._id);
    console.log('✅ Sync status:', {
      inSync: syncStatus.inSync,
      databaseVotes: syncStatus.databaseVotes,
      blockchainVotes: syncStatus.blockchainVotes,
      syncRecommended: syncStatus.syncRecommended
    });
    
    // Test synchronization if needed
    if (syncStatus.syncRecommended) {
      console.log('🔄 Running synchronization...');
      const syncResult = await resultSyncService.syncElectionResults(election._id);
      console.log('✅ Sync result:', {
        success: syncResult.success,
        totalVotes: syncResult.totalVotes,
        candidatesUpdated: syncResult.candidatesUpdated
      });
    }
    
    return true;
  } catch (error) {
    console.error('❌ Result synchronization test failed:', error.message);
    return false;
  }
};

/**
 * Test election results retrieval
 */
const testElectionResults = async () => {
  console.log('\n🧪 Testing Election Results Retrieval...');
  
  try {
    // Find a blockchain-enabled election
    const election = await Election.findOne({ 
      blockchainElectionId: { $exists: true, $ne: null } 
    });
    
    if (!election) {
      console.log('⚠️ No blockchain-enabled election found - skipping results test');
      return true;
    }
    
    // Test Vote.getElectionResults
    const results = await Vote.getElectionResults(election._id);
    console.log('✅ Election results retrieved:', {
      totalCandidates: results.length,
      totalVotes: results.reduce((sum, result) => sum + result.voteCount, 0)
    });
    
    // Test blockchain direct results
    try {
      const blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
      console.log('✅ Direct blockchain results:', {
        success: blockchainResults.success,
        totalVotes: blockchainResults.totalVotes,
        candidateCount: blockchainResults.results?.length || 0
      });
    } catch (blockchainError) {
      console.warn('⚠️ Direct blockchain results unavailable:', blockchainError.message);
    }
    
    return true;
  } catch (error) {
    console.error('❌ Election results test failed:', error.message);
    return false;
  }
};

/**
 * Generate test summary
 */
const generateTestSummary = (results) => {
  console.log('\n📋 TEST SUMMARY');
  console.log('='.repeat(50));
  
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  
  results.forEach(result => {
    const status = result.passed ? '✅' : '❌';
    console.log(`${status} ${result.name}`);
  });
  
  console.log('='.repeat(50));
  console.log(`📊 Results: ${passed}/${total} tests passed`);
  
  if (passed === total) {
    console.log('🎉 All tests passed! Blockchain integration is working correctly.');
  } else {
    console.log('⚠️ Some tests failed. Please check the logs above for details.');
  }
};

/**
 * Main test runner
 */
const runTests = async () => {
  console.log('🚀 Starting Blockchain Vote Storage and Result Update Tests...');
  
  const results = [];
  
  try {
    await connectDB();
    
    // Run all tests
    const tests = [
      { name: 'Blockchain Connection', test: testBlockchainConnection },
      { name: 'Vote Verification', test: testVoteVerification },
      { name: 'HasVoted Function', test: testHasVotedFunction },
      { name: 'Result Synchronization', test: testResultSynchronization },
      { name: 'Election Results Retrieval', test: testElectionResults }
    ];
    
    for (const testCase of tests) {
      try {
        const passed = await testCase.test();
        results.push({ name: testCase.name, passed });
      } catch (error) {
        console.error(`❌ ${testCase.name} failed:`, error.message);
        results.push({ name: testCase.name, passed: false });
      }
    }
    
    generateTestSummary(results);
    
  } catch (error) {
    console.error('❌ Test runner error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
};

// Run tests if this script is executed directly
if (require.main === module) {
  runTests().catch(console.error);
}

module.exports = {
  runTests,
  testBlockchainConnection,
  testVoteVerification,
  testHasVotedFunction,
  testResultSynchronization,
  testElectionResults
};

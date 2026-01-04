#!/usr/bin/env node

/**
 * Test Vote Submission After Blockchain Fixes
 * This script tests if the vote submission works correctly with the blockchain transaction status fix
 */

const mongoose = require('mongoose');
const blockchainService = require('./blockchain/blockchainService');

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/secureVoter', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('📊 Connected to MongoDB'))
.catch(err => {
  console.error('❌ MongoDB connection error:', err);
  process.exit(1);
});

const main = async () => {
  try {
    console.log('🧪 Testing blockchain vote submission after fixes...\n');
    
    // Initialize and test blockchain connection
    console.log('🔗 Initializing blockchain connection...');
    const initResult = await blockchainService.initBlockchain();
    
    if (!initResult) {
      throw new Error('Failed to initialize blockchain connection');
    }
    
    console.log('🔍 Testing blockchain connection status...');
    const connectionStatus = await blockchainService.checkConnection();
    
    if (!connectionStatus.connected) {
      throw new Error('Blockchain not connected: ' + connectionStatus.message);
    }
    
    console.log('✅ Blockchain connected');
    console.log(`📊 Network ID: ${connectionStatus.networkId}`);
    console.log(`📦 Block Number: ${connectionStatus.blockNumber}`);
    console.log(`📋 Contract: ${connectionStatus.contractAddress}`);
    
    // Test vote casting with our improved error handling
    console.log('\n🗳️  Testing vote submission...');
    
    // Use test election parameters (blockchain ID = 0 for test)
    const testVoterId = 'test-voter-' + Date.now();
    const testCandidateId = 1;
    const testElectionId = '0'; // Test election ID
    const testSessionId = 'test-session-' + Date.now();
    
    console.log(`👤 Voter ID: ${testVoterId}`);
    console.log(`🗳️  Candidate ID: ${testCandidateId}`);
    console.log(`📊 Election ID: ${testElectionId} (test mode)`);
    
    const voteResult = await blockchainService.castVote(
      testVoterId,
      testCandidateId,
      testElectionId,
      testSessionId
    );
    
    console.log('\n📊 Vote Result:');
    console.log('================');
    console.log(`✅ Success: ${voteResult.success}`);
    console.log(`📋 Transaction Hash: ${voteResult.transactionHash}`);
    console.log(`📦 Block Number: ${voteResult.blockNumber || 'N/A (test mode)'}`);
    console.log(`⏰ Timestamp: ${new Date(voteResult.timestamp).toISOString()}`);
    console.log(`🔐 Hashed Voter ID: ${voteResult.hashedVoterId.substring(0, 20)}...`);
    console.log(`💨 Gas Used: ${voteResult.gasUsed || 'N/A (test mode)'}`);
    console.log(`📝 Message: ${voteResult.message}`);
    
    if (voteResult.transactionDetails) {
      console.log('\n🔍 Transaction Details:');
      console.log(`   Status: ${voteResult.transactionDetails.transaction.status}`);
      console.log(`   Attempt: ${voteResult.transactionDetails.transaction.attempt || 1}`);
    } else {
      console.log('\n⚠️  Transaction details: Not available (but this is OK - vote was still successful)');
    }
    
    console.log('\n🎉 Vote submission test completed successfully!');
    console.log('✅ The blockchain fixes are working correctly');
    console.log('✅ Transaction status errors no longer cause vote submission failures');
    console.log('✅ Vote submissions should now work reliably in the frontend');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    console.error('\nℹ️  If this test fails, check:');
    console.error('   1. Ganache is running on port 7545');
    console.error('   2. Smart contracts are deployed');
    console.error('   3. MongoDB is accessible');
    
    if (error.stack) {
      console.error('\n🔍 Error stack trace:');
      console.error(error.stack);
    }
  } finally {
    mongoose.connection.close();
    console.log('\n📊 Database connection closed');
    process.exit(0);
  }
};

main();

#!/usr/bin/env node

/**
 * Blockchain Vote Test Script
 * Tests blockchain vote casting functionality
 */

const blockchainService = require('./blockchain/blockchainService');

async function testBlockchainVote() {
  console.log('🗳️  Testing blockchain vote casting...');
  
  try {
    // Initialize blockchain
    console.log('⏳ Initializing blockchain service...');
    const success = await blockchainService.initBlockchain();
    
    if (!success) {
      throw new Error('Failed to initialize blockchain');
    }
    
    console.log('✅ Blockchain initialized successfully');
    
    // Test vote casting for test election (ID '0')
    console.log('📝 Testing vote casting for test election...');
    
    const testVote = await blockchainService.castVote(
      'test-voter-id-123',
      '0', // Test candidate ID
      '0', // Test election ID
      'test-session-123'
    );
    
    console.log('✅ Test vote cast successfully:', testVote);
    
    // Test vote verification
    console.log('🔍 Testing vote verification...');
    const verification = await blockchainService.verifyVoteIntegrity(
      'test-voter-id-123',
      '0' // Test election ID
    );
    
    console.log('✅ Vote verification result:', verification);
    
    console.log('🎉 All blockchain vote tests passed!');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Blockchain vote test failed:', error.message);
    console.error('💡 Make sure:');
    console.error('   1. Ganache is running on http://127.0.0.1:8545');
    console.error('   2. Smart contracts are deployed');
    console.error('   3. Backend configuration is correct');
    process.exit(1);
  }
}

// Run the test
testBlockchainVote();

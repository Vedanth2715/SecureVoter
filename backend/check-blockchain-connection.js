#!/usr/bin/env node

/**
 * Blockchain Connection Check Utility
 * Tests and initializes blockchain connection
 */

const blockchainService = require('./blockchain/blockchainService');

async function checkBlockchainConnection() {
  console.log('🔗 Checking blockchain connection...');
  
  try {
    // Initialize blockchain
    console.log('⏳ Initializing blockchain service...');
    const success = await blockchainService.initBlockchain();
    
    if (success) {
      console.log('✅ Blockchain connection successful!');
      
      // Check connection status
      const status = await blockchainService.checkConnection();
      console.log('📊 Connection status:', JSON.stringify(status, null, 2));
      
      process.exit(0);
    } else {
      console.error('❌ Blockchain initialization failed');
      console.error('💡 Make sure:');
      console.error('   1. Ganache is running on http://127.0.0.1:8545');
      console.error('   2. Smart contracts are compiled and deployed');
      console.error('   3. Network configuration is correct');
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error checking blockchain connection:', error.message);
    console.error('💡 Troubleshooting steps:');
    console.error('   1. Start Ganache: ganache-cli --port 8545 --networkId 1337');
    console.error('   2. Deploy contracts: cd blockchain && truffle migrate --reset');
    console.error('   3. Check environment variables in .env file');
    process.exit(1);
  }
}

// Run the check
checkBlockchainConnection();

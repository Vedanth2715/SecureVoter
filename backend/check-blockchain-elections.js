const mongoose = require('mongoose');

async function checkBlockchainElections() {
  try {
    console.log('=== CHECKING BLOCKCHAIN ELECTIONS ===\n');
    
    const blockchainService = require('./blockchain/blockchainService');
    
    // Initialize blockchain connection
    console.log('Initializing blockchain...');
    await blockchainService.initBlockchain();
    
    // Check connection
    const connectionStatus = await blockchainService.checkConnection();
    console.log('Connection status:', connectionStatus);
    
    if (!connectionStatus.connected) {
      throw new Error('Blockchain not connected');
    }
    
    // Try to check elections with IDs 1-10
    console.log('\n=== CHECKING ELECTIONS ON BLOCKCHAIN ===');
    for (let i = 1; i <= 10; i++) {
      try {
        console.log(`\nChecking election ID ${i}:`);
        const electionResults = await blockchainService.getElectionResults(i.toString());
        console.log(`✅ Election ${i} found:`, {
          name: electionResults.election.name,
          isActive: electionResults.election.isActive,
          totalVotes: electionResults.totalVotes
        });
      } catch (error) {
        console.log(`❌ Election ${i}: ${error.message}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    process.exit();
  }
}

checkBlockchainElections();

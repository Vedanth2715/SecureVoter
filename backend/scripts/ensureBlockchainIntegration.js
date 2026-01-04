#!/usr/bin/env node

/**
 * Ensure Blockchain Integration Script
 * Makes sure all elections and candidates have proper blockchain IDs
 */

const mongoose = require('mongoose');
const blockchainIntegrationService = require('../services/blockchainIntegrationService');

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
    console.log('🚀 Starting blockchain integration check...\n');
    
    // Setup complete blockchain integration
    const result = await blockchainIntegrationService.setupCompleteBlockchainIntegration();
    
    if (result.success) {
      console.log('\n✅ Blockchain integration completed successfully!');
      console.log('📊 Summary:');
      console.log(`   Elections processed: ${result.summary.totalElections}`);
      console.log(`   Elections with blockchain IDs: ${result.summary.successfulElections}`);
      console.log(`   Candidates processed: ${result.summary.totalCandidates}`);
      console.log(`   Candidates with blockchain IDs: ${result.summary.successfulCandidates}`);
      
      if (result.elections.failed > 0 || result.candidates.failed > 0) {
        console.log('\n⚠️  Some items failed blockchain integration:');
        console.log(`   Failed elections: ${result.elections.failed}`);
        console.log(`   Failed candidates: ${result.candidates.failed}`);
      }
    } else {
      console.log('\n❌ Blockchain integration failed:', result.error);
    }
    
  } catch (error) {
    console.error('\n❌ Error during blockchain integration:', error);
  } finally {
    mongoose.connection.close();
    console.log('\n📊 Database connection closed');
  }
};

main();

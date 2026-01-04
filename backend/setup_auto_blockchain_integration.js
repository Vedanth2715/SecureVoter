/**
 * Setup Automatic Blockchain Integration Script
 * Run this script to enable automatic blockchain integration for all elections and candidates
 */

require('dotenv').config();
const mongoose = require('mongoose');
const blockchainIntegrationService = require('./services/blockchainIntegrationService');

async function setupAutoBlockchainIntegration() {
  try {
    console.log('🚀 Setting up automatic blockchain integration for SecureVoter...\n');
    
    // Connect to MongoDB
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/securevoter', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB\n');
    
    // Run complete blockchain integration setup
    console.log('🔗 Starting comprehensive blockchain integration setup...');
    const result = await blockchainIntegrationService.setupCompleteBlockchainIntegration();
    
    if (result.success) {
      console.log('\n🎉 SUCCESS: Automatic blockchain integration setup completed!');
      console.log('📊 Summary:');
      console.log(`   Elections processed: ${result.summary.totalElections}`);
      console.log(`   Elections with blockchain: ${result.summary.successfulElections}`);
      console.log(`   Candidates processed: ${result.summary.totalCandidates}`);
      console.log(`   Candidates with blockchain: ${result.summary.successfulCandidates}`);
      
      if (result.elections.results && result.elections.results.length > 0) {
        console.log('\n📋 Election Integration Results:');
        result.elections.results.forEach(election => {
          const status = election.success ? '✅' : '❌';
          console.log(`   ${status} ${election.electionName}: ${election.success ? `Blockchain ID ${election.blockchainElectionId}` : election.error}`);
        });
      }
      
      if (result.candidates.results && result.candidates.results.length > 0) {
        console.log('\n👥 Candidate Integration Results:');
        result.candidates.results.forEach(candidate => {
          const status = candidate.success ? '✅' : '❌';
          console.log(`   ${status} ${candidate.candidateName} (${candidate.electionName}): ${candidate.success ? `Blockchain ID ${candidate.blockchainCandidateId}` : candidate.error}`);
        });
      }
      
      console.log('\n🔮 Future Impact:');
      console.log('   ✅ All NEW elections will automatically integrate with blockchain');
      console.log('   ✅ All NEW candidates will automatically integrate with blockchain');
      console.log('   ✅ Voting system is now fully blockchain-enabled');
      console.log('   ✅ All votes will be recorded on blockchain for transparency');
      
    } else {
      console.error('\n❌ FAILED: Blockchain integration setup failed');
      console.error('Error:', result.error);
    }
    
  } catch (error) {
    console.error('\n❌ FATAL ERROR:', error.message);
    console.error('Stack trace:', error.stack);
  } finally {
    // Close MongoDB connection
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
    console.log('🎯 Script execution completed');
    process.exit(0);
  }
}

// Check if script is run directly
if (require.main === module) {
  console.log('🔗 SecureVoter Automatic Blockchain Integration Setup');
  console.log('====================================================\n');
  
  setupAutoBlockchainIntegration()
    .catch(error => {
      console.error('❌ Script failed:', error.message);
      process.exit(1);
    });
}

module.exports = { setupAutoBlockchainIntegration };

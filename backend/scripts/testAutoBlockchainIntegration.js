#!/usr/bin/env node

/**
 * Test Automatic Blockchain Integration
 * Creates a new election and candidate to verify blockchain IDs are generated automatically
 */

const mongoose = require('mongoose');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');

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
    console.log('🧪 Testing automatic blockchain integration...\n');
    
    // Get or create admin user for the test
    const Admin = require('../models/Admin');
    let admin = await Admin.findOne({ role: 'super_admin' });
    if (!admin) {
      console.log('Creating admin user for test...');
      admin = await Admin.create({
        username: 'TEST_ADMIN',
        email: 'test@securevoter.com',
        name: 'Test Admin',
        role: 'super_admin',
        password: 'test123', // This will be hashed automatically
        isVerified: true
      });
    }
    
    console.log('✅ Admin user ready');
    
    // 1. Create a new election
    console.log('\n📝 Creating new election...');
    const electionData = {
      name: `Auto Test Election ${Date.now()}`,
      description: 'Testing automatic blockchain integration for elections',
      startTime: new Date(),
      endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      status: 'active',
      createdBy: admin._id
    };
    
    const election = await Election.create(electionData);
    console.log(`✅ Election created: ${election.name}`);
    console.log(`📍 Election ID: ${election._id}`);
    
    // Wait a moment for post-save middleware to complete
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Check if blockchain ID was assigned
    const updatedElection = await Election.findById(election._id);
    console.log(`🔗 Blockchain Election ID: ${updatedElection.blockchainElectionId || 'NOT YET ASSIGNED'}`);
    
    // 2. Create a new candidate for this election
    console.log('\n👤 Creating new candidate...');
    const candidateData = {
      name: 'Auto Test Candidate',
      fullName: 'Automatic Test Candidate Full Name',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'other',
      email: 'testcandidate@example.com',
      phone: '1234567890',
      address: '123 Test Street, Test City, Test State 12345',
      election: election._id,
      electionRole: 'president',
      candidateNumber: `AUTO${Date.now()}`,
      symbol: '🤖',
      party: {
        name: 'Automation Party',
        symbol: '⚙️',
        color: '#FF6B35'
      },
      campaignSlogan: 'Testing the Future!',
      campaignDescription: 'A candidate created to test automatic blockchain integration',
      status: 'approved', // This should trigger blockchain integration
      createdBy: admin._id
    };
    
    const candidate = await Candidate.create(candidateData);
    console.log(`✅ Candidate created: ${candidate.name}`);
    console.log(`📍 Candidate ID: ${candidate._id}`);
    
    // Wait a moment for post-save middleware to complete
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Check if blockchain ID was assigned
    const updatedCandidate = await Candidate.findById(candidate._id);
    console.log(`🔗 Blockchain Candidate ID: ${updatedCandidate.blockchainCandidateId || 'NOT YET ASSIGNED'}`);
    
    // 3. Summary
    console.log('\n📊 Test Results Summary:');
    console.log('================================');
    console.log(`Election "${updatedElection.name}":`);
    console.log(`  Database ID: ${updatedElection._id}`);
    console.log(`  Blockchain ID: ${updatedElection.blockchainElectionId || 'MISSING ❌'}`);
    console.log(`  Status: ${updatedElection.blockchainElectionId ? 'SUCCESS ✅' : 'FAILED ❌'}`);
    
    console.log(`\nCandidate "${updatedCandidate.name}":`);
    console.log(`  Database ID: ${updatedCandidate._id}`);
    console.log(`  Blockchain ID: ${updatedCandidate.blockchainCandidateId || 'MISSING ❌'}`);
    console.log(`  Status: ${updatedCandidate.blockchainCandidateId ? 'SUCCESS ✅' : 'FAILED ❌'}`);
    
    const success = updatedElection.blockchainElectionId && updatedCandidate.blockchainCandidateId;
    console.log(`\n🎯 Overall Test Result: ${success ? 'SUCCESS ✅' : 'PARTIAL/FAILED ⚠️'}`);
    
    if (success) {
      console.log('\n🎉 Automatic blockchain integration is working correctly!');
      console.log('All new elections and candidates will automatically get blockchain IDs.');
    } else {
      console.log('\n⚠️  Some issues detected with automatic blockchain integration.');
      console.log('Check the blockchain service and model middleware.');
    }
    
  } catch (error) {
    console.error('\n❌ Error during test:', error);
  } finally {
    mongoose.connection.close();
    console.log('\n📊 Database connection closed');
  }
};

main();

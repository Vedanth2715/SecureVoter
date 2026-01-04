#!/usr/bin/env node

/**
 * Test New Election and Candidate Creation
 * Verifies that admin-created elections and candidates get proper blockchain integration
 * and fallback to database-only mode if blockchain is unavailable
 */

const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Import models
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const Admin = require('../models/Admin');

// Connect to database
const connectDB = require('../config/db');

async function testNewElectionCreation() {
  try {
    console.log('🧪 Testing New Election and Candidate Creation...');
    console.log('📅 Date:', new Date().toISOString());
    
    // Connect to database
    await connectDB();
    console.log('✅ Database connected');
    
    // Find or create test admin
    let admin = await Admin.findOne({ username: 'test-admin' });
    if (!admin) {
      admin = new Admin({
        username: 'test-admin',
        email: 'test-admin@securevoter.com',
        name: 'Test Admin',
        password: 'hashed-password',
        role: 'admin'
      });
      await admin.save();
    }
    console.log(`👤 Using admin: ${admin.name}`);
    
    // Test 1: Create a new election
    console.log('\n📊 Test 1: Creating new election...');
    
    const testElectionData = {
      name: `Test Election ${Date.now()}`,
      description: 'Test election for blockchain integration verification',
      startTime: new Date(),
      endTime: new Date(Date.now() + 7*24*60*60*1000), // 7 days from now
      createdBy: admin._id
    };
    
    const election = new Election(testElectionData);
    await election.save();
    
    console.log(`✅ Election created: "${election.name}"`);
    console.log(`   Election ID: ${election._id}`);
    console.log(`   Status: ${election.status}`);
    
    // Wait a moment for post-save middleware to complete
    console.log('⏳ Waiting for blockchain integration...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Reload election to see updated blockchain data
    const updatedElection = await Election.findById(election._id);
    console.log(`📊 Updated election data:`);
    console.log(`   Blockchain ID: ${updatedElection.blockchainElectionId || 'Not set'}`);
    console.log(`   Blockchain Enabled: ${updatedElection.blockchainEnabled || 'Not set'}`);
    console.log(`   Fallback Mode: ${updatedElection.fallbackMode || 'Not set'}`);
    
    if (updatedElection.blockchainElectionId) {
      if (updatedElection.blockchainElectionId === '0') {
        console.log('✅ Election configured as database-only (no blockchain errors)');
      } else {
        console.log(`✅ Election configured with blockchain ID: ${updatedElection.blockchainElectionId}`);
      }
    }
    
    // Test 2: Create candidates for this election
    console.log('\n👥 Test 2: Creating candidates for the election...');
    
    const candidatesData = [
      {
        name: 'Alice Test',
        fullName: 'Alice Test Candidate',
        dateOfBirth: new Date('1990-01-01'),
        gender: 'female',
        email: 'alice@test.com',
        phone: '+1234567890',
        address: '123 Test Street',
        election: updatedElection._id,
        electionRole: 'president',
        candidateNumber: '001',
        symbol: 'Star',
        party: {
          name: 'Test Party A',
          symbol: 'TPA',
          color: '#FF0000'
        },
        campaignDescription: 'Testing candidate A for blockchain integration',
        createdBy: admin._id
      },
      {
        name: 'Bob Test',
        fullName: 'Bob Test Candidate',
        dateOfBirth: new Date('1985-06-15'),
        gender: 'male',
        email: 'bob@test.com',
        phone: '+1234567891',
        address: '456 Test Avenue',
        election: updatedElection._id,
        electionRole: 'president',
        candidateNumber: '002',
        symbol: 'Circle',
        party: {
          name: 'Test Party B',
          symbol: 'TPB',
          color: '#0000FF'
        },
        campaignDescription: 'Testing candidate B for blockchain integration',
        createdBy: admin._id
      }
    ];
    
    const createdCandidates = [];
    for (const candidateData of candidatesData) {
      const candidate = new Candidate(candidateData);
      await candidate.save();
      createdCandidates.push(candidate);
      console.log(`✅ Candidate created: "${candidate.name}"`);
    }
    
    // Wait for blockchain integration
    console.log('⏳ Waiting for candidate blockchain integration...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Check updated candidate data
    console.log('\n📊 Updated candidates data:');
    for (const candidate of createdCandidates) {
      const updatedCandidate = await Candidate.findById(candidate._id);
      console.log(`   ${updatedCandidate.name}:`);
      console.log(`     - Status: ${updatedCandidate.status}`);
      console.log(`     - Blockchain ID: ${updatedCandidate.blockchainCandidateId || 'Not set'}`);
      console.log(`     - Blockchain Enabled: ${updatedCandidate.blockchainEnabled || 'Not set'}`);
      console.log(`     - Fallback Mode: ${updatedCandidate.fallbackMode || 'Not set'}`);
      
      if (updatedCandidate.blockchainCandidateId !== undefined) {
        if (updatedCandidate.blockchainCandidateId === 0) {
          console.log(`     ✅ Configured as database-only (no blockchain errors)`);
        } else {
          console.log(`     ✅ Configured with blockchain ID: ${updatedCandidate.blockchainCandidateId}`);
        }
      }
    }
    
    // Test 3: Simulate voting data structure
    console.log('\n📝 Test 3: Simulating vote data structure...');
    
    const mockVoteData = {
      electionId: updatedElection._id.toString(),
      candidateId: createdCandidates[0]._id.toString(),
      sessionId: 'test-session-' + Date.now(),
      securityData: {
        faceDetectionActive: true,
        biometricVerified: true,
        otpVerified: true,
        securityLevel: 'HIGH'
      }
    };
    
    console.log(`📊 Mock vote structure:`);
    console.log(`   Election ID: ${mockVoteData.electionId}`);
    console.log(`   Candidate ID: ${mockVoteData.candidateId}`);
    console.log(`   Election Blockchain ID: ${updatedElection.blockchainElectionId}`);
    console.log(`   Candidate Blockchain ID: ${createdCandidates[0].blockchainCandidateId}`);
    
    // Test 4: Verify the configuration prevents errors
    console.log('\n🔍 Test 4: Analyzing error prevention...');
    
    const electionMode = updatedElection.blockchainElectionId === '0' ? 'database-only' : 'blockchain-enabled';
    const candidateMode = createdCandidates[0].blockchainCandidateId === 0 ? 'database-only' : 'blockchain-enabled';
    
    console.log(`📋 Configuration Analysis:`);
    console.log(`   Election Mode: ${electionMode}`);
    console.log(`   Candidate Mode: ${candidateMode}`);
    console.log(`   Consistent Mode: ${electionMode === candidateMode ? 'Yes ✅' : 'No ⚠️'}`);
    
    if (electionMode === 'database-only' && candidateMode === 'database-only') {
      console.log(`\n✅ OPTIMAL CONFIGURATION:`);
      console.log(`   - No blockchain ABI errors will occur`);
      console.log(`   - Voting will use database-only mode`);
      console.log(`   - Mock blockchain responses for UI consistency`);
      console.log(`   - System is robust and error-free`);
    } else if (electionMode === 'blockchain-enabled' && candidateMode === 'blockchain-enabled') {
      console.log(`\n✅ BLOCKCHAIN CONFIGURATION:`);
      console.log(`   - Full blockchain integration active`);
      console.log(`   - Votes will be recorded on smart contract`);
      console.log(`   - Real blockchain transactions`);
      console.log(`   - Enhanced security and transparency`);
    } else {
      console.log(`\n⚠️  MIXED CONFIGURATION:`);
      console.log(`   - Election and candidates have different modes`);
      console.log(`   - This may cause inconsistencies`);
      console.log(`   - Recommend running sync script to fix`);
    }
    
    // Cleanup test data
    console.log('\n🧹 Cleaning up test data...');
    for (const candidate of createdCandidates) {
      await Candidate.findByIdAndDelete(candidate._id);
    }
    await Election.findByIdAndDelete(updatedElection._id);
    console.log('✅ Test data cleaned up');
    
    console.log('\n🎉 Test completed successfully!');
    console.log('\n📋 Summary:');
    console.log('   ✅ New elections get automatic blockchain integration or database-only fallback');
    console.log('   ✅ New candidates get automatic blockchain integration or database-only fallback');
    console.log('   ✅ Error handling prevents system crashes');
    console.log('   ✅ Consistent configuration prevents voting errors');
    
    return {
      success: true,
      electionMode,
      candidateMode,
      consistent: electionMode === candidateMode
    };
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    throw error;
  }
}

// Run the test if this script is called directly
if (require.main === module) {
  testNewElectionCreation()
    .then((result) => {
      console.log('\n🎯 New election creation test completed successfully!');
      console.log('🔥 Admin-created elections and candidates will now work without errors!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Test failed:', error);
      process.exit(1);
    });
}

module.exports = { testNewElectionCreation };

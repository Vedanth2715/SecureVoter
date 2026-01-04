#!/usr/bin/env node

const mongoose = require('mongoose');
const axios = require('axios');
require('dotenv').config();

const BASE_URL = 'http://localhost:5001';

async function testAdminResults() {
  try {
    console.log('🔍 Testing Admin Dashboard Results...\n');

    // Step 1: Login as admin to get token
    console.log('1️⃣ Logging in as admin...');
    const loginResponse = await axios.post(`${BASE_URL}/api/auth/admin-login`, {
      username: 'admin',
      password: 'admin123'
    });

    if (!loginResponse.data.success) {
      console.error('❌ Admin login failed:', loginResponse.data.message);
      return;
    }

    const adminToken = loginResponse.data.token;
    console.log('✅ Admin login successful');

    // Step 2: Test blockchain results endpoint
    console.log('\n2️⃣ Fetching blockchain results...');
    const resultsResponse = await axios.get(
      `${BASE_URL}/api/admin/elections/68d3c069e54981996c760620/blockchain-results`,
      {
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      }
    );

    if (resultsResponse.data.success) {
      console.log('✅ Blockchain results retrieved successfully!');
      console.log('\n📊 ELECTION RESULTS:');
      console.log('='.repeat(50));
      console.log(`Election: ${resultsResponse.data.election.name}`);
      console.log(`Status: ${resultsResponse.data.election.status}`);
      console.log(`Total Votes: ${resultsResponse.data.statistics.totalVotes}`);
      console.log(`Total Candidates: ${resultsResponse.data.statistics.totalCandidates}`);
      console.log(`Blockchain Confirmed: ${resultsResponse.data.statistics.blockchainConfirmed}`);
      
      console.log('\n🏆 CANDIDATE RESULTS:');
      resultsResponse.data.results.forEach((candidate, index) => {
        const position = index + 1;
        const emoji = position === 1 ? '🥇' : position === 2 ? '🥈' : position === 3 ? '🥉' : '📊';
        console.log(`${emoji} ${position}. ${candidate.name} (${candidate.party?.name || 'No Party'})`);
        console.log(`   Votes: ${candidate.voteCount} (${candidate.percentage}%)`);
        console.log(`   Blockchain ID: ${candidate.blockchainCandidateId}`);
      });

      if (resultsResponse.data.winners.length > 0) {
        console.log('\n🎉 WINNERS:');
        resultsResponse.data.winners.forEach(winner => {
          console.log(`🏆 ${winner.name} - ${winner.voteCount} votes`);
        });
      }

      console.log('\n📋 BLOCKCHAIN VERIFICATION:');
      console.log(`Blockchain Election ID: ${resultsResponse.data.blockchainElection.electionId}`);
      console.log(`Contract Election Name: ${resultsResponse.data.blockchainElection.name}`);
      console.log(`Contract Active: ${resultsResponse.data.blockchainElection.isActive}`);
      console.log(`Contract Total Votes: ${resultsResponse.data.statistics.totalVotes}`);

    } else {
      console.log('❌ Failed to fetch blockchain results:', resultsResponse.data.message);
    }

    // Step 3: Test regular database results endpoint
    console.log('\n3️⃣ Fetching database results...');
    const dbResultsResponse = await axios.get(
      `${BASE_URL}/api/admin/elections/68d3c069e54981996c760620/results`,
      {
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      }
    );

    if (dbResultsResponse.data.success) {
      console.log('✅ Database results retrieved successfully!');
      console.log('\n📊 DATABASE RESULTS COMPARISON:');
      console.log(`Database Total Votes: ${dbResultsResponse.data.statistics?.totalVotes || 0}`);
      console.log(`Blockchain Total Votes: ${resultsResponse.data.statistics.totalVotes}`);
      console.log(`Sync Status: ${dbResultsResponse.data.statistics?.totalVotes === resultsResponse.data.statistics.totalVotes ? '✅ SYNCED' : '❌ OUT OF SYNC'}`);
    } else {
      console.log('❌ Failed to fetch database results:', dbResultsResponse.data.message);
    }

    console.log('\n🎉 Admin dashboard results testing completed!');

  } catch (error) {
    console.error('❌ Error testing admin results:', error.response?.data?.message || error.message);
  }
}

testAdminResults();

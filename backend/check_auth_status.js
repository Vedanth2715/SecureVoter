#!/usr/bin/env node

const axios = require('axios');

const BASE_URL = 'http://localhost:5001';
const VOTER_ID = '68d30d19979cf27a4eadc81b';
const MOBILE_NUMBER = '9019089411';

async function checkAuthenticationStatus() {
    console.log('🔍 SecureVoter Authentication Status Check\n');
    
    try {
        // Step 1: Check if voter exists and details
        console.log('1️⃣ Checking voter registration...');
        const voterCheck = await axios.post(`${BASE_URL}/api/auth/verify-voter`, {
            voterId: VOTER_ID
        });
        
        if (voterCheck.data.success) {
            console.log('✅ Voter found:');
            console.log(`   Name: ${voterCheck.data.voter.name}`);
            console.log(`   Phone: ${voterCheck.data.voter.phoneDisplay}`);
            console.log(`   Status: ${voterCheck.data.voter.status}`);
            console.log(`   Face Registered: ${voterCheck.data.voter.faceRegistered}`);
        } else {
            console.log('❌ Voter not found');
            return;
        }
        
        // Step 2: Test if we can access protected routes (voting)
        console.log('\n2️⃣ Testing vote submission without authentication...');
        try {
            await axios.post(`${BASE_URL}/api/voter/submit-vote`, {
                electionId: "68d3c069e54981996c760620",
                candidateId: "68cbf80c1e8027f2d7d5c84a",
                sessionId: "test-session",
                securityData: { voterId: VOTER_ID }
            });
        } catch (error) {
            if (error.response?.status === 401) {
                console.log('✅ Expected: 401 Unauthorized (Access token required)');
                console.log('   This confirms authentication is properly enforced');
            } else {
                console.log('❓ Unexpected response:', error.response?.status, error.response?.data?.message);
            }
        }
        
        // Step 3: Show what needs to be done
        console.log('\n🔧 AUTHENTICATION REQUIRED');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('To vote successfully, the user must complete these steps:');
        console.log();
        console.log('1. 🌐 Open the frontend: http://localhost:3000');
        console.log('2. 📝 Navigate to Voter Login');
        console.log('3. 🆔 Enter Voter ID:', VOTER_ID);
        console.log('4. 📱 Enter Mobile Number:', MOBILE_NUMBER);
        console.log('5. 👤 Complete Face Verification (camera)');
        console.log('6. 📲 Complete OTP Verification (check mobile)');
        console.log('7. 🎫 JWT token will be stored automatically');
        console.log('8. 🗳️  Voting will now work!');
        console.log();
        console.log('💡 The 500 error occurs because voting requires a JWT token');
        console.log('   from completing the authentication flow above.');
        
        // Step 4: Check server health
        console.log('\n3️⃣ Checking server status...');
        const healthCheck = await axios.get(`${BASE_URL}/health`);
        console.log('✅ Backend server is healthy');
        console.log(`   Status: ${healthCheck.data.status}`);
        console.log(`   Database: ${healthCheck.data.database}`);
        console.log(`   Blockchain: ${healthCheck.data.blockchain}`);
        
    } catch (error) {
        console.error('❌ Error checking authentication status:');
        if (error.code === 'ECONNREFUSED') {
            console.error('   Backend server is not running on http://localhost:5001');
            console.error('   Please start the server with: npm start');
        } else {
            console.error('  ', error.message);
        }
    }
}

checkAuthenticationStatus();

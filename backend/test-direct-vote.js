#!/usr/bin/env node

const axios = require('axios');

async function testDirectVote() {
    try {
        console.log('🧪 Testing direct vote submission to backend...');
        
        // First, get election and candidate info
        const BASE_URL = 'http://localhost:5001';
        
        // Get a test voter and generate a token (simplified for testing)
        const testVoterID = '68bed38199fd75a5d3a09197'; // John Doe
        const electionId = '68d31ed704f264cbed955aae'; // Student Council
        
        // Create a test token (this would normally come from authentication)
        const jwt = require('jsonwebtoken');
        const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_here';
        
        const testToken = jwt.sign({
            id: testVoterID,
            userType: 'voter',
            name: 'John Doe'
        }, JWT_SECRET, { expiresIn: '1h' });
        
        console.log('✅ Test token generated');
        
        // Get candidates for the election
        const mongoose = require('mongoose');
        require('dotenv').config();
        
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/secureVoter');
        
        const Candidate = require('./models/Candidate');
        const candidates = await Candidate.find({ election: electionId });
        
        if (candidates.length === 0) {
            throw new Error('No candidates found for this election');
        }
        
        const testCandidateId = candidates[0]._id;
        console.log('✅ Using candidate:', candidates[0].name, '(' + testCandidateId + ')');
        
        // Prepare vote data
        const voteData = {
            sessionId: 'test_session_' + Date.now(),
            electionId: electionId,
            candidateId: testCandidateId.toString(),
            securityData: {
                faceDetectionActive: true,
                biometricVerified: true,
                otpVerified: true,
                securityLevel: 'HIGH'
            }
        };
        
        console.log('📤 Submitting vote:', JSON.stringify(voteData, null, 2));
        
        // Submit vote
        const response = await axios.post(`${BASE_URL}/api/voter/submit-vote`, voteData, {
            headers: {
                'Authorization': `Bearer ${testToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('✅ Vote submission successful!');
        console.log('📊 Response:', JSON.stringify(response.data, null, 2));
        
        await mongoose.disconnect();
        
    } catch (error) {
        console.error('❌ Vote submission failed:', error.response?.data?.message || error.message);
        if (error.response?.data) {
            console.error('🔍 Error details:', JSON.stringify(error.response.data, null, 2));
        }
        process.exit(1);
    }
}

testDirectVote();

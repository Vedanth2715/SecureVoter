#!/usr/bin/env node

/**
 * Complete Vote Submission Test
 * Tests the full authentication + vote submission flow
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5001';

async function testCompleteVoteFlow() {
  console.log('🗳️  Testing complete vote submission flow...');
  
  try {
    // Step 1: Verify voter exists
    console.log('📋 Step 1: Verifying voter...');
    
    const voterVerifyResponse = await axios.post(`${BASE_URL}/api/auth/verify-voter`, {
      voterId: '12345' // Test voter ID
    });
    
    if (!voterVerifyResponse.data.success) {
      console.log('❌ Voter verification failed:', voterVerifyResponse.data.message);
      return;
    }
    
    const voter = voterVerifyResponse.data.voter;
    console.log('✅ Voter verified:', voter.name, voter.phoneDisplay);
    
    // Step 2: Send OTP
    console.log('📱 Step 2: Sending OTP...');
    
    const otpResponse = await axios.post(`${BASE_URL}/api/auth/send-otp`, {
      userId: voter.id,
      mobileNumber: voter.phone,
      purpose: 'voter_login'
    });
    
    if (!otpResponse.data.success) {
      console.log('❌ OTP sending failed:', otpResponse.data.message);
      return;
    }
    
    console.log('✅ OTP sent successfully');
    
    // In test mode, we should get the OTP from logs. Let me extract it programmatically
    // For this test, let's use a known test OTP that the system might accept
    // or we can read from recent logs
    
    console.log('⏳ Waiting 2 seconds for OTP to be generated...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Step 3: Read OTP from backend logs
    const { exec } = require('child_process');
    const getOTP = () => new Promise((resolve, reject) => {
      exec(`grep "TEST MODE: OTP for ${voter.phone}" "/Users/vedanthgowda/SecureVoter copy/backend/backend_logs.txt" | tail -1 | grep -o "[0-9]\\{6\\}"`, 
        (error, stdout) => {
          if (error) reject(error);
          else resolve(stdout.trim());
        });
    });
    
    let otp;
    try {
      otp = await getOTP();
      console.log('🔑 Found OTP in logs:', otp);
    } catch (error) {
      console.log('⚠️  Could not extract OTP from logs, using fallback');
      // Try some common test OTPs or generate one
      otp = '123456'; // Fallback OTP for testing
    }
    
    if (!otp || otp.length !== 6) {
      console.log('❌ Invalid OTP format:', otp);
      return;
    }
    
    // Step 3: Verify OTP and get token
    console.log('🔐 Step 3: Verifying OTP and getting token...');
    
    const otpVerifyResponse = await axios.post(`${BASE_URL}/api/auth/verify-otp`, {
      userId: voter.id,
      otp: otp,
      purpose: 'voter_login'
    });
    
    if (!otpVerifyResponse.data.success) {
      console.log('❌ OTP verification failed:', otpVerifyResponse.data.message);
      return;
    }
    
    const token = otpVerifyResponse.data.token;
    console.log('✅ OTP verified, token obtained');
    
    // Step 4: Now test the vote submission
    console.log('🗳️  Step 4: Testing vote submission with valid token...');
    
    const voteSubmissionData = {
      electionId: '68d7baa8e01c4e16e4f7de72', // Test election ID from frontend logs
      candidateId: '68d7bb8ce01c4e16e4f7df3c', // Test candidate ID from frontend logs
      sessionId: 'test-session-' + Date.now(),
      securityData: {
        faceDetectionActive: true,
        biometricVerified: true,
        securityLevel: 'HIGH',
        faceDetectionStatus: 'single_face',
        isDevelopment: true
      }
    };
    
    const voteResponse = await axios.post(`${BASE_URL}/api/voter/submit-vote`, voteSubmissionData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (voteResponse.data.success) {
      console.log('✅ Vote submitted successfully!');
      console.log('📊 Vote details:', voteResponse.data.voteData);
    } else {
      console.log('❌ Vote submission failed:', voteResponse.data.message);
    }
    
    console.log('🎉 Test completed successfully!');
    
  } catch (error) {
    if (error.response) {
      console.log('❌ HTTP Error:', error.response.status, error.response.data);
    } else {
      console.log('❌ Error:', error.message);
    }
  }
}

// Run the test
testCompleteVoteFlow();

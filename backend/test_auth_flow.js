#!/usr/bin/env node

const axios = require('axios');

const BASE_URL = 'http://localhost:5001';
const TEST_VOTER_ID = '68d30d19979cf27a4eadc81b'; // From the logs

async function testCompleteAuthFlow() {
    try {
        console.log('🔍 Testing complete authentication flow...\n');
        
        // Step 1: Verify voter exists
        console.log('Step 1: Verifying voter...');
        const verifyResponse = await axios.post(`${BASE_URL}/api/auth/verify-voter`, {
            voterId: TEST_VOTER_ID
        });
        
        if (verifyResponse.data.success) {
            console.log('✅ Voter verified:', verifyResponse.data.voter.name);
            console.log('📱 Phone:', verifyResponse.data.voter.phoneDisplay);
        } else {
            console.error('❌ Voter verification failed:', verifyResponse.data.message);
            return;
        }
        
        // Step 2: Generate OTP (simulating successful biometric verification)
        console.log('\nStep 2: Sending OTP...');
        const otpResponse = await axios.post(`${BASE_URL}/api/auth/send-otp`, {
            userId: TEST_VOTER_ID,
            mobileNumber: verifyResponse.data.voter.phone,
            purpose: 'VOTER_LOGIN',
            sessionId: 'test-session-' + Date.now()
        });
        
        if (otpResponse.data.success) {
            console.log('✅ OTP sent successfully');
            console.log('⏰ Expires in:', otpResponse.data.expiresIn, 'seconds');
        } else {
            console.error('❌ OTP sending failed:', otpResponse.data.message);
            return;
        }
        
        // Step 3: Prompt for OTP (in a real app, this would come from user input)
        console.log('\n📝 Please check your phone for the OTP and enter it:');
        const readline = require('readline');
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        rl.question('Enter OTP: ', async (otp) => {
            try {
                console.log('\nStep 3: Verifying OTP...');
                const otpVerifyResponse = await axios.post(`${BASE_URL}/api/auth/verify-otp`, {
                    userId: TEST_VOTER_ID,
                    otp: otp,
                    purpose: 'VOTER_LOGIN',
                    sessionId: 'test-session-' + Date.now()
                });
                
                if (otpVerifyResponse.data.success) {
                    console.log('✅ OTP verified successfully!');
                    console.log('🎟️  JWT Token obtained:', otpVerifyResponse.data.token.substring(0, 50) + '...');
                    
                    // Step 4: Test vote submission with the obtained token
                    console.log('\nStep 4: Testing vote submission with JWT token...');
                    const voteResponse = await axios.post(`${BASE_URL}/api/voter/submit-vote`, {
                        electionId: "68d3c069e54981996c760620",
                        candidateId: "68cbf80c1e8027f2d7d5c84a",
                        sessionId: "test-vote-session-" + Date.now(),
                        securityData: {
                            voterId: TEST_VOTER_ID,
                            faceDetectionActive: true,
                            biometricVerified: true,
                            otpVerified: true,
                            securityLevel: 'MAXIMUM'
                        }
                    }, {
                        headers: {
                            'Authorization': `Bearer ${otpVerifyResponse.data.token}`,
                            'Content-Type': 'application/json'
                        }
                    });
                    
                    if (voteResponse.data.success) {
                        console.log('✅ Vote submitted successfully!');
                        console.log('🗳️  Vote data:', JSON.stringify(voteResponse.data, null, 2));
                    } else {
                        console.log('❌ Vote submission failed:', voteResponse.data.message);
                    }
                } else {
                    console.error('❌ OTP verification failed:', otpVerifyResponse.data.message);
                }
            } catch (error) {
                console.error('❌ Error during OTP verification or vote submission:', 
                    error.response?.data?.message || error.message);
            }
            
            rl.close();
        });
    } catch (error) {
        console.error('❌ Error in authentication flow:', 
            error.response?.data?.message || error.message);
    }
}

testCompleteAuthFlow();

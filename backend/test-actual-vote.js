const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  try {
    console.log('=== SIMULATING ACTUAL VOTE SUBMISSION ===\n');
    
    const electionId = '68d3fa558359b839f36de041';
    const candidateId = '68d3fe538359b839f36de0d9';
    const voterId = '68d30d19979cf27a4eadc81b';
    const sessionId = '6236a4819835c64436ed1a3f59ca4c7a808bc607363e412f0e705106dfe41cbf';
    
    // Import the voting controller function
    const votingController = require('./controllers/votingController');
    
    // Simulate the request object
    const mockReq = {
      body: {
        sessionId: sessionId,
        candidateId: candidateId,
        electionId: electionId,
        securityData: {
          faceDetectionActive: true,
          biometricVerified: false,
          otpVerified: true,
          securityLevel: 'MEDIUM'
        }
      },
      user: {
        id: voterId
      },
      ip: '127.0.0.1',
      get: (header) => {
        if (header === 'User-Agent') return 'Test/1.0';
        return 'unknown';
      }
    };
    
    // Simulate the response object
    let responseData = null;
    let responseStatus = null;
    const mockRes = {
      status: (code) => {
        responseStatus = code;
        return mockRes;
      },
      json: (data) => {
        responseData = data;
        console.log('Response Status:', responseStatus);
        console.log('Response Data:', JSON.stringify(data, null, 2));
        return mockRes;
      }
    };
    
    console.log('Calling submitVote function...');
    
    // Try to call the submit vote function directly
    await votingController.submitVote(mockReq, mockRes);
    
  } catch (error) {
    console.error('❌ Test error:', error.message);
    console.error(error.stack);
  } finally {
    process.exit();
  }
});

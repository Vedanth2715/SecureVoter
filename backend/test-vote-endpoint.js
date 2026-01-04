const express = require('express');
const app = express();

app.use(express.json());

// Test endpoint that mimics the vote submission without all the complex logic
app.post('/test-vote', async (req, res) => {
  console.log('🔍 Test vote endpoint called');
  console.log('📝 Request body:', JSON.stringify(req.body, null, 2));
  console.log('🔐 Authorization header:', req.headers.authorization);
  
  try {
    // Just return success to test basic endpoint functionality
    const { electionId, candidateId, sessionId, securityData } = req.body;
    
    console.log('✅ Basic validation passed');
    
    // Test MongoDB connection
    const mongoose = require('mongoose');
    console.log('🔍 Testing MongoDB connection...');
    
    if (!mongoose.connection.readyState) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/secureVoter');
    }
    
    console.log('✅ MongoDB connected');
    
    // Test basic model operations
    const Vote = require('./models/Vote');
    const Election = require('./models/Election');
    const Candidate = require('./models/Candidate');
    
    console.log('✅ Models imported successfully');
    
    // Test ObjectId validation
    const { ObjectId } = require('mongoose').Types;
    const isValidElectionId = ObjectId.isValid(electionId);
    const isValidCandidateId = ObjectId.isValid(candidateId);
    
    console.log('🔍 ObjectId validation:', { 
      electionId: isValidElectionId, 
      candidateId: isValidCandidateId 
    });
    
    if (!isValidElectionId || !isValidCandidateId) {
      return res.status(400).json({
        success: false,
        message: 'Invalid election or candidate ID format',
        details: { isValidElectionId, isValidCandidateId }
      });
    }
    
    // Try basic database queries
    try {
      const election = await Election.findById(electionId);
      const candidate = await Candidate.findById(candidateId);
      
      console.log('🔍 Database query results:', {
        electionFound: !!election,
        candidateFound: !!candidate
      });
      
      res.json({
        success: true,
        message: 'Test vote endpoint working correctly',
        data: {
          electionId,
          candidateId,
          sessionId,
          electionFound: !!election,
          candidateFound: !!candidate,
          securityLevel: securityData?.securityLevel
        }
      });
      
    } catch (dbError) {
      console.error('❌ Database query error:', dbError);
      return res.status(500).json({
        success: false,
        message: 'Database query failed',
        error: dbError.message
      });
    }
    
  } catch (error) {
    console.error('❌ Test endpoint error:', error);
    return res.status(500).json({
      success: false,
      message: 'Test endpoint failed',
      error: error.message,
      stack: error.stack
    });
  }
});

const PORT = 5003;
app.listen(PORT, () => {
  console.log(`🔧 Test server running on http://localhost:${PORT}`);
  console.log(`📍 Test vote endpoint: POST http://localhost:${PORT}/test-vote`);
});

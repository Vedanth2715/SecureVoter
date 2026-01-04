const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  const Election = require('./models/Election');
  const Candidate = require('./models/Candidate');
  const Vote = require('./models/Vote');
  
  try {
    console.log('=== TESTING VOTE SUBMISSION COMPONENTS ===\n');
    
    const electionId = '68d3fa558359b839f36de041';
    const candidateId = '68d3fe538359b839f36de0d9';
    const voterId = '68d30d19979cf27a4eadc81b';
    
    // Test 1: Check if election and candidate exist
    console.log('1. Checking election and candidate...');
    const [election, candidate] = await Promise.all([
      Election.findById(electionId),
      Candidate.findById(candidateId)
    ]);
    
    console.log('Election found:', !!election);
    console.log('Candidate found:', !!candidate);
    
    if (!election) {
      console.log('❌ Election not found');
      process.exit(1);
    }
    
    if (!candidate) {
      console.log('❌ Candidate not found');
      process.exit(1);
    }
    
    console.log('Election blockchain ID:', election.blockchainElectionId);
    console.log('Candidate blockchain ID:', candidate.blockchainCandidateId);
    console.log('Candidate belongs to election:', candidate.election.toString() === electionId);
    
    // Test 2: Check election timing
    console.log('\\n2. Checking election timing...');
    const now = new Date();
    console.log('Current time:', now);
    console.log('Election start:', election.startTime);
    console.log('Election end:', election.endTime);
    console.log('Election is active:', now >= election.startTime && now <= election.endTime);
    
    // Test 3: Check if voter already voted
    console.log('\\n3. Checking if voter already voted...');
    const existingVote = await Vote.findOne({
      voter: new mongoose.Types.ObjectId(voterId),
      election: new mongoose.Types.ObjectId(electionId),
      status: { $nin: ['invalid', 'disputed'] }
    });
    console.log('Existing vote found:', !!existingVote);
    
    // Test 4: Try to connect to blockchain service
    console.log('\\n4. Testing blockchain service...');
    try {
      const blockchainService = require('./blockchain/blockchainService');
      console.log('Blockchain service loaded:', !!blockchainService);
      
      // Test blockchain connection
      const connectionStatus = await blockchainService.checkConnection();
      console.log('Blockchain connection status:', connectionStatus);
    } catch (blockchainError) {
      console.log('❌ Blockchain service error:', blockchainError.message);
    }
    
    console.log('\\n=== ALL COMPONENTS TESTED ===');
    
  } catch (error) {
    console.error('❌ Test error:', error.message);
    console.error(error.stack);
  } finally {
    process.exit();
  }
});

const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  try {
    console.log('=== TESTING WITH FRONTEND SESSION ID ===\n');
    
    const electionId = '68d40f3b58dbdb712b204ed1';  // Test Election 2024
    const candidateId = '68d40f3b58dbdb712b204ed9'; // John Smith
    const voterId = '68d30d19979cf27a4eadc81b';
    const sessionId = '6236a4819835c64436ed1a3f59ca4c7a808bc607363e412f0e705106dfe41cbf';
    
    console.log('Using session ID from frontend:', sessionId);
    
    // First, check if this vote was actually recorded anywhere
    const Vote = require('./models/Vote');
    const Election = require('./models/Election');
    const Candidate = require('./models/Candidate');
    
    console.log('\n=== CHECKING VOTE STATUS ===');
    
    // Check database for any vote with this session ID
    const voteBySession = await Vote.findOne({ sessionId: sessionId });
    console.log('Vote found by session ID:', !!voteBySession);
    if (voteBySession) {
      console.log('Vote details:', {
        status: voteBySession.status,
        candidate: voteBySession.candidate,
        blockchain: voteBySession.blockchain
      });
    }
    
    // Check database for any vote by this voter in this election
    const voteByVoter = await Vote.findOne({
      voter: new mongoose.Types.ObjectId(voterId),
      election: new mongoose.Types.ObjectId(electionId)
    });
    console.log('Vote found by voter+election:', !!voteByVoter);
    if (voteByVoter) {
      console.log('Voter vote details:', {
        status: voteByVoter.status,
        sessionId: voteByVoter.sessionId,
        candidate: voteByVoter.candidate
      });
    }
    
    // Check blockchain status
    console.log('\n=== CHECKING BLOCKCHAIN STATUS ===');
    const blockchainService = require('./blockchain/blockchainService');
    await blockchainService.initBlockchain();
    
    // Get the election and candidate blockchain IDs
    const [election, candidate] = await Promise.all([
      Election.findById(electionId),
      Candidate.findById(candidateId)
    ]);
    
    console.log('Election blockchain ID:', election?.blockchainElectionId);
    console.log('Candidate blockchain ID:', candidate?.blockchainCandidateId);
    
    if (election?.blockchainElectionId && candidate?.blockchainCandidateId) {
      // Check if voter has voted on blockchain
      const crypto = require('crypto');
      const hashedVoterId = '0x' + crypto.createHash('sha256').update(voterId).digest('hex');
      
      try {
        const integrityCheck = await blockchainService.verifyVoteIntegrity(
          voterId,
          election.blockchainElectionId
        );
        console.log('Blockchain vote status:', integrityCheck);
        
        // Get election results to see vote counts
        const electionResults = await blockchainService.getElectionResults(election.blockchainElectionId);
        console.log('Election results:', {
          totalVotes: electionResults.totalVotes,
          candidates: electionResults.results.map(r => ({
            name: r.name,
            votes: r.voteCount
          }))
        });
      } catch (blockchainError) {
        console.log('Blockchain check error:', blockchainError.message);
      }
    }
    
    // Now try the actual vote submission to see the exact error
    console.log('\n=== TESTING VOTE SUBMISSION ===');
    
    const votingController = require('./controllers/votingController');
    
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
    
    let responseData = null;
    let responseStatus = null;
    const mockRes = {
      status: (code) => {
        responseStatus = code;
        return mockRes;
      },
      json: (data) => {
        responseData = data;
        console.log('\nFinal Response Status:', responseStatus);
        console.log('Final Response Data:', JSON.stringify(data, null, 2));
        return mockRes;
      }
    };
    
    console.log('Attempting vote submission...');
    await votingController.submitVote(mockReq, mockRes);
    
  } catch (error) {
    console.error('❌ Test error:', error.message);
    console.error(error.stack);
  } finally {
    process.exit();
  }
});

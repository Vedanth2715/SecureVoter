require('dotenv').config();
const mongoose = require('mongoose');

async function quickFix() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/securevoter');
    
    console.log('🔧 Quick fix: Updating blockchain IDs...');
    
    // Direct database updates
    const Election = mongoose.connection.collection('elections');
    const Candidate = mongoose.connection.collection('candidates');
    
    // Update Student Council election with blockchain ID 2
    const electionResult = await Election.updateOne(
      { name: 'Student Council' },
      { $set: { blockchainElectionId: '2' } }
    );
    console.log('📋 Election update result:', electionResult.modifiedCount > 0 ? 'SUCCESS' : 'FAILED');
    
    // Update vedanth candidate with blockchain IDs
    const candidateResult = await Candidate.updateOne(
      { name: 'vedanth' },
      { 
        $set: { 
          blockchainElectionId: '2',
          blockchainCandidateId: 1
        } 
      }
    );
    console.log('👤 Candidate update result:', candidateResult.modifiedCount > 0 ? 'SUCCESS' : 'FAILED');
    
    // Now create the election and candidate on blockchain
    const blockchainService = require('./blockchain/blockchainService');
    await blockchainService.initBlockchain();
    
    console.log('🔗 Creating election on blockchain...');
    const electionOnBlockchain = await blockchainService.createElection(
      'Student Council',
      'Election for Student Council vice president',
      Math.floor(Date.now() / 1000) - 3600, // Started 1 hour ago
      Math.floor(Date.now() / 1000) + 7200  // Ends in 2 hours
    );
    
    console.log('Election creation result:', electionOnBlockchain.success ? 'SUCCESS' : 'FAILED');
    console.log('Blockchain election ID:', electionOnBlockchain.electionId?.toString());
    
    if (electionOnBlockchain.success) {
      console.log('🔗 Adding candidate to blockchain...');
      const candidateOnBlockchain = await blockchainService.addCandidate(
        electionOnBlockchain.electionId,
        'vedanth',
        'vedanth representing BJP',
        'candidate-photo-hash'
      );
      
      console.log('Candidate creation result:', candidateOnBlockchain.success ? 'SUCCESS' : 'FAILED');
      console.log('Blockchain candidate ID:', candidateOnBlockchain.candidateId?.toString());
      
      if (candidateOnBlockchain.success) {
        // Update database with correct blockchain IDs
        await Election.updateOne(
          { name: 'Student Council' },
          { $set: { blockchainElectionId: electionOnBlockchain.electionId.toString() } }
        );
        
        await Candidate.updateOne(
          { name: 'vedanth' },
          { 
            $set: { 
              blockchainElectionId: electionOnBlockchain.electionId.toString(),
              blockchainCandidateId: parseInt(candidateOnBlockchain.candidateId)
            } 
          }
        );
        
        console.log('✅ SUCCESS: Blockchain integration completed!');
        console.log('  Election Blockchain ID:', electionOnBlockchain.electionId.toString());
        console.log('  Candidate Blockchain ID:', candidateOnBlockchain.candidateId.toString());
      }
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

quickFix();

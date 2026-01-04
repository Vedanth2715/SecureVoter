const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  const Election = require('./models/Election');
  const Candidate = require('./models/Candidate');
  
  try {
    console.log('=== CHECKING SPECIFIC IDs ===')
    // Check if the election exists and has blockchain ID
    const election = await Election.findById('68d3fa558359b839f36de041');
    console.log('Election found:', !!election);
    if (election) {
      console.log('Election blockchain ID:', election.blockchainElectionId);
    }
    
    // Check if the candidate exists and has blockchain ID
    const candidate = await Candidate.findById('68d3fe538359b839f36de0d9');
    console.log('Candidate found:', !!candidate);
    if (candidate) {
      console.log('Candidate blockchain ID:', candidate.blockchainCandidateId);
      console.log('Candidate election ID:', candidate.election);
    }
    
    console.log('\n=== AVAILABLE ELECTIONS ===')
    const allElections = await Election.find({}).limit(5);
    console.log('Total elections:', allElections.length);
    allElections.forEach(e => {
      console.log(`ID: ${e._id}, Name: ${e.name}, Blockchain ID: ${e.blockchainElectionId}`);
    });
    
    console.log('\n=== AVAILABLE CANDIDATES ===')
    const allCandidates = await Candidate.find({}).limit(5);
    console.log('Total candidates:', allCandidates.length);
    allCandidates.forEach(c => {
      console.log(`ID: ${c._id}, Name: ${c.name}, Election: ${c.election}, Blockchain ID: ${c.blockchainCandidateId}`);
    });
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    process.exit();
  }
});

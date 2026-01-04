const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  try {
    console.log('=== SYNCING DATABASE ELECTIONS TO BLOCKCHAIN ===\n');
    
    const Election = require('./models/Election');
    const Candidate = require('./models/Candidate');
    const blockchainService = require('./blockchain/blockchainService');
    
    // Initialize blockchain
    console.log('Initializing blockchain...');
    await blockchainService.initBlockchain();
    
    // Get all elections from database
    const elections = await Election.find({});
    console.log(`Found ${elections.length} elections in database\n`);
    
    for (const election of elections) {
      console.log(`\n=== Processing Election: ${election.name} ===`);
      console.log(`Database ID: ${election._id}`);
      console.log(`Current Blockchain ID: ${election.blockchainElectionId}`);
      
      try {
        // Convert dates to Unix timestamps
        const startTime = Math.floor(new Date(election.startTime).getTime() / 1000);
        const endTime = Math.floor(new Date(election.endTime).getTime() / 1000);
        
        console.log(`Creating on blockchain...`);
        console.log(`Start: ${startTime} (${new Date(startTime * 1000)})`);
        console.log(`End: ${endTime} (${new Date(endTime * 1000)})`);
        
        // Create election on blockchain
        const blockchainResult = await blockchainService.createElection(
          election.name,
          election.description || 'Election Description',
          startTime,
          endTime
        );
        
        if (blockchainResult.success) {
          // Update database with blockchain election ID
          await Election.findByIdAndUpdate(election._id, {
            blockchainElectionId: blockchainResult.electionId
          });
          
          console.log(`✅ Election created on blockchain with ID: ${blockchainResult.electionId}`);
          
          // Now add candidates to blockchain
          const candidates = await Candidate.find({ election: election._id, status: 'approved' });
          console.log(`Found ${candidates.length} approved candidates`);
          
          for (const candidate of candidates) {
            try {
              console.log(`  Adding candidate: ${candidate.name}`);
              const candidateResult = await blockchainService.addCandidate(
                blockchainResult.electionId,
                candidate.name,
                candidate.campaignDescription || `${candidate.name} - ${candidate.party.name}`,
                candidate.photoUrl || 'photo-hash'
              );
              
              if (candidateResult.success) {
                await Candidate.findByIdAndUpdate(candidate._id, {
                  blockchainCandidateId: candidateResult.candidateId,
                  blockchainElectionId: blockchainResult.electionId
                });
                console.log(`  ✅ Candidate added with blockchain ID: ${candidateResult.candidateId}`);
              } else {
                console.log(`  ❌ Failed to add candidate ${candidate.name}`);
              }
            } catch (candidateError) {
              console.log(`  ❌ Error adding candidate ${candidate.name}:`, candidateError.message);
            }
          }
        } else {
          console.log(`❌ Failed to create election on blockchain`);
        }
        
      } catch (error) {
        console.log(`❌ Error processing election:`, error.message);
      }
    }
    
    console.log('\n=== SYNC COMPLETE ===');
    
    // Verify the sync
    console.log('\n=== VERIFICATION ===');
    const updatedElections = await Election.find({});
    for (const election of updatedElections) {
      console.log(`${election.name}: Database ID ${election._id} -> Blockchain ID ${election.blockchainElectionId}`);
      
      const candidates = await Candidate.find({ election: election._id });
      for (const candidate of candidates) {
        console.log(`  ${candidate.name}: DB ${candidate._id} -> Blockchain ${candidate.blockchainCandidateId}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Sync error:', error.message);
    console.error(error.stack);
  } finally {
    process.exit();
  }
});

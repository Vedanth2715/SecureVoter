const mongoose = require('mongoose');
const Candidate = require('./models/Candidate');
const Election = require('./models/Election');
const blockchainService = require('./blockchain/blockchainService');

async function fixCandidateBlockchainIds() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/securevoter', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');

    // Find all candidates that don't have blockchain IDs
    const candidates = await Candidate.find({
      $or: [
        { blockchainCandidateId: { $exists: false } },
        { blockchainCandidateId: null },
        { blockchainElectionId: { $exists: false } },
        { blockchainElectionId: null }
      ]
    }).populate('election');

    console.log(`📋 Found ${candidates.length} candidates needing blockchain IDs`);

    if (candidates.length === 0) {
      console.log('✅ All candidates already have blockchain IDs');
      process.exit(0);
    }

    // Initialize blockchain service
    console.log('🔗 Initializing blockchain connection...');
    await blockchainService.initBlockchain();

    let processed = 0;
    let errors = 0;

    for (const candidate of candidates) {
      try {
        console.log(`\n🔧 Processing candidate: ${candidate.name}`);
        
        if (!candidate.election) {
          console.error(`❌ Candidate ${candidate.name} has no associated election`);
          errors++;
          continue;
        }

        if (!candidate.election.blockchainElectionId) {
          console.error(`❌ Election ${candidate.election.name} is not blockchain-enabled`);
          errors++;
          continue;
        }

        console.log(`🔗 Adding candidate to blockchain election ${candidate.election.blockchainElectionId}`);
        
        // Add candidate to blockchain
        const result = await blockchainService.addCandidate(
          candidate.election.blockchainElectionId,
          candidate.name,
          candidate.campaignDescription || `${candidate.name} representing ${candidate.party?.name || candidate.party || 'Independent'}`,
          candidate.photoUrl || 'candidate-photo-hash'
        );

        if (result.success) {
          // Update candidate with blockchain IDs
          candidate.blockchainCandidateId = result.candidateId.toString();
          candidate.blockchainElectionId = candidate.election.blockchainElectionId;
          await candidate.save();
          
          console.log(`✅ Successfully added candidate ${candidate.name} with blockchain ID: ${result.candidateId}`);
          processed++;
        } else {
          console.error(`❌ Failed to add candidate ${candidate.name} to blockchain`);
          errors++;
        }
      } catch (error) {
        console.error(`❌ Error processing candidate ${candidate.name}:`, error.message);
        errors++;
      }
    }

    console.log(`\n🎉 Processing completed!`);
    console.log(`✅ Successfully processed: ${processed} candidates`);
    console.log(`❌ Errors: ${errors} candidates`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

// Load environment variables
require('dotenv').config();

// Run the fix
fixCandidateBlockchainIds();

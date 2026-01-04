/**
 * Blockchain Election Management Service
 * Ensures all elections and candidates are properly created on blockchain
 */

const blockchainService = require('../blockchain/blockchainService');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');

/**
 * Create election with automatic blockchain registration
 * @param {Object} electionData - Election data
 * @param {boolean} enableBlockchain - Whether to enable blockchain for this election
 * @returns {Object} Created election with blockchain ID
 */
const createBlockchainEnabledElection = async (electionData, enableBlockchain = true) => {
  try {
    console.log('🏛️  Creating blockchain-enabled election...');
    
    // Create election in database first
    const election = new Election(electionData);
    
    if (enableBlockchain) {
      try {
        // Initialize blockchain connection
        await blockchainService.initBlockchain();
        
        // Create election on blockchain
        console.log('📋 Creating election on blockchain...');
        const blockchainResult = await blockchainService.createElection(
          electionData.name,
          electionData.description,
          Math.floor(new Date(electionData.startTime).getTime() / 1000), // Convert to Unix timestamp
          Math.floor(new Date(electionData.endTime).getTime() / 1000)
        );
        
        if (blockchainResult.success) {
          election.blockchainElectionId = blockchainResult.electionId;
          election.blockchainEnabled = true;
          console.log('✅ Election created on blockchain with ID:', blockchainResult.electionId);
        } else {
          console.warn('⚠️  Blockchain election creation failed, creating as non-blockchain election');
          election.blockchainEnabled = false;
        }
        
      } catch (blockchainError) {
        console.warn('⚠️  Blockchain not available, creating as non-blockchain election:', blockchainError.message);
        election.blockchainEnabled = false;
      }
    } else {
      election.blockchainEnabled = false;
      console.log('📝 Creating non-blockchain election as requested');
    }
    
    // Save election to database
    await election.save();
    
    console.log('✅ Election created successfully:', {
      id: election._id,
      name: election.name,
      blockchainEnabled: election.blockchainEnabled,
      blockchainElectionId: election.blockchainElectionId
    });
    
    return election;
    
  } catch (error) {
    console.error('❌ Error creating blockchain-enabled election:', error);
    throw error;
  }
};

/**
 * Add candidate to election with automatic blockchain registration
 * @param {string} electionId - Election ID
 * @param {Object} candidateData - Candidate data
 * @returns {Object} Created candidate with blockchain ID
 */
const addBlockchainEnabledCandidate = async (electionId, candidateData) => {
  try {
    console.log('👤 Adding blockchain-enabled candidate...');
    
    // Get election
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    // Create candidate in database first
    const candidate = new Candidate({
      ...candidateData,
      election: electionId
    });
    
    if (election.blockchainEnabled && election.blockchainElectionId) {
      try {
        // Initialize blockchain connection
        await blockchainService.initBlockchain();
        
        // Add candidate to blockchain
        console.log('📋 Adding candidate to blockchain...');
        const blockchainResult = await blockchainService.addCandidate(
          election.blockchainElectionId,
          candidateData.name,
          candidateData.campaignDescription || candidateData.details || '',
          candidateData.photoHash || ''
        );
        
        if (blockchainResult.success) {
          candidate.blockchainCandidateId = blockchainResult.candidateId;
          candidate.blockchainEnabled = true;
          console.log('✅ Candidate added to blockchain with ID:', blockchainResult.candidateId);
        } else {
          console.warn('⚠️  Blockchain candidate creation failed');
          candidate.blockchainEnabled = false;
        }
        
      } catch (blockchainError) {
        console.warn('⚠️  Blockchain not available for candidate creation:', blockchainError.message);
        candidate.blockchainEnabled = false;
      }
    } else {
      candidate.blockchainEnabled = false;
      console.log('📝 Adding non-blockchain candidate (election not blockchain-enabled)');
    }
    
    // Save candidate to database
    await candidate.save();
    
    console.log('✅ Candidate added successfully:', {
      id: candidate._id,
      name: candidate.name,
      blockchainEnabled: candidate.blockchainEnabled,
      blockchainCandidateId: candidate.blockchainCandidateId
    });
    
    return candidate;
    
  } catch (error) {
    console.error('❌ Error adding blockchain-enabled candidate:', error);
    throw error;
  }
};

/**
 * Migrate existing election to blockchain
 * @param {string} electionId - Election ID
 * @returns {Object} Updated election with blockchain ID
 */
const migrateElectionToBlockchain = async (electionId) => {
  try {
    console.log('🔄 Migrating existing election to blockchain...');
    
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    if (election.blockchainEnabled) {
      console.log('✅ Election already blockchain-enabled');
      return election;
    }
    
    // Initialize blockchain connection
    await blockchainService.initBlockchain();
    
    // Create election on blockchain
    const blockchainResult = await blockchainService.createElection(
      election.name,
      election.description,
      Math.floor(new Date(election.startTime).getTime() / 1000),
      Math.floor(new Date(election.endTime).getTime() / 1000)
    );
    
    if (blockchainResult.success) {
      election.blockchainElectionId = blockchainResult.electionId;
      election.blockchainEnabled = true;
      await election.save();
      
      console.log('✅ Election migrated to blockchain with ID:', blockchainResult.electionId);
      
      // Migrate all candidates
      const candidates = await Candidate.find({ election: electionId });
      for (const candidate of candidates) {
        if (!candidate.blockchainEnabled) {
          try {
            const candidateResult = await blockchainService.addCandidate(
              election.blockchainElectionId,
              candidate.name,
              candidate.campaignDescription || '',
              candidate.photoHash || ''
            );
            
            if (candidateResult.success) {
              candidate.blockchainCandidateId = candidateResult.candidateId;
              candidate.blockchainEnabled = true;
              await candidate.save();
              console.log(`✅ Candidate ${candidate.name} migrated to blockchain`);
            }
          } catch (candidateError) {
            console.warn(`⚠️  Failed to migrate candidate ${candidate.name}:`, candidateError.message);
          }
        }
      }
    }
    
    return election;
    
  } catch (error) {
    console.error('❌ Error migrating election to blockchain:', error);
    throw error;
  }
};

/**
 * Check and fix blockchain IDs for all elections and candidates
 * @returns {Object} Summary of fixes applied
 */
const ensureBlockchainConsistency = async () => {
  try {
    console.log('🔧 Checking blockchain consistency...');
    
    const summary = {
      electionsFixed: 0,
      candidatesFixed: 0,
      errors: []
    };
    
    // Initialize blockchain
    try {
      await blockchainService.initBlockchain();
    } catch (blockchainError) {
      console.warn('⚠️  Blockchain not available, skipping consistency check');
      return summary;
    }
    
    // Get all elections
    const elections = await Election.find({});
    
    for (const election of elections) {
      // Skip if already properly configured
      if (election.blockchainEnabled === false) continue;
      
      // If blockchain enabled but no ID, try to fix
      if (!election.blockchainElectionId && election.blockchainEnabled !== false) {
        try {
          console.log(`🔄 Fixing blockchain ID for election: ${election.name}`);
          await migrateElectionToBlockchain(election._id);
          summary.electionsFixed++;
        } catch (error) {
          summary.errors.push(`Election ${election.name}: ${error.message}`);
        }
      }
    }
    
    console.log('✅ Blockchain consistency check completed:', summary);
    return summary;
    
  } catch (error) {
    console.error('❌ Error during blockchain consistency check:', error);
    throw error;
  }
};

module.exports = {
  createBlockchainEnabledElection,
  addBlockchainEnabledCandidate,
  migrateElectionToBlockchain,
  ensureBlockchainConsistency
};

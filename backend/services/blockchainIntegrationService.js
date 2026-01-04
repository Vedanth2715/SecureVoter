/**
 * Blockchain Integration Service
 * Handles automatic blockchain setup for elections and candidates
 */

const blockchainService = require('../blockchain/blockchainService');

/**
 * Automatically set up blockchain integration for a new election
 * @param {Object} election - Election document
 * @returns {Object} - Integration result
 */
const setupElectionBlockchain = async (election) => {
  try {
    console.log(`🔗 Setting up blockchain for election: ${election.name}`);
    
    // Initialize blockchain service
    await blockchainService.initBlockchain();
    
    const startTime = Math.floor((election.startTime || new Date()).getTime() / 1000);
    const endTime = Math.floor((election.endTime || new Date(Date.now() + 7*24*60*60*1000)).getTime() / 1000);
    
    const result = await blockchainService.createElection(
      election.name,
      election.description || 'Blockchain-enabled election',
      startTime,
      endTime
    );
    
    if (result.success) {
      // Update election with blockchain ID
      election.blockchainElectionId = result.electionId.toString();
      await election.save();
      
      console.log(`✅ Election "${election.name}" linked to blockchain ID: ${result.electionId}`);
      
      return {
        success: true,
        blockchainElectionId: result.electionId.toString(),
        transactionHash: result.transactionHash,
        blockNumber: result.blockNumber
      };
    } else {
      throw new Error('Blockchain election creation failed');
    }
  } catch (error) {
    console.error(`❌ Failed to setup blockchain for election "${election.name}":`, error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Automatically set up blockchain integration for a new candidate
 * @param {Object} candidate - Candidate document
 * @param {Object} election - Election document (optional, will be fetched if not provided)
 * @returns {Object} - Integration result
 */
const setupCandidateBlockchain = async (candidate, election = null) => {
  try {
    console.log(`🔗 Setting up blockchain for candidate: ${candidate.name}`);
    
    // Get election if not provided
    if (!election) {
      const Election = require('../models/Election');
      election = await Election.findById(candidate.election);
    }
    
    if (!election) {
      throw new Error('Election not found');
    }
    
    // Check if election is blockchain-enabled
    if (!election.blockchainElectionId) {
      console.warn(`⚠️ Election "${election.name}" is not blockchain-enabled`);
      return {
        success: false,
        error: 'Election is not blockchain-enabled'
      };
    }
    
    // Initialize blockchain service
    await blockchainService.initBlockchain();
    
    const candidateDescription = candidate.campaignDescription || 
      `${candidate.name} representing ${candidate.party?.name || 'Independent'}`;
    
    const result = await blockchainService.addCandidate(
      election.blockchainElectionId,
      candidate.name,
      candidateDescription,
      candidate.photoUrl || 'candidate-photo-hash'
    );
    
    if (result.success) {
      // Update candidate with blockchain IDs
      candidate.blockchainCandidateId = parseInt(result.candidateId);
      candidate.blockchainElectionId = election.blockchainElectionId;
      await candidate.save();
      
      console.log(`✅ Candidate "${candidate.name}" linked to blockchain ID: ${result.candidateId}`);
      
      return {
        success: true,
        blockchainCandidateId: parseInt(result.candidateId),
        blockchainElectionId: election.blockchainElectionId,
        transactionHash: result.transactionHash,
        blockNumber: result.blockNumber
      };
    } else {
      throw new Error('Blockchain candidate creation failed');
    }
  } catch (error) {
    console.error(`❌ Failed to setup blockchain for candidate "${candidate.name}":`, error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Check and setup missing blockchain integrations for existing elections
 * @returns {Object} - Batch operation result
 */
const setupMissingElectionIntegrations = async () => {
  try {
    const Election = require('../models/Election');
    
    // Find elections without blockchain integration
    const elections = await Election.find({
      $or: [
        { blockchainElectionId: { $exists: false } },
        { blockchainElectionId: null }
      ]
    });
    
    console.log(`📊 Found ${elections.length} elections needing blockchain integration`);
    
    const results = [];
    
    for (const election of elections) {
      const result = await setupElectionBlockchain(election);
      results.push({
        electionId: election._id,
        electionName: election.name,
        ...result
      });
    }
    
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    
    console.log(`✅ Election blockchain setup completed: ${successful} successful, ${failed} failed`);
    
    return {
      success: true,
      processed: elections.length,
      successful,
      failed,
      results
    };
  } catch (error) {
    console.error('❌ Error setting up missing election integrations:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Check and setup missing blockchain integrations for existing candidates
 * @returns {Object} - Batch operation result
 */
const setupMissingCandidateIntegrations = async () => {
  try {
    const Candidate = require('../models/Candidate');
    
    // Find candidates without blockchain integration but with blockchain-enabled elections
    const candidates = await Candidate.find({
      $or: [
        { blockchainCandidateId: { $exists: false } },
        { blockchainCandidateId: null }
      ]
    }).populate('election');
    
    // Filter only candidates whose elections are blockchain-enabled
    const eligibleCandidates = candidates.filter(candidate => 
      candidate.election && candidate.election.blockchainElectionId
    );
    
    console.log(`📊 Found ${eligibleCandidates.length} candidates needing blockchain integration`);
    
    const results = [];
    
    for (const candidate of eligibleCandidates) {
      const result = await setupCandidateBlockchain(candidate, candidate.election);
      results.push({
        candidateId: candidate._id,
        candidateName: candidate.name,
        electionName: candidate.election.name,
        ...result
      });
    }
    
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    
    console.log(`✅ Candidate blockchain setup completed: ${successful} successful, ${failed} failed`);
    
    return {
      success: true,
      processed: eligibleCandidates.length,
      successful,
      failed,
      results
    };
  } catch (error) {
    console.error('❌ Error setting up missing candidate integrations:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Run a complete blockchain integration setup for the entire system
 * @returns {Object} - Complete setup result
 */
const setupCompleteBlockchainIntegration = async () => {
  try {
    console.log('🚀 Starting complete blockchain integration setup...');
    
    // Setup elections first
    const electionResults = await setupMissingElectionIntegrations();
    
    // Setup candidates after elections
    const candidateResults = await setupMissingCandidateIntegrations();
    
    console.log('🎉 Complete blockchain integration setup finished!');
    
    return {
      success: true,
      elections: electionResults,
      candidates: candidateResults,
      summary: {
        totalElections: electionResults.processed,
        successfulElections: electionResults.successful,
        totalCandidates: candidateResults.processed,
        successfulCandidates: candidateResults.successful
      }
    };
  } catch (error) {
    console.error('❌ Error in complete blockchain integration setup:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

module.exports = {
  setupElectionBlockchain,
  setupCandidateBlockchain,
  setupMissingElectionIntegrations,
  setupMissingCandidateIntegrations,
  setupCompleteBlockchainIntegration
};

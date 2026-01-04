/**
 * Result Synchronization Service
 * Ensures consistency between blockchain and database vote counts
 */

const blockchainService = require('../blockchain/blockchainService');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const Vote = require('../models/Vote');

/**
 * Synchronize election results from blockchain to database
 * @param {string} electionId - Database election ID
 */
const syncElectionResults = async (electionId) => {
  try {
    console.log(`🔄 Starting result synchronization for election: ${electionId}`);
    
    // Get election from database
    const election = await Election.findById(electionId);
    if (!election) {
      throw new Error('Election not found');
    }
    
    if (!election.blockchainElectionId) {
      console.log('⚠️ Election not blockchain-enabled, skipping sync');
      return { success: false, message: 'Election not blockchain-enabled' };
    }
    
    // Initialize blockchain connection
    await blockchainService.initBlockchain();
    
    // Get results from blockchain
    const blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
    
    if (!blockchainResults.success) {
      throw new Error('Failed to get blockchain results');
    }
    
    console.log(`📊 Blockchain total votes: ${blockchainResults.totalVotes}`);
    
    // Update election total votes
    await Election.findByIdAndUpdate(
      electionId,
      { 
        totalVotes: blockchainResults.totalVotes,
        lastSyncAt: new Date()
      },
      { new: true }
    );
    
    // Update candidate vote counts
    const syncPromises = blockchainResults.results.map(async (result) => {
      try {
        // Find candidate by blockchain candidate ID
        const candidate = await Candidate.findOne({
          election: electionId,
          blockchainCandidateId: result.candidateId
        });
        
        if (candidate) {
          await Candidate.findByIdAndUpdate(
            candidate._id,
            { 
              voteCount: result.voteCount,
              lastSyncAt: new Date()
            },
            { new: true }
          );
          console.log(`✅ Updated ${candidate.name}: ${result.voteCount} votes`);
          return { candidateId: candidate._id, updated: true, voteCount: result.voteCount };
        } else {
          console.warn(`⚠️ Candidate not found for blockchain ID: ${result.candidateId}`);
          return { candidateId: result.candidateId, updated: false, error: 'Candidate not found' };
        }
      } catch (candidateError) {
        console.error(`❌ Error updating candidate ${result.candidateId}:`, candidateError.message);
        return { candidateId: result.candidateId, updated: false, error: candidateError.message };
      }
    });
    
    const candidateResults = await Promise.all(syncPromises);
    const successfulUpdates = candidateResults.filter(r => r.updated).length;
    
    console.log(`✅ Synchronization completed: ${successfulUpdates}/${candidateResults.length} candidates updated`);
    
    return {
      success: true,
      totalVotes: blockchainResults.totalVotes,
      candidatesUpdated: successfulUpdates,
      candidateResults: candidateResults,
      syncTimestamp: new Date()
    };
    
  } catch (error) {
    console.error(`❌ Result synchronization failed for election ${electionId}:`, error.message);
    return {
      success: false,
      message: error.message,
      error: error.message,
      syncTimestamp: new Date()
    };
  }
};

/**
 * Synchronize all active elections
 */
const syncAllElections = async () => {
  try {
    console.log('🔄 Starting synchronization for all active elections...');
    
    // Get all blockchain-enabled elections
    const elections = await Election.find({
      blockchainElectionId: { $exists: true, $ne: null },
      status: { $in: ['active', 'completed'] }
    }).select('_id name blockchainElectionId');
    
    console.log(`📋 Found ${elections.length} blockchain-enabled elections to sync`);
    
    const syncResults = await Promise.all(
      elections.map(election => syncElectionResults(election._id))
    );
    
    const successful = syncResults.filter(r => r.success).length;
    
    console.log(`✅ Batch synchronization completed: ${successful}/${elections.length} elections synced`);
    
    return {
      success: true,
      totalElections: elections.length,
      successfulSyncs: successful,
      results: syncResults.map((result, index) => ({
        electionId: elections[index]._id,
        electionName: elections[index].name,
        ...result
      }))
    };
    
  } catch (error) {
    console.error('❌ Batch synchronization failed:', error.message);
    return {
      success: false,
      message: error.message,
      error: error.message
    };
  }
};

/**
 * Get synchronization status for an election
 */
const getSyncStatus = async (electionId) => {
  try {
    const election = await Election.findById(electionId)
      .select('name blockchainElectionId totalVotes lastSyncAt');
    
    if (!election) {
      return { success: false, message: 'Election not found' };
    }
    
    if (!election.blockchainElectionId) {
      return { 
        success: true, 
        blockchainEnabled: false,
        message: 'Election not blockchain-enabled'
      };
    }
    
    // Get blockchain total votes
    let blockchainTotal = 0;
    try {
      await blockchainService.initBlockchain();
      const blockchainResults = await blockchainService.getElectionResults(election.blockchainElectionId);
      blockchainTotal = blockchainResults.totalVotes;
    } catch (blockchainError) {
      console.warn('Could not fetch blockchain data:', blockchainError.message);
    }
    
    return {
      success: true,
      blockchainEnabled: true,
      electionName: election.name,
      databaseVotes: election.totalVotes || 0,
      blockchainVotes: blockchainTotal,
      inSync: (election.totalVotes || 0) === blockchainTotal,
      lastSyncAt: election.lastSyncAt,
      syncRecommended: (election.totalVotes || 0) !== blockchainTotal
    };
    
  } catch (error) {
    return {
      success: false,
      message: error.message,
      error: error.message
    };
  }
};

module.exports = {
  syncElectionResults,
  syncAllElections,
  getSyncStatus
};

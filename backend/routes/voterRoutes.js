const express = require('express');
const router = express.Router();
const votingController = require('../controllers/votingController');
const authController = require('../controllers/authController');
const { authenticateToken, requireVoter } = require('../middleware/authMiddleware');

// Get voter information (requires authentication)
router.get('/info', authenticateToken, requireVoter, async (req, res) => {
  try {
    const { id: voterId } = req.user; // Extract voter ID from JWT token
    const Voter = require('../models/Voter');
    
    // Find voter by ID
    const voter = await Voter.findById(voterId).select('name phone email status faceRegistered createdAt');
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    // Return voter information
    res.status(200).json({
      success: true,
      voter: {
        id: voter._id,
        name: voter.name,
        phone: voter.phone.replace(/.(?=.{4})/g, '*'), // Mask phone number
        email: voter.email,
        status: voter.status,
        faceRegistered: voter.faceRegistered || false,
        memberSince: voter.createdAt
      }
    });
  } catch (error) {
    console.error('Error fetching voter info:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get voter face data for biometric verification
router.get('/:id/face-data', authenticateToken, async (req, res) => {
  try {
    const { id: voterId } = req.params;
    const Voter = require('../models/Voter');
    
    // Find voter by ID and include face data fields
    const voter = await Voter.findById(voterId).select('name faceRegistered faceDataUrl faceQualityMetrics');
    
    if (!voter) {
      return res.status(404).json({
        success: false,
        message: 'Voter not found'
      });
    }
    
    // Check if face is registered
    if (!voter.faceRegistered) {
      return res.status(404).json({
        success: false,
        message: 'No face data registered for this voter',
        faceRegistered: false
      });
    }
    
    // Return face data information (not the actual face data for security)
    res.status(200).json({
      success: true,
      faceData: {
        registered: voter.faceRegistered,
        hasData: !!voter.faceDataUrl,
        qualityMetrics: voter.faceQualityMetrics || {},
        voterName: voter.name,
        // Note: Actual face descriptor data should be retrieved from biometric service
        // This endpoint confirms face registration status and provides metadata
      }
    });
  } catch (error) {
    console.error('Error fetching voter face data:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Start a new voting session with 5-minute time limit
router.post('/start-session', authenticateToken, requireVoter, votingController.startVotingSession);

// Validate voting session
router.get('/validate-session/:sessionId', authenticateToken, requireVoter, votingController.validateVotingSession);

// Check if voter has already voted in a specific election
router.get('/vote-status/:electionId', authenticateToken, requireVoter, async (req, res) => {
  try {
    const { electionId } = req.params;
    const { id: voterId } = req.user;
    const Vote = require('../models/Vote');
    
    const hasVoted = await Vote.hasVoted(voterId, electionId);
    
    res.status(200).json({
      success: true,
      hasVoted: hasVoted,
      voterId: voterId,
      electionId: electionId
    });
  } catch (error) {
    console.error('Error checking vote status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Submit vote and end session
router.post('/submit-vote', authenticateToken, requireVoter, votingController.submitVote);

// End voting session manually
router.post('/end-session/:sessionId', authenticateToken, requireVoter, votingController.endVotingSession);

// Get remaining time for voting session
router.get('/session-remaining-time/:sessionId', authenticateToken, requireVoter, votingController.getSessionRemainingTime);

// Get all elections visible to voters
router.get('/elections', authenticateToken, requireVoter, async (req, res) => {
  try {
    const Election = require('../models/Election');
    const { updateElectionStatuses } = require('../middleware/electionStatusMiddleware');
    
    // Update election statuses first
    await updateElectionStatuses();
    
    // Find all elections that are published/public
    const elections = await Election.find({
      status: { $in: ['upcoming', 'active', 'closed'] }
    }).select('name description startTime endTime status createdAt')
      .sort({ startTime: -1 }); // Sort by start time, newest first
    
    res.status(200).json({
      success: true,
      elections: elections || [],
      count: elections?.length || 0
    });
  } catch (error) {
    console.error('Error fetching elections for voter:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get specific election details for voting (voter-accessible)
router.get('/election/:id', authenticateToken, requireVoter, async (req, res) => {
  try {
    const { id } = req.params;
    const Election = require('../models/Election');
    const Candidate = require('../models/Candidate');
    
    // Find election
    const election = await Election.findById(id)
      .select('name description startTime endTime status');
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Find candidates for this election
    const candidates = await Candidate.find({ 
      election: election._id,
      status: { $in: ['approved', 'submitted'] } // Only approved/submitted candidates
    })
    .select('name party campaignDescription photoUrl candidateNumber symbol')
    .sort({ candidateNumber: 1 }); // Sort by candidate number
    
    // Check if election is currently active
    const now = new Date();
    const isActive = election.status === 'active' && 
                    now >= election.startTime && 
                    now <= election.endTime;
    
    res.status(200).json({
      success: true,
      election: {
        _id: election._id,
        id: election._id,
        name: election.name,
        description: election.description,
        startTime: election.startTime,
        endTime: election.endTime,
        status: election.status,
        isActive: isActive,
        candidates: candidates.map(candidate => ({
          _id: candidate._id,
          id: candidate._id,
          name: candidate.name,
          details: candidate.campaignDescription || '',
          party: candidate.party ? candidate.party.name || candidate.party : 'Independent',
          photoPath: candidate.photoUrl,
          candidateNumber: candidate.candidateNumber,
          symbol: candidate.symbol
        }))
      }
    });
  } catch (error) {
    console.error('Error fetching election details for voter:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get election results (for completed/announced elections)
router.get('/election-results/:id', authenticateToken, requireVoter, async (req, res) => {
  try {
    const { id } = req.params;
    const Election = require('../models/Election');
    const Candidate = require('../models/Candidate');
    
    // Find election
    const election = await Election.findById(id)
      .select('name description startTime endTime status resultsAnnounced totalVotes winners');
    
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found'
      });
    }
    
    // Check if results are announced
    if (!election.resultsAnnounced) {
      return res.status(403).json({
        success: false,
        message: 'Results have not been announced yet'
      });
    }
    
    // Get all candidates for this election
    const allCandidates = await Candidate.find({ election: election._id })
      .select('name party symbol photo description campaignDescription');
    
    // Get vote results using Vote model's getElectionResults method
    const Vote = require('../models/Vote');
    const voteResults = await Vote.getElectionResults(election._id);
    
    // Create a map of vote results by candidate ID
    const voteResultsMap = new Map();
    voteResults.forEach(result => {
      voteResultsMap.set(result.candidateInfo._id.toString(), result);
    });
    
    // Build final results including candidates with 0 votes
    const allResults = allCandidates.map(candidate => {
      const voteResult = voteResultsMap.get(candidate._id.toString());
      return {
        _id: candidate._id,
        name: candidate.name,
        party: candidate.party,
        symbol: candidate.symbol,
        photo: candidate.photo,
        description: candidate.description || candidate.campaignDescription,
        voteCount: voteResult ? voteResult.voteCount : 0
      };
    });
    
    // Calculate statistics
    const totalVotes = allResults.reduce((sum, result) => sum + result.voteCount, 0);
    const candidatesWithPercentage = allResults.map(candidate => ({
      ...candidate,
      votePercentage: totalVotes > 0 ? ((candidate.voteCount || 0) / totalVotes * 100).toFixed(2) : 0,
      isWinner: election.winners && election.winners.includes(candidate._id)
    })).sort((a, b) => b.voteCount - a.voteCount); // Sort by votes descending
    
    // Determine winner (highest votes)
    const winner = candidatesWithPercentage.length > 0 ? candidatesWithPercentage[0] : null;
    
    res.status(200).json({
      success: true,
      results: {
        election: {
          id: election._id,
          name: election.name,
          description: election.description,
          startTime: election.startTime,
          endTime: election.endTime,
          status: election.status
        },
        statistics: {
          totalVotes,
          totalCandidates: allCandidates.length,
          participationRate: election.totalEligibleVoters ? 
            ((totalVotes / election.totalEligibleVoters) * 100).toFixed(2) : null,
          announcedAt: election.resultsAnnouncedAt
        },
        candidates: candidatesWithPercentage,
        winner: winner,
        isResultsAnnounced: election.resultsAnnounced
      }
    });
  } catch (error) {
    console.error('Error fetching election results:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get finished elections (completed with results)
router.get('/finished-elections', authenticateToken, requireVoter, async (req, res) => {
  try {
    const Election = require('../models/Election');
    const Candidate = require('../models/Candidate');
    
    // Find finished elections (completed or closed with results announced)
    const elections = await Election.find({ 
      status: { $in: ['completed', 'closed'] },
      resultsAnnounced: true
    })
    .select('name description startTime endTime status totalVotes resultsAnnouncedAt resultsAnnounced')
    .sort({ resultsAnnouncedAt: -1 }); // Sort by most recent results first
    
    // Get winner information for each election
    const electionsWithWinners = await Promise.all(
      elections.map(async (election) => {
        try {
          // Find the candidate(s) with the most votes
          const candidates = await Candidate.find({ election: election._id })
            .select('name party voteCount')
            .sort({ voteCount: -1 })
            .limit(1);
          
          const winner = candidates.length > 0 ? candidates[0] : null;
          
          return {
            ...election.toObject(),
            winner: winner ? {
              id: winner._id,
              name: winner.name,
              party: winner.party ? winner.party.name || winner.party : null,
              voteCount: winner.voteCount || 0
            } : null,
            totalCandidates: await Candidate.countDocuments({ election: election._id })
          };
        } catch (err) {
          console.error(`Error processing election ${election._id}:`, err);
          return {
            ...election.toObject(),
            winner: null,
            totalCandidates: 0
          };
        }
      })
    );
    
    res.status(200).json({
      success: true,
      elections: electionsWithWinners,
      count: electionsWithWinners.length,
      message: electionsWithWinners.length > 0 ? 'Finished elections retrieved successfully' : 'No finished elections found'
    });
  } catch (error) {
    console.error('Error fetching finished elections:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get all announced election results
router.get('/results', authenticateToken, requireVoter, async (req, res) => {
  try {
    const Election = require('../models/Election');
    
    // Find elections with announced results
    const elections = await Election.find({ 
      resultsAnnounced: true,
      status: { $in: ['closed', 'completed'] }
    })
    .select('name description startTime endTime status totalVotes resultsAnnouncedAt')
    .sort({ resultsAnnouncedAt: -1 });
    
    res.status(200).json({
      success: true,
      elections: elections,
      count: elections.length
    });
  } catch (error) {
    console.error('Error fetching announced results:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get voter's voting history
router.get('/voting-history', authenticateToken, requireVoter, async (req, res) => {
  try {
    const voterId = req.user.id;
    const Vote = require('../models/Vote');
    
    // Get voter's voting history with election and candidate details
    const votingHistory = await Vote.find({
      voter: voterId,
      isValid: true,
      status: { $nin: ['invalid'] }
    })
    .populate({
      path: 'election',
      select: 'name description startTime endTime status'
    })
    .populate({
      path: 'candidate', 
      select: 'name party symbol'
    })
    .select('election candidate timestamp status blockchain.confirmed blockchain.transactionHash verification.securityLevel')
    .sort({ timestamp: -1 })
    .limit(50); // Limit to last 50 votes
    
    // Get array of election IDs where user has voted (for backward compatibility)
    const votedElections = votingHistory
      .filter(vote => vote.election && vote.election._id)
      .map(vote => vote.election._id);
    
    res.status(200).json({
      success: true,
      votedElections: votedElections,
      votingHistory: votingHistory
        .filter(vote => vote.election && vote.candidate)
        .map(vote => ({
          id: vote._id,
          election: {
            id: vote.election._id,
            name: vote.election.name,
            description: vote.election.description,
            startTime: vote.election.startTime,
            endTime: vote.election.endTime,
            status: vote.election.status
          },
          candidate: {
            name: vote.candidate.name,
            party: vote.candidate.party,
            symbol: vote.candidate.symbol
          },
          timestamp: vote.timestamp,
          status: vote.status,
          verified: vote.blockchain?.confirmed || false,
          transactionHash: vote.blockchain?.transactionHash,
          securityLevel: vote.verification?.securityLevel
        })),
      totalVotes: votingHistory.filter(vote => vote.election && vote.candidate).length,
      message: 'Voting history retrieved successfully'
    });
  } catch (error) {
    console.error('Error getting voting history:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Check voting status for an election
router.get('/voting-status/:electionId', authenticateToken, requireVoter, async (req, res) => {
  try {
    const { electionId } = req.params;
    const voterId = req.user.id;
    const Vote = require('../models/Vote');
    
    const hasVoted = await Vote.hasVoted(voterId, electionId);
    
    if (hasVoted) {
      const vote = await Vote.findOne({
        voter: voterId,
        election: electionId,
        isValid: true
      }).populate('candidate', 'name party symbol');
      
      return res.status(200).json({
        success: true,
        hasVoted: true,
        vote: {
          id: vote._id,
          timestamp: vote.timestamp,
          candidate: {
            name: vote.candidate.name,
            party: vote.candidate.party,
            symbol: vote.candidate.symbol
          },
          status: vote.status,
          verified: vote.blockchain.confirmed,
          transactionHash: vote.blockchain.transactionHash
        }
      });
    }
    
    return res.status(200).json({
      success: true,
      hasVoted: false
    });
  } catch (error) {
    console.error('Error checking voting status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

module.exports = router;

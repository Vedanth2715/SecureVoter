import axios from 'axios';
import { resetAutoLogoutTimer } from './authService';
import API_CONFIG from './apiConfig';
import { castVote } from './blockchainService';

// Voting session timeout in milliseconds (5 minutes)
const VOTING_SESSION_TIMEOUT = 5 * 60 * 1000;

// Voting session timer
let votingSessionTimer = null;

// Start a new voting session
const startVotingSession = async (voterId, electionId) => {
  try {
    const response = await axios.post(`${API_CONFIG.BASE_URL}/api/voter/start-session`, {
      voterId,
      electionId
    }, API_CONFIG.getAuthConfig());
    
    // Reset auto logout timer when voting session starts
    resetAutoLogoutTimer();
    
    // Start local timer to track session expiration
    startVotingSessionTimer(response.data.sessionId, () => {
      console.log('Voting session expired');
    });
    
    return response.data;
  } catch (error) {
    console.error('Start voting session error:', error);
    throw error.response?.data || { message: 'Failed to start voting session' };
  }
};

// Validate voting session
const validateVotingSession = async (sessionId) => {
  try {
    const response = await axios.get(`${API_CONFIG.BASE_URL}/api/voter/validate-session/${sessionId}`, API_CONFIG.getAuthConfig());
    
    // Reset auto logout timer on session validation
    resetAutoLogoutTimer();
    
    // If session is valid, update the local timer
    if (response.data.valid) {
      // Refresh the session timer with the remaining time from server
      const remainingMs = response.data.remainingTime * 1000;
      if (remainingMs > 0) {
        startVotingSessionTimer(sessionId, () => {
          console.log('Voting session expired');
        });
      }
    }
    
    return response.data;
  } catch (error) {
    console.error('Validate voting session error:', error);
    throw error.response?.data || { message: 'Failed to validate voting session' };
  }
};

// Submit vote
const submitVote = async (sessionId, candidateId) => {
  try {
    // First submit vote to backend for session management
    const response = await axios.post(`${API_CONFIG.BASE_URL}/api/voter/submit-vote`, {
      sessionId,
      candidateId
    }, API_CONFIG.getAuthConfig());
    
    // If backend vote submission is successful, cast vote on blockchain
    if (response.data.success) {
      try {
        // Extract voterId from session data or use a placeholder
        const voterId = response.data.voterId || 'anonymous'; // This should be replaced with actual voter ID
        
        // Cast vote on blockchain
        const blockchainResult = await castVote(voterId, candidateId, response.data.electionId);
        
        // Combine results
        return {
          ...response.data,
          blockchain: blockchainResult,
          transactionHash: blockchainResult.transactionHash
        };
      } catch (blockchainError) {
        console.error('Blockchain vote submission failed:', blockchainError);
        // Return backend success but indicate blockchain failure
        return {
          ...response.data,
          blockchain: { success: false, error: blockchainError.message },
          transactionHash: null
        };
      }
    }
    
    // Reset auto logout timer on vote submission
    resetAutoLogoutTimer();
    
    // Clear the voting session timer as the session is now complete
    if (votingSessionTimer) {
      clearTimeout(votingSessionTimer);
      votingSessionTimer = null;
    }
    
    return response.data;
  } catch (error) {
    console.error('Submit vote error:', error);
    throw error.response?.data || { message: 'Failed to submit vote' };
  }
};

// End voting session
const endVotingSession = async (sessionId) => {
  try {
    const response = await axios.post(`${API_CONFIG.BASE_URL}/api/voter/end-session/${sessionId}`, {}, API_CONFIG.getAuthConfig());
    
    // Clear voting session timer
    if (votingSessionTimer) {
      clearTimeout(votingSessionTimer);
      votingSessionTimer = null;
    }
    
    return response.data;
  } catch (error) {
    console.error('End voting session error:', error);
    // Don't throw error on end session - just log it
    // This ensures cleanup happens even if the API call fails
    return { success: false, message: 'Failed to end voting session' };
  }
};

// Get remaining time for voting session
const getVotingSessionRemainingTime = async (sessionId) => {
  try {
    const response = await axios.get(`${API_CONFIG.BASE_URL}/api/voter/session-remaining-time/${sessionId}`, API_CONFIG.getAuthConfig());
    return response.data;
  } catch (error) {
    console.error('Get remaining time error:', error);
    throw error.response?.data || { message: 'Failed to get remaining time' };
  }
};

// Start voting session timer with auto-end
const startVotingSessionTimer = (sessionId, callback) => {
  // Clear any existing timer
  if (votingSessionTimer) {
    clearTimeout(votingSessionTimer);
  }
  
  // Set new timer to automatically end the session
  votingSessionTimer = setTimeout(async () => {
    try {
      await endVotingSession(sessionId);
      if (callback) callback();
    } catch (error) {
      console.error('Failed to auto-end voting session:', error);
    }
  }, VOTING_SESSION_TIMEOUT);
};

// Security check for multiple faces
const performSecurityCheck = async (image) => {
  try {
    const formData = new FormData();
    formData.append('image', image);
    
    // Get auth config but override Content-Type for form data
    const config = {
      ...API_CONFIG.getAuthConfig(),
      headers: {
        ...API_CONFIG.getAuthConfig().headers,
        'Content-Type': 'multipart/form-data'
      }
    };
    
    const response = await axios.post(`${API_CONFIG.BIOMETRIC_URL}/detect-faces`, formData, config);
    
    // If more than one face is detected, this is a security violation
    if (response.data.face_count > 1) {
      throw new Error('Multiple faces detected - security violation');
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Security check failed' };
  }
};

export {
  startVotingSession,
  validateVotingSession,
  submitVote,
  endVotingSession,
  getVotingSessionRemainingTime,
  startVotingSessionTimer,
  performSecurityCheck
};
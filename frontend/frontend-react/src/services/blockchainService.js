import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001';

// Function to create an election
export const createElection = async (name, description, startTime, endTime) => {
    try {
        const response = await axios.post(`${API_URL}/api/blockchain/create-election`, {
            name,
            description,
            startTime,
            endTime
        });
        return response.data;
    } catch (error) {
        console.error('Error creating election:', error);
        throw error;
    }
};

// Function to add a candidate
export const addCandidate = async (electionId, name, details, photoHash) => {
    try {
        const response = await axios.post(`${API_URL}/api/blockchain/add-candidate`, {
            electionId,
            name,
            details,
            photoHash
        });
        return response.data;
    } catch (error) {
        console.error('Error adding candidate:', error);
        throw error;
    }
};

// Function to cast a vote
export const castVote = async (voterId, candidateId, electionId) => {
    try {
        const response = await axios.post(`${API_URL}/api/blockchain/cast-vote`, {
            voterId,
            candidateId,
            electionId
        });
        return response.data;
    } catch (error) {
        console.error('Error casting vote:', error);
        throw error;
    }
};

// Function to get candidates for an election
export const getCandidates = async (electionId) => {
    try {
        const response = await axios.get(`${API_URL}/api/blockchain/candidates/${electionId}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching candidates:', error);
        throw error;
    }
};

// Function to check blockchain status
export const checkBlockchainStatus = async () => {
    try {
        const response = await axios.get(`${API_URL}/api/blockchain/status`);
        return response.data;
    } catch (error) {
        console.error('Error checking blockchain status:', error);
        throw error;
    }
};

// Function to initialize blockchain connection
export const initBlockchain = async () => {
    try {
        const response = await axios.post(`${API_URL}/api/blockchain/init`);
        return response.data;
    } catch (error) {
        console.error('Error initializing blockchain:', error);
        throw error;
    }
};

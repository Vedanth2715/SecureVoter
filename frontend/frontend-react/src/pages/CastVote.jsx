import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import VotingSession from '../components/VotingSession';
import { toast } from 'react-toastify';
import './CastVote.css';

function CastVote() {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [voter, setVoter] = useState(null);
  const [error, setError] = useState('');

  const electionId = location.state?.electionId;
  const electionName = location.state?.electionName;

  useEffect(() => {
    // Check authentication
    const token = localStorage.getItem('token');
    const userType = localStorage.getItem('userType');
    
    if (!token || userType !== 'voter') {
      navigate('/voter-login');
      return;
    }

    if (!electionId) {
      toast.error('Invalid election access');
      navigate('/voting-dashboard');
      return;
    }

    fetchVoterData();
  }, [electionId, navigate]);

  const fetchVoterData = async () => {
    try {
      setLoading(true);
      
      // Fetch voter info
      const voterResponse = await axios.get(
        `${API_CONFIG.BASE_URL}/api/voter/info`, 
        API_CONFIG.getAuthConfig()
      );
      
      if (!voterResponse.data.success) {
        throw new Error('Failed to fetch voter information');
      }
      
      setVoter(voterResponse.data.voter);
    } catch (error) {
      console.error('Error fetching voter data:', error);
      setError(error.message || 'Failed to load voter data');
      toast.error('Failed to load voter data');
      setTimeout(() => navigate('/voting-dashboard'), 2000);
    } finally {
      setLoading(false);
    }
  };

  const handleVoteComplete = (result) => {
    if (result.success) {
      toast.success('🗳️ Your vote has been recorded successfully!');
      navigate('/vote-success', {
        state: {
          candidateName: result.candidate?.name,
          electionName: electionName,
          transactionHash: result.transactionHash,
          timestamp: new Date().toLocaleString()
        }
      });
    } else {
      toast.error('Failed to record your vote. Please try again.');
    }
  };

  const handleSessionTerminated = (reason) => {
    switch (reason) {
      case 'MULTIPLE_FACES':
        toast.error('⚠️ Multiple faces detected. Voting session ended for security.');
        // Auto logout
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        navigate('/', { replace: true });
        break;
      case 'NO_FACE':
        toast.error('🚫 No face detected. Voting session ended for security.');
        // Auto logout
        localStorage.removeItem('token');
        localStorage.removeItem('userType');
        navigate('/', { replace: true });
        break;
      case 'TIMER_EXPIRED':
        toast.error('⏰ Voting window expired. Please re-login to try again.');
        navigate('/voting-dashboard');
        break;
      default:
        toast.error('Session terminated for security reasons.');
        navigate('/voting-dashboard');
    }
  };

  if (loading) {
    return (
      <div className="cast-vote-loading">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <h2>Preparing Voting Session</h2>
          <p>Loading voter information and security systems...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cast-vote-error">
        <div className="error-container">
          <h2>⚠️ Error Loading Voting Session</h2>
          <p>{error}</p>
          <button 
            onClick={() => navigate('/voting-dashboard')} 
            className="btn-back"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cast-vote-container">
      <VotingSession
        voterId={voter?._id}
        electionId={electionId}
        onVoteComplete={handleVoteComplete}
        onSessionTerminated={handleSessionTerminated}
      />
    </div>
  );
}

export default CastVote;

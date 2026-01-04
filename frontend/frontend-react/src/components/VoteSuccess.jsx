import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import IconComponent from './IconComponent';
import { toast } from 'react-toastify';
import './VoteSuccess.css';

function VoteSuccess() {
  const navigate = useNavigate();
  const location = useLocation();
  const [showDetails, setShowDetails] = useState(false);

  // Get vote data from navigation state
  const voteData = location.state || {};
  
  const {
    electionName = 'Unknown Election',
    candidateName = 'Unknown Candidate',
    transactionHash,
    timestamp = new Date().toLocaleString()
  } = voteData;

  useEffect(() => {
    // If no vote data, redirect to dashboard
    if (!location.state || !candidateName || candidateName === 'Unknown Candidate') {
      toast.error('Invalid access. Please vote through the proper channel.');
      navigate('/voting-dashboard');
      return;
    }

    // Show success message
    toast.success('🗳️ Your vote has been successfully recorded!');

    // Prevent user from voting again by marking in localStorage
    const votedElections = JSON.parse(localStorage.getItem('votedElections') || '[]');
    const electionId = location.state?.electionId;
    if (electionId && !votedElections.includes(electionId)) {
      votedElections.push(electionId);
      localStorage.setItem('votedElections', JSON.stringify(votedElections));
    }
  }, [location.state, candidateName, navigate]);

  const copyTransactionHash = () => {
    if (transactionHash) {
      navigator.clipboard.writeText(transactionHash);
      toast.success('Transaction hash copied to clipboard!');
    }
  };

  const returnToDashboard = () => {
    navigate('/voting-dashboard');
  };

  const formatTransactionHash = (hash) => {
    if (!hash) return 'Not available';
    if (hash.length > 20) {
      return `${hash.substring(0, 10)}...${hash.substring(hash.length - 10)}`;
    }
    return hash;
  };

  return (
    <div className="vote-success-container">
      <div className="vote-success-card">
        {/* Success Icon */}
        <div className="success-icon-container">
          <div className="success-icon-backdrop">
            <IconComponent icon="check-circle" size="80" className="success-icon" />
          </div>
          <div className="success-animation">
            <div className="success-pulse"></div>
          </div>
        </div>

        {/* Success Message */}
        <div className="success-content">
          <h1 className="success-title">Vote Recorded Successfully!</h1>
          <p className="success-message">
            Your vote has been securely recorded on the blockchain and cannot be changed.
          </p>
        </div>

        {/* Vote Details */}
        <div className="vote-details">
          <div className="detail-row">
            <span className="detail-label">Election:</span>
            <span className="detail-value">{electionName}</span>
          </div>
          <div className="detail-row highlight">
            <span className="detail-label">Your Vote:</span>
            <span className="detail-value candidate-name">
              <IconComponent icon="person" size="16" />
              {candidateName}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Timestamp:</span>
            <span className="detail-value">{timestamp}</span>
          </div>
        </div>

        {/* Blockchain Details */}
        {transactionHash && (
          <div className="blockchain-section">
            <div className="blockchain-header" onClick={() => setShowDetails(!showDetails)}>
              <IconComponent icon="blockchain" size="20" />
              <span>Blockchain Receipt</span>
              <IconComponent 
                icon={showDetails ? "arrow-left" : "arrow-right"} 
                size="16" 
                className="toggle-icon"
              />
            </div>
            
            {showDetails && (
              <div className="blockchain-details">
                <div className="transaction-hash">
                  <label>Transaction Hash:</label>
                  <div className="hash-container">
                    <code className="hash-code">{formatTransactionHash(transactionHash)}</code>
                    <button 
                      onClick={copyTransactionHash}
                      className="copy-button"
                      title="Copy full transaction hash"
                    >
                      <IconComponent icon="check" size="14" />
                    </button>
                  </div>
                </div>
                <p className="blockchain-info">
                  This hash is your digital receipt. It proves your vote was recorded on the blockchain
                  and can be used to verify your vote in the public ledger.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Security Notice */}
        <div className="security-notice">
          <IconComponent icon="shield" size="20" />
          <div className="notice-content">
            <h4>Vote Security Confirmed</h4>
            <p>Your vote was cast under secure conditions with identity verification and anti-fraud monitoring.</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="success-actions">
          <button 
            onClick={returnToDashboard}
            className="return-button primary"
          >
            <IconComponent icon="ballot" size="20" />
            Return to Dashboard
          </button>
        </div>

        {/* Important Notice */}
        <div className="important-notice">
          <IconComponent icon="info" size="16" />
          <span>You cannot vote again in this election. Your vote is final and immutable.</span>
        </div>
      </div>
    </div>
  );
}

export default VoteSuccess;

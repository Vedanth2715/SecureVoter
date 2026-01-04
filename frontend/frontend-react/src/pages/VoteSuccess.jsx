import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import IconComponent from '../components/IconComponent';
import './VoteSuccess.css';

function VoteSuccess() {
  const navigate = useNavigate();
  const location = useLocation();
  
  const {
    electionName,
    candidateName,
    transactionHash,
    timestamp
  } = location.state || {};

  useEffect(() => {
    // If no data, redirect to dashboard
    if (!electionName || !candidateName) {
      navigate('/voting-dashboard');
      return;
    }

    // Auto-redirect to dashboard after 10 seconds
    const timer = setTimeout(() => {
      navigate('/voting-dashboard');
    }, 10000);

    return () => clearTimeout(timer);
  }, [navigate, electionName, candidateName]);

  const handleReturnToDashboard = () => {
    navigate('/voting-dashboard');
  };

  if (!electionName || !candidateName) {
    return (
      <div className="vote-success-container loading">
        <div className="loading-message">
          <div className="spinner-modern"></div>
          <p>Processing vote confirmation...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="vote-success-container">
      <div className="success-content">
        {/* Success Animation */}
        <div className="success-animation">
          <div className="success-circle">
            <div className="success-checkmark">
              <IconComponent icon="check" size="64" />
            </div>
          </div>
          <div className="success-ripples">
            <div className="ripple"></div>
            <div className="ripple"></div>
            <div className="ripple"></div>
          </div>
        </div>

        {/* Success Message */}
        <div className="success-message">
          <h1 className="success-title">Vote Cast Successfully!</h1>
          <p className="success-subtitle">
            Your vote has been securely recorded and cannot be changed
          </p>
        </div>

        {/* Vote Details Card */}
        <div className="vote-details-card">
          <div className="card-header">
            <div className="header-icon">
              <IconComponent icon="ballot" size="24" />
            </div>
            <h2>Vote Confirmation</h2>
          </div>
          
          <div className="card-content">
            <div className="detail-row">
              <span className="detail-label">Election:</span>
              <span className="detail-value">{electionName}</span>
            </div>
            
            <div className="detail-row">
              <span className="detail-label">Your Choice:</span>
              <span className="detail-value candidate-name">{candidateName}</span>
            </div>
            
            <div className="detail-row">
              <span className="detail-label">Time:</span>
              <span className="detail-value">{timestamp}</span>
            </div>
            
            {transactionHash && (
              <div className="detail-row">
                <span className="detail-label">Blockchain Hash:</span>
                <span className="detail-value transaction-hash">
                  {transactionHash.slice(0, 10)}...{transactionHash.slice(-10)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Security Features */}
        <div className="security-features">
          <h3>Your Vote is Protected By:</h3>
          <div className="features-grid">
            <div className="feature-item">
              <div className="feature-icon">
                <IconComponent icon="shield" size="20" />
              </div>
              <div className="feature-text">
                <strong>End-to-End Security</strong>
                <p>Encrypted and verified</p>
              </div>
            </div>
            
            <div className="feature-item">
              <div className="feature-icon blockchain">
                <IconComponent icon="link" size="20" />
              </div>
              <div className="feature-text">
                <strong>Blockchain Technology</strong>
                <p>Immutable and transparent</p>
              </div>
            </div>
            
            <div className="feature-item">
              <div className="feature-icon">
                <IconComponent icon="fingerprint" size="20" />
              </div>
              <div className="feature-text">
                <strong>Biometric Verification</strong>
                <p>Identity confirmed</p>
              </div>
            </div>
            
            <div className="feature-item">
              <div className="feature-icon">
                <IconComponent icon="lock" size="20" />
              </div>
              <div className="feature-text">
                <strong>Anonymous Voting</strong>
                <p>Privacy guaranteed</p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="action-buttons">
          <button 
            onClick={handleReturnToDashboard}
            className="return-button"
          >
            <IconComponent icon="home" size="20" />
            <span>Return to Dashboard</span>
          </button>
        </div>

        {/* Auto-redirect Notice */}
        <div className="auto-redirect-notice">
          <p>
            <IconComponent icon="clock" size="16" />
            You will be automatically redirected to the dashboard in a few seconds
          </p>
        </div>
      </div>

      {/* Background Celebration Animation */}
      <div className="celebration-background">
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
        <div className="confetti"></div>
      </div>
    </div>
  );
}

export default VoteSuccess;

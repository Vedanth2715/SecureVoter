import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './VoteConfirmation.css';
import BlockchainVerification from '../components/BlockchainVerification';
import API_CONFIG from '../services/apiConfig';

const VoteConfirmation = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState('pending'); // pending, confirmed, failed, verified
  const [timer, setTimer] = useState(10);
  const [error, setError] = useState('');
  const [showVerification, setShowVerification] = useState(false);
  const { transactionHash, electionId, voterId, mobileNumber } = location.state || {};

  useEffect(() => {
    if (!transactionHash || !electionId) {
      navigate('/voter/dashboard');
      return;
    }

    const checkTransactionStatus = async () => {
      try {
        const response = await axios.get(
          `${API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.BLOCKCHAIN.TRANSACTION_STATUS)}/${transactionHash}`
        );
        
        if (response.data.transaction?.status === 'confirmed') {
          setStatus('confirmed');
          // Show verification option after confirmation
          if (voterId && mobileNumber) {
            setShowVerification(true);
          }
        } else if (response.data.transaction?.status === 'failed') {
          setStatus('failed');
          setError(response.data.error || 'Transaction failed');
        }
      } catch (err) {
        console.error('Error checking transaction status:', err);
        setStatus('failed');
        setError('Failed to verify transaction status');
      }
    };

    const interval = setInterval(checkTransactionStatus, 3000);
    return () => clearInterval(interval);
  }, [transactionHash, electionId, voterId, mobileNumber, navigate]);

  useEffect(() => {
    let interval;
    if ((status === 'confirmed' || status === 'verified') && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else if (timer === 0) {
      navigate('/voter/dashboard');
    }
    return () => clearInterval(interval);
  }, [status, timer, navigate]);
  
  // Handle blockchain verification completion
  const handleVerificationComplete = (result) => {
    if (result.success) {
      setStatus('verified');
      setTimer(5); // Reset timer to 5 seconds after verification
      setShowVerification(false);
    } else {
      setError(result.message || 'Verification failed');
    }
  };

  const copyTransactionHash = () => {
    navigator.clipboard.writeText(transactionHash);
  };

  const printConfirmation = () => {
    window.print();
  };

  return (
    <div className="vote-confirmation">
      <div className={`confirmation-card ${status}`}>
        <div className="status-icon">
          {status === 'pending' && <div className="loading-spinner" />}
          {status === 'confirmed' && <div className="success-icon">✓</div>}
          {status === 'failed' && <div className="error-icon">×</div>}
        </div>

        <h2 className="status-title">
          {status === 'pending' && 'Processing Your Vote'}
          {status === 'confirmed' && 'Vote Confirmed!'}
          {status === 'failed' && 'Vote Failed'}
        </h2>

        <p className="status-message">
          {status === 'pending' && 'Please wait while we confirm your vote on the blockchain...'}
          {status === 'confirmed' && 'Your vote has been successfully recorded on the blockchain.'}
          {status === 'failed' && error}
        </p>

        {transactionHash && (
          <div className="transaction-details">
            <p className="transaction-hash">
              Transaction Hash:
              <span>{transactionHash.slice(0, 20)}...{transactionHash.slice(-8)}</span>
              <button onClick={copyTransactionHash} className="copy-button">
                Copy
              </button>
            </p>
          </div>
        )}

        {status === 'confirmed' && (
          <div className="confirmation-actions">
            <button onClick={printConfirmation} className="print-button">
              Print Confirmation
            </button>
            {!showVerification && (
              <p className="redirect-message">
                Redirecting to dashboard in {timer} seconds...
              </p>
            )}
          </div>
        )}
        
        {status === 'verified' && (
          <div className="verification-success">
            <p className="success-message">
              Your vote has been verified with OTP authentication!
            </p>
            <p className="redirect-message">
              Redirecting to dashboard in {timer} seconds...
            </p>
          </div>
        )}
        
        {showVerification && status === 'confirmed' && (
          <BlockchainVerification
            userId={voterId}
            mobileNumber={mobileNumber}
            transactionHash={transactionHash}
            onVerificationComplete={handleVerificationComplete}
          />
        )}

        {status === 'failed' && (
          <div className="error-actions">
            <button
              onClick={() => navigate('/voter/dashboard')}
              className="return-button"
            >
              Return to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoteConfirmation;
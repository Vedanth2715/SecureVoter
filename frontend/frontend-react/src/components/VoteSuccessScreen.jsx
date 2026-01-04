import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import IconComponent from './IconComponent';
import API_CONFIG from '../services/apiConfig';
import blockchainVerificationService from '../services/blockchainVerificationService';
import { toast } from 'react-toastify';
import './VoteSuccessScreen.css';

/**
 * Vote Success Screen Component
 * Shows vote confirmation, blockchain transaction hash, and digital receipt
 */
const VoteSuccessScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showReceipt, setShowReceipt] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [animationStep, setAnimationStep] = useState('entering'); // entering, showing, complete
  const [blockchainVerification, setBlockchainVerification] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const {
    electionName,
    candidateName,
    candidateParty,
    transactionHash,
    timestamp,
    voterId,
    voteData
  } = location.state || {};

  // Animation sequence and blockchain verification
  useEffect(() => {
    const timer1 = setTimeout(() => setAnimationStep('showing'), 500);
    const timer2 = setTimeout(() => setAnimationStep('complete'), 1500);
    
    // Start blockchain verification if we have a transaction hash
    if (transactionHash && blockchainVerificationService.isValidTransactionHash(transactionHash)) {
      verifyBlockchainTransaction();
    }
    
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [transactionHash]);

  // Redirect to dashboard after delay
  useEffect(() => {
    const redirectTimer = setTimeout(() => {
      if (!showReceipt) {
        navigate('/voting-dashboard');
      }
    }, 10000); // 10 seconds auto-redirect

    return () => clearTimeout(redirectTimer);
  }, [navigate, showReceipt]);

  const verifyBlockchainTransaction = async () => {
    setIsVerifying(true);
    
    try {
      console.log('🔗 Starting blockchain verification...');
      const verification = await blockchainVerificationService.verifyTransactionDetails(transactionHash);
      
      if (verification.success) {
        setBlockchainVerification(verification);
        console.log('✅ Blockchain verification completed:', verification);
        
        const status = verification.formattedDetails?.status || 'unknown';
        if (status === 'confirmed') {
          toast.success('🔗 Vote confirmed on blockchain!');
        } else if (status === 'pending') {
          toast.info('🔄 Vote is being processed on blockchain...');
        }
      } else {
        console.warn('⚠️ Blockchain verification failed:', verification.error);
        toast.warning('Blockchain verification unavailable');
        setBlockchainVerification({ success: false, error: verification.error });
      }
    } catch (error) {
      console.error('Blockchain verification error:', error);
      toast.error('Failed to verify blockchain transaction');
      setBlockchainVerification({ success: false, error: error.message });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDownloadReceipt = async () => {
    setIsDownloading(true);
    
    try {
      // Create receipt data
      const receiptData = {
        voteConfirmation: {
          electionName: electionName || 'Unknown Election',
          candidateName: candidateName || 'Unknown Candidate',
          candidateParty: candidateParty || 'Unknown Party',
          transactionHash: transactionHash || 'N/A',
          timestamp: timestamp || new Date().toLocaleString(),
          voterId: voterId || 'Anonymous',
          blockchainNetwork: 'SecureVoter Chain',
          confirmationId: `SV-${Date.now()}`
        }
      };

      // Generate receipt HTML
      const receiptHTML = generateReceiptHTML(receiptData);
      
      // Create and download blob
      const blob = new Blob([receiptHTML], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `vote-receipt-${Date.now()}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success('Receipt downloaded successfully!');
    } catch (error) {
      console.error('Error downloading receipt:', error);
      toast.error('Failed to download receipt');
    } finally {
      setIsDownloading(false);
    }
  };

  const generateReceiptHTML = (data) => {
    return `
<!DOCTYPE html>
<html>
<head>
    <title>Vote Receipt - SecureVoter</title>
    <style>
        body { 
            font-family: 'Segoe UI', system-ui, sans-serif; 
            max-width: 600px; 
            margin: 0 auto; 
            padding: 20px;
            background: #f8fafc;
        }
        .receipt { 
            background: white; 
            border-radius: 12px; 
            padding: 30px; 
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            border-left: 4px solid #10b981;
        }
        .header { 
            text-align: center; 
            border-bottom: 2px dashed #e5e7eb; 
            padding-bottom: 20px; 
            margin-bottom: 20px; 
        }
        .logo { 
            font-size: 24px; 
            font-weight: bold; 
            color: #1f2937; 
        }
        .subtitle { 
            color: #6b7280; 
            margin-top: 5px; 
        }
        .section { 
            margin: 20px 0; 
        }
        .section h3 { 
            color: #374151; 
            margin-bottom: 10px; 
            border-bottom: 1px solid #e5e7eb; 
            padding-bottom: 5px; 
        }
        .info-row { 
            display: flex; 
            justify-content: space-between; 
            padding: 8px 0; 
            border-bottom: 1px dotted #e5e7eb; 
        }
        .info-row:last-child { 
            border-bottom: none; 
        }
        .label { 
            font-weight: 500; 
            color: #374151; 
        }
        .value { 
            color: #6b7280; 
        }
        .hash { 
            font-family: 'Courier New', monospace; 
            font-size: 12px; 
            word-break: break-all; 
            background: #f3f4f6; 
            padding: 8px; 
            border-radius: 4px; 
        }
        .footer { 
            text-align: center; 
            color: #9ca3af; 
            font-size: 12px; 
            margin-top: 30px; 
            padding-top: 20px; 
            border-top: 1px dashed #e5e7eb; 
        }
        .verification { 
            background: #ecfdf5; 
            border: 1px solid #d1fae5; 
            border-radius: 8px; 
            padding: 15px; 
            margin: 20px 0; 
        }
        .verification-title { 
            color: #065f46; 
            font-weight: 600; 
        }
        .verification-text { 
            color: #047857; 
            font-size: 14px; 
            margin-top: 5px; 
        }
    </style>
</head>
<body>
    <div class="receipt">
        <div class="header">
            <div class="logo">🗳️ SecureVoter</div>
            <div class="subtitle">Digital Vote Receipt</div>
        </div>
        
        <div class="section">
            <h3>📋 Election Information</h3>
            <div class="info-row">
                <span class="label">Election:</span>
                <span class="value">${data.voteConfirmation.electionName}</span>
            </div>
            <div class="info-row">
                <span class="label">Date & Time:</span>
                <span class="value">${data.voteConfirmation.timestamp}</span>
            </div>
        </div>

        <div class="section">
            <h3>🗳️ Vote Details</h3>
            <div class="info-row">
                <span class="label">Candidate:</span>
                <span class="value">${data.voteConfirmation.candidateName}</span>
            </div>
            <div class="info-row">
                <span class="label">Party:</span>
                <span class="value">${data.voteConfirmation.candidateParty}</span>
            </div>
        </div>

        <div class="verification">
            <div class="verification-title">✅ Blockchain Verification</div>
            <div class="verification-text">
                This vote has been permanently recorded on the SecureVoter blockchain network.
            </div>
        </div>

        <div class="section">
            <h3>🔗 Blockchain Information</h3>
            <div class="info-row">
                <span class="label">Network:</span>
                <span class="value">${data.voteConfirmation.blockchainNetwork}</span>
            </div>
            <div class="info-row">
                <span class="label">Transaction Hash:</span>
                <div class="value">
                    <div class="hash">${data.voteConfirmation.transactionHash}</div>
                </div>
            </div>
            <div class="info-row">
                <span class="label">Confirmation ID:</span>
                <span class="value">${data.voteConfirmation.confirmationId}</span>
            </div>
        </div>

        <div class="footer">
            <p><strong>Important:</strong> Save this receipt as proof of your vote submission.</p>
            <p>Generated at ${new Date().toLocaleString()}</p>
            <p>SecureVoter - Transparent. Secure. Democratic.</p>
        </div>
    </div>
</body>
</html>`;
  };

  const handleViewOnBlockchain = () => {
    if (transactionHash) {
      // In a real implementation, this would link to the blockchain explorer
      const blockchainURL = `https://explorer.securevoter.com/tx/${transactionHash}`;
      window.open(blockchainURL, '_blank');
    } else {
      toast.info('Transaction hash not available');
    }
  };

  const handleReturnToDashboard = () => {
    navigate('/voting-dashboard', { replace: true });
  };

  if (!electionName || !candidateName) {
    // Redirect if no vote data is available
    navigate('/voting-dashboard', { replace: true });
    return null;
  }

  return (
    <div className="vote-success-screen">
      <div className={`success-container ${animationStep}`}>
        {/* Success Animation */}
        <div className="success-animation">
          <div className="checkmark-container">
            <div className="checkmark-circle">
              <div className="checkmark">
                <IconComponent icon="check" size="48" />
              </div>
            </div>
          </div>
          <div className="success-particles">
            {[...Array(6)].map((_, i) => (
              <div key={i} className={`particle particle-${i}`}>✨</div>
            ))}
          </div>
        </div>

        {/* Success Message */}
        <div className="success-message">
          <h1>Vote Successfully Cast!</h1>
          <p className="success-subtitle">
            Your vote has been securely recorded on the blockchain
          </p>
        </div>

        {/* Vote Summary */}
        <div className="vote-summary">
          <h2>Vote Summary</h2>
          <div className="summary-card">
            <div className="summary-header">
              <IconComponent icon="ballot" size="24" />
              <div>
                <h3>{electionName}</h3>
                <p className="timestamp">{timestamp}</p>
              </div>
            </div>
            
            <div className="candidate-summary">
              <div className="candidate-icon">
                <IconComponent icon="user-check" size="32" />
              </div>
              <div className="candidate-info">
                <h4>Your Vote</h4>
                <p className="candidate-name">{candidateName}</p>
                <p className="candidate-party">{candidateParty}</p>
              </div>
              <div className="vote-confirmed">
                <IconComponent icon="shield-check" size="24" />
                <span>Verified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Blockchain Information */}
        <div className="blockchain-info">
          <h2>Blockchain Verification</h2>
          <div className="blockchain-card">
            <div className="blockchain-header">
              <IconComponent icon="blockchain" size="24" />
              <div>
                <h3>Transaction Recorded</h3>
                <p>Your vote is permanently secured on the blockchain</p>
                {isVerifying && (
                  <div className="verification-progress">
                    <div className="spinner-small"></div>
                    <span>Verifying transaction...</span>
                  </div>
                )}
              </div>
            </div>
            
            {transactionHash && (
              <div className="transaction-hash">
                <label>Transaction Hash:</label>
                <div className="hash-container">
                  <code className="hash-value">{transactionHash}</code>
                  <button 
                    className="copy-button"
                    onClick={() => {
                      navigator.clipboard.writeText(transactionHash);
                      toast.success('Transaction hash copied!');
                    }}
                    title="Copy to clipboard"
                  >
                    <IconComponent icon="copy" size="16" />
                  </button>
                </div>
              </div>
            )}

            {/* Enhanced Verification Status */}
            {blockchainVerification && blockchainVerification.success && (
              <div className="verification-details">
                <div className={`verification-status ${blockchainVerification.formattedDetails?.statusColor || 'blue'}`}>
                  <IconComponent 
                    icon={blockchainVerification.formattedDetails?.status === 'confirmed' ? 'check-circle' : 
                          blockchainVerification.formattedDetails?.status === 'pending' ? 'clock' : 'info'} 
                    size="20" 
                  />
                  <span>{blockchainVerification.formattedDetails?.statusMessage || 'Status unknown'}</span>
                </div>
                
                <div className="verification-grid">
                  <div className="verification-item">
                    <span className="label">Block Number:</span>
                    <span className="value">{blockchainVerification.blockNumber?.toLocaleString() || 'Pending'}</span>
                  </div>
                  <div className="verification-item">
                    <span className="label">Confirmations:</span>
                    <span className="value">{blockchainVerification.confirmations || 0}</span>
                  </div>
                  <div className="verification-item">
                    <span className="label">Network:</span>
                    <span className="value">{blockchainVerification.network}</span>
                  </div>
                  <div className="verification-item">
                    <span className="label">Block Time:</span>
                    <span className="value">{blockchainVerification.formattedDetails?.timestamp || 'Unknown'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Verification Failed */}
            {blockchainVerification && !blockchainVerification.success && (
              <div className="verification-error">
                <IconComponent icon="alert" size="20" />
                <span>Verification temporarily unavailable</span>
                <button 
                  className="retry-verification"
                  onClick={verifyBlockchainTransaction}
                  disabled={isVerifying}
                >
                  <IconComponent icon="refresh" size="16" />
                  Retry
                </button>
              </div>
            )}

            <div className="blockchain-features">
              <div className="feature">
                <IconComponent icon="lock" size="20" />
                <span>Immutable Record</span>
              </div>
              <div className="feature">
                <IconComponent icon="shield" size="20" />
                <span>Cryptographically Secured</span>
              </div>
              <div className="feature">
                <IconComponent icon="eye" size="20" />
                <span>Publicly Verifiable</span>
              </div>
              {blockchainVerification?.success && blockchainVerification.formattedDetails?.status === 'confirmed' && (
                <div className="feature verified">
                  <IconComponent icon="check-circle" size="20" />
                  <span>Verified on Chain</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="success-actions">
          <button
            className="receipt-button"
            onClick={() => setShowReceipt(!showReceipt)}
          >
            <IconComponent icon="receipt" size="20" />
            {showReceipt ? 'Hide Receipt' : 'Show Digital Receipt'}
          </button>
          
          <button
            className="download-button"
            onClick={handleDownloadReceipt}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <>
                <div className="spinner-small"></div>
                Downloading...
              </>
            ) : (
              <>
                <IconComponent icon="download" size="20" />
                Download Receipt
              </>
            )}
          </button>

          {transactionHash && (
            <button
              className="blockchain-button"
              onClick={handleViewOnBlockchain}
            >
              <IconComponent icon="external-link" size="20" />
              View on Blockchain
            </button>
          )}
        </div>

        {/* Digital Receipt */}
        {showReceipt && (
          <div className="digital-receipt">
            <div className="receipt-header">
              <h3>Digital Receipt</h3>
              <button 
                className="close-receipt"
                onClick={() => setShowReceipt(false)}
              >
                <IconComponent icon="close" size="16" />
              </button>
            </div>
            
            <div className="receipt-content">
              <div className="receipt-section">
                <h4>Election Information</h4>
                <div className="receipt-row">
                  <span>Election:</span>
                  <span>{electionName}</span>
                </div>
                <div className="receipt-row">
                  <span>Date & Time:</span>
                  <span>{timestamp}</span>
                </div>
              </div>

              <div className="receipt-section">
                <h4>Vote Details</h4>
                <div className="receipt-row">
                  <span>Candidate:</span>
                  <span>{candidateName}</span>
                </div>
                <div className="receipt-row">
                  <span>Party:</span>
                  <span>{candidateParty}</span>
                </div>
              </div>

              <div className="receipt-section">
                <h4>Blockchain Verification</h4>
                <div className="receipt-row">
                  <span>Transaction Hash:</span>
                  <code className="receipt-hash">{transactionHash || 'N/A'}</code>
                </div>
                <div className="receipt-row">
                  <span>Network:</span>
                  <span>SecureVoter Chain</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Return to Dashboard */}
        <div className="return-actions">
          <button
            className="dashboard-button"
            onClick={handleReturnToDashboard}
          >
            <IconComponent icon="arrow-left" size="20" />
            Return to Dashboard
          </button>
          
          <div className="auto-redirect">
            <IconComponent icon="clock" size="16" />
            <span>Auto-redirect in 10 seconds</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VoteSuccessScreen;

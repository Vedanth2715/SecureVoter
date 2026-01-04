import React, { useState, useEffect } from 'react';
import IconComponent from './IconComponent';
import API_CONFIG from '../services/apiConfig';
import './VoteConfirmationModal.css';

/**
 * Vote Confirmation Modal
 * Shows selected candidate and security verification before final vote submission
 */
const VoteConfirmationModal = ({
  isOpen,
  candidate,
  election,
  timeRemaining,
  securityStatus,
  onConfirm,
  onCancel,
  isSubmitting = false,
  blockchainEnabled = true
}) => {
  const [confirmationStep, setConfirmationStep] = useState('verify'); // verify, confirm, submitting
  const [hasAgreedToTerms, setHasAgreedToTerms] = useState(false);
  const [showSecurityDetails, setShowSecurityDetails] = useState(false);
  const [finalCountdown, setFinalCountdown] = useState(null);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setConfirmationStep('verify');
      setHasAgreedToTerms(false);
      setShowSecurityDetails(false);
      setFinalCountdown(null);
    }
  }, [isOpen]);

  // Handle final countdown
  useEffect(() => {
    if (finalCountdown !== null && finalCountdown > 0) {
      const timer = setTimeout(() => {
        setFinalCountdown(finalCountdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else if (finalCountdown === 0) {
      handleConfirm();
    }
  }, [finalCountdown]);

  const handleProceedToConfirm = () => {
    if (!hasAgreedToTerms) {
      return;
    }
    setConfirmationStep('confirm');
  };

  const handleConfirm = () => {
    setConfirmationStep('submitting');
    if (onConfirm) {
      onConfirm();
    }
  };

  const handleCancel = () => {
    if (confirmationStep === 'submitting') {
      return; // Prevent cancellation during submission
    }
    if (onCancel) {
      onCancel();
    }
  };

  const getSecurityStatusInfo = () => {
    switch (securityStatus?.level) {
      case 'secure':
        return {
          icon: 'shield-check',
          color: 'green',
          text: 'Security Verified',
          description: 'Face detection active and verified'
        };
      case 'warning':
        return {
          icon: 'shield-exclamation',
          color: 'yellow',
          text: 'Security Warning',
          description: 'Minor security issues detected'
        };
      case 'error':
        return {
          icon: 'shield-x',
          color: 'red',
          text: 'Security Error',
          description: 'Security system issues detected'
        };
      default:
        return {
          icon: 'shield',
          color: 'blue',
          text: 'Security Active',
          description: 'Monitoring in progress'
        };
    }
  };

  const securityInfo = getSecurityStatusInfo();

  const formatTimeRemaining = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="vote-confirmation-modal-overlay">
      <div className={`vote-confirmation-modal ${confirmationStep}`}>
        {/* Header */}
        <div className="modal-header">
          <div className="header-content">
            <IconComponent icon="vote" size="24" />
            <h2>
              {confirmationStep === 'verify' && 'Verify Your Vote'}
              {confirmationStep === 'confirm' && 'Final Confirmation'}
              {confirmationStep === 'submitting' && 'Submitting Vote...'}
            </h2>
            {confirmationStep !== 'submitting' && (
              <button 
                className="close-button" 
                onClick={handleCancel}
                aria-label="Close"
              >
                <IconComponent icon="close" size="20" />
              </button>
            )}
          </div>
          
          {/* Time remaining indicator */}
          <div className="time-indicator">
            <IconComponent icon="clock" size="16" />
            <span className="time-text">{formatTimeRemaining(timeRemaining)}</span>
          </div>
        </div>

        {/* Content */}
        <div className="modal-content">
          {/* Verification Step */}
          {confirmationStep === 'verify' && (
            <div className="verification-step">
              {/* Election Info */}
              <div className="election-info">
                <h3>Election</h3>
                <div className="info-card">
                  <IconComponent icon="ballot" size="20" />
                  <div>
                    <div className="election-name">{election?.name}</div>
                    <div className="election-description">{election?.description}</div>
                  </div>
                </div>
              </div>

              {/* Candidate Selection */}
              <div className="candidate-selection">
                <h3>Your Selection</h3>
                <div className="candidate-card-large">
                  <div className="candidate-photo-large">
                    {candidate?.photo ? (
                      <img 
                        src={`${API_CONFIG.BASE_URL}${candidate.photo}`}
                        alt={candidate.name}
                        onError={(e) => {
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <div className="candidate-avatar-large" style={{ display: candidate?.photo ? 'none' : 'flex' }}>
                      <IconComponent icon="profile" size="48" />
                    </div>
                  </div>
                  <div className="candidate-details-large">
                    <h4>{candidate?.name}</h4>
                    <p className="party">{candidate?.party}</p>
                    {candidate?.candidateNumber && (
                      <p className="number">Candidate #{candidate.candidateNumber}</p>
                    )}
                    {candidate?.symbol && (
                      <p className="symbol">Symbol: {candidate.symbol}</p>
                    )}
                  </div>
                  <div className="selection-confirmed">
                    <IconComponent icon="check-circle" size="24" />
                  </div>
                </div>
              </div>

              {/* Security Status */}
              <div className="security-status">
                <div className="security-header">
                  <h3>Security Status</h3>
                  <button 
                    className="toggle-details"
                    onClick={() => setShowSecurityDetails(!showSecurityDetails)}
                  >
                    <IconComponent icon={showSecurityDetails ? 'minimize' : 'maximize'} size="16" />
                    {showSecurityDetails ? 'Hide Details' : 'Show Details'}
                  </button>
                </div>
                
                <div className={`security-card ${securityInfo.color}`}>
                  <div className="security-main">
                    <IconComponent icon={securityInfo.icon} size="20" />
                    <div>
                      <div className="security-status-text">{securityInfo.text}</div>
                      <div className="security-description">{securityInfo.description}</div>
                    </div>
                  </div>
                  
                  {showSecurityDetails && (
                    <div className="security-details">
                      <div className="security-item">
                        <IconComponent icon="eye" size="16" />
                        <span>Face Detection: {securityStatus?.faceDetectionActive ? 'Active' : 'Inactive'}</span>
                      </div>
                      <div className="security-item">
                        <IconComponent icon="shield" size="16" />
                        <span>Biometric: {securityStatus?.biometricVerified ? 'Verified' : 'Pending'}</span>
                      </div>
                      <div className="security-item">
                        <IconComponent icon="lock" size="16" />
                        <span>Security Level: {securityStatus?.securityLevel || 'Unknown'}</span>
                      </div>
                      {blockchainEnabled && (
                        <div className="security-item">
                          <IconComponent icon="blockchain" size="16" />
                          <span>Blockchain: Ready</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Terms Agreement */}
              <div className="terms-agreement">
                <label className="checkbox-container">
                  <input
                    type="checkbox"
                    checked={hasAgreedToTerms}
                    onChange={(e) => setHasAgreedToTerms(e.target.checked)}
                  />
                  <span className="checkmark"></span>
                  <span className="terms-text">
                    I confirm that this is my intended vote and I understand that this action cannot be undone.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Confirmation Step */}
          {confirmationStep === 'confirm' && (
            <div className="confirmation-step">
              <div className="final-confirmation">
                <div className="confirmation-icon">
                  <IconComponent icon="alert" size="48" />
                </div>
                <h3>Final Confirmation</h3>
                <p className="confirmation-text">
                  You are about to cast your vote for <strong>{candidate?.name}</strong> 
                  from the <strong>{candidate?.party}</strong> party.
                </p>
                
                {blockchainEnabled && (
                  <div className="blockchain-notice">
                    <IconComponent icon="blockchain" size="20" />
                    <span>This vote will be permanently recorded on the blockchain</span>
                  </div>
                )}

                <div className="warning-box">
                  <IconComponent icon="warning" size="20" />
                  <p><strong>Warning:</strong> Once submitted, this vote cannot be changed or cancelled.</p>
                </div>

                {finalCountdown !== null && (
                  <div className="countdown-display">
                    <div className="countdown-circle">
                      <span>{finalCountdown}</span>
                    </div>
                    <p>Auto-submitting in {finalCountdown} seconds...</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Submitting Step */}
          {confirmationStep === 'submitting' && (
            <div className="submitting-step">
              <div className="submission-progress">
                <div className="progress-animation">
                  <div className="spinner-large"></div>
                </div>
                <h3>Submitting Your Vote</h3>
                <div className="progress-steps">
                  <div className="step active">
                    <IconComponent icon="check" size="16" />
                    <span>Validating vote</span>
                  </div>
                  <div className={`step ${isSubmitting ? 'active' : ''}`}>
                    <IconComponent icon="blockchain" size="16" />
                    <span>Recording to blockchain</span>
                  </div>
                  <div className="step">
                    <IconComponent icon="shield" size="16" />
                    <span>Finalizing security</span>
                  </div>
                </div>
                <p className="submission-note">
                  Please do not close this window or navigate away.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          {confirmationStep === 'verify' && (
            <div className="verification-actions">
              <button 
                className="cancel-button"
                onClick={handleCancel}
              >
                <IconComponent icon="arrow-left" size="16" />
                Back to Selection
              </button>
              <button 
                className={`proceed-button ${!hasAgreedToTerms ? 'disabled' : ''}`}
                onClick={handleProceedToConfirm}
                disabled={!hasAgreedToTerms}
              >
                Proceed to Confirmation
                <IconComponent icon="arrow-right" size="16" />
              </button>
            </div>
          )}

          {confirmationStep === 'confirm' && (
            <div className="confirmation-actions">
              <button 
                className="cancel-button"
                onClick={() => setConfirmationStep('verify')}
              >
                <IconComponent icon="arrow-left" size="16" />
                Back
              </button>
              <button 
                className="submit-button"
                onClick={() => setFinalCountdown(3)}
              >
                <IconComponent icon="vote" size="16" />
                Submit Vote
              </button>
            </div>
          )}

          {confirmationStep === 'submitting' && (
            <div className="submitting-actions">
              <div className="submission-info">
                <IconComponent icon="info" size="16" />
                <span>Submission in progress...</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VoteConfirmationModal;

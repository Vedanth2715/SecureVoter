import React, { useState, useEffect } from 'react';
import { Box, Button, TextField, Typography, CircularProgress, Alert, Paper } from '@mui/material';
import blockchainVerificationService from '../services/blockchainVerificationService';

/**
 * Component for blockchain transaction verification using OTP
 */
const BlockchainVerification = ({ userId, mobileNumber, transactionHash, onVerificationComplete }) => {
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [remainingTime, setRemainingTime] = useState(60);
  const [transactionDetails, setTransactionDetails] = useState(null);

  // Request OTP when component mounts
  useEffect(() => {
    if (userId && mobileNumber && transactionHash) {
      requestOTP();
    }
  }, [userId, mobileNumber, transactionHash]);

  // Countdown timer for OTP expiration
  useEffect(() => {
    let timer;
    if (otpSent && remainingTime > 0) {
      timer = setTimeout(() => {
        setRemainingTime(prev => prev - 1);
      }, 1000);
    }
    return () => clearTimeout(timer);
  }, [otpSent, remainingTime]);

  // Request OTP for verification
  const requestOTP = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      const response = await blockchainVerificationService.requestVerificationOTP(
        userId,
        mobileNumber,
        transactionHash
      );
      
      setOtpSent(true);
      setRemainingTime(60); // Reset timer to 60 seconds
      
      // Get transaction details
      await getTransactionDetails();
    } catch (error) {
      setError(error.message || 'Failed to send verification code');
    } finally {
      setIsLoading(false);
    }
  };

  // Verify transaction with OTP
  const verifyTransaction = async () => {
    if (!otp) {
      setError('Please enter the verification code');
      return;
    }

    try {
      setIsLoading(true);
      setError('');
      
      const response = await blockchainVerificationService.verifyTransaction(
        userId,
        transactionHash,
        otp
      );
      
      setSuccess(true);
      
      // Call the completion callback with verification result
      if (onVerificationComplete) {
        onVerificationComplete(response);
      }
    } catch (error) {
      setError(error.message || 'Verification failed');
    } finally {
      setIsLoading(false);
    }
  };

  // Get transaction details
  const getTransactionDetails = async () => {
    try {
      const response = await blockchainVerificationService.getTransactionStatus(transactionHash);
      setTransactionDetails(response.transaction);
    } catch (error) {
      console.error('Error getting transaction details:', error);
      // Don't set error state here to avoid confusing the user
    }
  };

  // Format transaction hash for display
  const formatTransactionHash = (hash) => {
    if (!hash) return '';
    return `${hash.substring(0, 6)}...${hash.substring(hash.length - 4)}`;
  };

  return (
    <Paper elevation={3} sx={{ p: 3, maxWidth: 500, mx: 'auto', mt: 3 }}>
      <Typography variant="h5" gutterBottom>
        Verify Your Vote
      </Typography>
      
      {transactionDetails && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" color="text.secondary">
            Transaction: {formatTransactionHash(transactionHash)}
          </Typography>
          <Typography variant="subtitle2" color="text.secondary">
            Status: {transactionDetails.status}
          </Typography>
          {transactionDetails.timestamp && (
            <Typography variant="subtitle2" color="text.secondary">
              Time: {new Date(transactionDetails.timestamp).toLocaleString()}
            </Typography>
          )}
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>Transaction verified successfully!</Alert>}

      {!success && (
        <Box>
          <Typography variant="body2" sx={{ mb: 2 }}>
            A verification code has been sent to your mobile number. Please enter it below to verify your vote on the blockchain.
          </Typography>
          
          <TextField
            label="Verification Code"
            variant="outlined"
            fullWidth
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            disabled={isLoading || success}
            sx={{ mb: 2 }}
          />
          
          {otpSent && remainingTime > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Code expires in: {remainingTime} seconds
            </Typography>
          )}
          
          {otpSent && remainingTime <= 0 && (
            <Typography variant="body2" color="error" sx={{ mb: 1 }}>
              Verification code expired
            </Typography>
          )}
          
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
            <Button
              variant="outlined"
              onClick={requestOTP}
              disabled={isLoading || (!otpSent || remainingTime > 0)}
            >
              Resend Code
            </Button>
            
            <Button
              variant="contained"
              onClick={verifyTransaction}
              disabled={isLoading || !otp || success || (otpSent && remainingTime <= 0)}
            >
              {isLoading ? <CircularProgress size={24} /> : 'Verify'}
            </Button>
          </Box>
        </Box>
      )}
    </Paper>
  );
};

export default BlockchainVerification;
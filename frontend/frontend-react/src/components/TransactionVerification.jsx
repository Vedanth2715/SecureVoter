import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './TransactionVerification.css';
import API_CONFIG from '../services/apiConfig';

const TransactionVerification = ({ transactionHash, electionId }) => {
  const [transaction, setTransaction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  
  useEffect(() => {
    // Fetch transaction details when component mounts
    if (transactionHash) {
      fetchTransactionDetails();
    }
  }, [transactionHash]);
  
  const fetchTransactionDetails = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      const response = await axios.get(`${API_CONFIG.BASE_URL}/api/blockchain/transaction/${transactionHash}`, API_CONFIG.AXIOS_CONFIG);
      
      if (response.data.success) {
        setTransaction(response.data.transaction);
      } else {
        setError(response.data.message || 'Failed to fetch transaction details');
      }
    } catch (error) {
      setError(error.response?.data?.message || 'Failed to fetch transaction details');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Format timestamp to readable date and time
  const formatTimestamp = (timestamp) => {
    if (!timestamp) return 'N/A';
    
    const date = new Date(timestamp * 1000);
    return date.toLocaleString();
  };
  
  // Shorten address for display
  const shortenAddress = (address) => {
    if (!address) return 'N/A';
    
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
  };
  
  // Render loading state
  if (isLoading) {
    return (
      <div className="transaction-verification-container">
        <div className="loading-spinner"></div>
        <p>Loading transaction details...</p>
      </div>
    );
  }
  
  // Render error state
  if (error) {
    return (
      <div className="transaction-verification-container">
        <div className="error-icon">❌</div>
        <h3>Error Loading Transaction</h3>
        <p>{error}</p>
        <button onClick={fetchTransactionDetails} className="retry-button">
          Retry
        </button>
      </div>
    );
  }
  
  // Render transaction details
  return (
    <div className="transaction-verification-container">
      <h2>Transaction Verification</h2>
      
      <div className="transaction-status">
        <div className="status-icon">
          {transaction?.status === 'confirmed' ? '✅' : '⏳'}
        </div>
        <h3>
          {transaction?.status === 'confirmed' 
            ? 'Transaction Confirmed' 
            : 'Transaction Pending'}
        </h3>
      </div>
      
      <div className="transaction-details">
        <div className="detail-row">
          <span className="detail-label">Transaction Hash:</span>
          <span className="detail-value">
            <a 
              href={`https://etherscan.io/tx/${transactionHash}`} 
              target="_blank" 
              rel="noopener noreferrer"
            >
              {shortenAddress(transactionHash)}
            </a>
          </span>
        </div>
        
        <div className="detail-row">
          <span className="detail-label">Block Number:</span>
          <span className="detail-value">
            {transaction?.blockNumber || 'Pending'}
          </span>
        </div>
        
        <div className="detail-row">
          <span className="detail-label">Timestamp:</span>
          <span className="detail-value">
            {formatTimestamp(transaction?.timestamp) || 'Pending'}
          </span>
        </div>
        
        <div className="detail-row">
          <span className="detail-label">From:</span>
          <span className="detail-value">
            {shortenAddress(transaction?.from)}
          </span>
        </div>
        
        <div className="detail-row">
          <span className="detail-label">To:</span>
          <span className="detail-value">
            {shortenAddress(transaction?.to)}
          </span>
        </div>
        
        <div className="detail-row">
          <span className="detail-label">Gas Used:</span>
          <span className="detail-value">
            {transaction?.gasUsed || 'Pending'}
          </span>
        </div>
      </div>
      
      <div className="verification-message">
        <p>
          This transaction has been securely recorded on the blockchain.
          Your vote is now immutable and cannot be altered.
        </p>
      </div>
      
      <div className="verification-actions">
        <button 
          onClick={() => window.print()} 
          className="print-button"
        >
          Print Receipt
        </button>
        
        <a 
          href={`https://etherscan.io/tx/${transactionHash}`} 
          target="_blank" 
          rel="noopener noreferrer"
          className="view-explorer-button"
        >
          View on Blockchain Explorer
        </a>
      </div>
    </div>
  );
};

export default TransactionVerification;
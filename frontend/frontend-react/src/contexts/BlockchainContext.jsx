import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';

const BlockchainContext = createContext();

export const useBlockchain = () => {
  const context = useContext(BlockchainContext);
  if (!context) {
    throw new Error('useBlockchain must be used within a BlockchainProvider');
  }
  return context;
};

export const BlockchainProvider = ({ children }) => {
  const [blockchainStatus, setBlockchainStatus] = useState({
    isConnected: false,
    isSyncing: false,
    lastBlock: 0,
    network: 'unknown',
    status: 'disconnected',
    error: null,
    lastUpdated: null
  });
  const [loading, setLoading] = useState(true);

  // Check blockchain status on component mount and periodically
  useEffect(() => {
    const checkBlockchainStatus = async () => {
      try {
        setLoading(true);
        const response = await axios.get(API_CONFIG.getBlockchainUrl('STATUS'), API_CONFIG.AXIOS_CONFIG);
        
        if (response.data.success) {
          setBlockchainStatus({
            isConnected: response.data.connected,
            isSyncing: response.data.syncing || false,
            lastBlock: response.data.lastBlock || 0,
            network: response.data.network || 'unknown',
            status: response.data.connected ? 'connected' : 'disconnected',
            error: null,
            lastUpdated: new Date().toISOString()
          });
        } else {
          setBlockchainStatus(prev => ({
            ...prev,
            status: 'error',
            error: response.data.message || 'Failed to get blockchain status',
            lastUpdated: new Date().toISOString()
          }));
        }
      } catch (error) {
        setBlockchainStatus(prev => ({
          ...prev,
          status: 'error',
          error: error.response?.data?.message || 'Blockchain service unavailable',
          lastUpdated: new Date().toISOString()
        }));
      } finally {
        setLoading(false);
      }
    };

    // Initial check
    checkBlockchainStatus();

    // Set up periodic checking (every 30 seconds)
    const intervalId = setInterval(checkBlockchainStatus, 30000);

    // Cleanup interval on component unmount
    return () => clearInterval(intervalId);
  }, []);

  // Manual status refresh function
  const refreshStatus = async () => {
    try {
      setLoading(true);
      const response = await axios.get(API_CONFIG.getBlockchainUrl('STATUS'), API_CONFIG.AXIOS_CONFIG);
      
      if (response.data.success) {
        setBlockchainStatus({
          isConnected: response.data.connected,
          isSyncing: response.data.syncing || false,
          lastBlock: response.data.lastBlock || 0,
          network: response.data.network || 'unknown',
          status: response.data.connected ? 'connected' : 'disconnected',
          error: null,
          lastUpdated: new Date().toISOString()
        });
      }
    } catch (error) {
      setBlockchainStatus(prev => ({
        ...prev,
        status: 'error',
        error: error.response?.data?.message || 'Failed to refresh blockchain status',
        lastUpdated: new Date().toISOString()
      }));
    } finally {
      setLoading(false);
    }
  };

  const value = {
    blockchainStatus,
    loading,
    refreshStatus,
    isBlockchainReady: blockchainStatus.isConnected && !blockchainStatus.isSyncing
  };

  return (
    <BlockchainContext.Provider value={value}>
      {children}
    </BlockchainContext.Provider>
  );
};

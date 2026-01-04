const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const axios = require('axios');
const blockchainService = require('../blockchain/blockchainService');

/**
 * Get complete system status
 */
router.get('/status', async (req, res) => {
  try {
    const systemStatus = {
      timestamp: new Date().toISOString(),
      services: {
        backend: { status: 'running', port: process.env.PORT || 5001 },
        database: await checkDatabase(),
        blockchain: await checkBlockchain(),
        biometric: await checkBiometricService()
      },
      environment: {
        nodeEnv: process.env.NODE_ENV || 'development',
        port: process.env.PORT || 5001,
        mongoUri: process.env.MONGO_URI ? '✅ Configured' : '❌ Not configured',
        jwtSecret: process.env.JWT_SECRET ? '✅ Configured' : '❌ Not configured',
        fast2smsKey: process.env.FAST2SMS_API_KEY ? '✅ Configured' : '❌ Not configured'
      }
    };

    const overallHealth = checkOverallHealth(systemStatus.services);
    
    return res.status(overallHealth.healthy ? 200 : 503).json({
      success: overallHealth.healthy,
      message: overallHealth.message,
      system: systemStatus
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error checking system status',
      error: error.message
    });
  }
});

/**
 * Check database connection
 */
const checkDatabase = async () => {
  try {
    const state = mongoose.connection.readyState;
    const states = {
      0: 'disconnected',
      1: 'connected', 
      2: 'connecting',
      3: 'disconnecting'
    };

    if (state === 1) {
      return {
        status: 'connected',
        state: states[state],
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        name: mongoose.connection.name
      };
    } else {
      return {
        status: 'disconnected',
        state: states[state],
        message: 'Database not connected'
      };
    }
  } catch (error) {
    return {
      status: 'error',
      message: error.message
    };
  }
};

/**
 * Check blockchain connection
 */
const checkBlockchain = async () => {
  try {
    const blockchainStatus = await blockchainService.checkConnection();
    return {
      status: blockchainStatus.connected ? 'connected' : 'disconnected',
      ...blockchainStatus
    };
  } catch (error) {
    return {
      status: 'error',
      message: error.message
    };
  }
};

/**
 * Check biometric service
 */
const checkBiometricService = async () => {
  try {
    const biometricUrl = process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002';
    const response = await axios.get(`${biometricUrl}/health`, { timeout: 5000 });
    
    if (response.status === 200) {
      return {
        status: 'connected',
        url: biometricUrl,
        response: response.data
      };
    } else {
      return {
        status: 'error',
        url: biometricUrl,
        message: 'Unexpected response from biometric service'
      };
    }
  } catch (error) {
    return {
      status: 'disconnected',
      url: process.env.BIOMETRIC_SERVICE_URL || 'http://localhost:5002',
      message: error.code === 'ECONNREFUSED' ? 'Service not running' : error.message
    };
  }
};

/**
 * Check overall system health
 */
const checkOverallHealth = (services) => {
  const criticalServices = ['backend', 'database'];
  const allServices = Object.keys(services);
  
  const healthyServices = allServices.filter(service => 
    services[service].status === 'running' || services[service].status === 'connected'
  );
  
  const criticalHealthy = criticalServices.every(service =>
    services[service].status === 'running' || services[service].status === 'connected'
  );
  
  if (criticalHealthy && healthyServices.length === allServices.length) {
    return { 
      healthy: true, 
      message: '🟢 All systems operational'
    };
  } else if (criticalHealthy) {
    return {
      healthy: true,
      message: '🟡 Core systems operational, some services may have issues'
    };
  } else {
    return {
      healthy: false,
      message: '🔴 Critical system failures detected'
    };
  }
};

module.exports = router;

/**
 * SecureVoter Enhanced Backend Server v2.0 - FIXED VERSION
 * Professional-grade secure voting system with streamlined middleware
 */

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

// Initialize database connection
const connectDB = require('./config/db');
connectDB();

// Initialize blockchain service
const blockchainService = require('./blockchain/blockchainService');

// Import routes
const authRoutes = require('./routes/authRoutes');
const voterRoutes = require('./routes/voterRoutes');
const voterManagementRoutes = require('./routes/voterManagementRoutes');
const adminRoutes = require('./routes/adminRoutes');
const blockchainRoutes = require('./routes/blockchainRoutes');
const electionRoutes = require('./routes/electionRoutes');
const candidateRoutes = require('./routes/candidateRoutes');
const biometricRoutes = require('./routes/biometricRoutes');
const systemRoutes = require('./routes/systemRoutes');
const votingRoutes = require('./routes/votingRoutes');
const loginAnalyticsRoutes = require('./routes/loginAnalyticsRoutes');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 5001;

// Simple logging middleware
const simpleLogger = (req, res, next) => {
  const start = Date.now();
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${req.ip}`);
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  
  next();
};

// Basic CORS configuration
const corsOptions = {
  origin: [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:5175',
    'http://127.0.0.1:5175',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ],
  credentials: true,
  optionsSuccessStatus: 200
};

// MIDDLEWARE SETUP
app.use(cors(corsOptions));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(simpleLogger);

// Serve static files for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

console.log('🔗 SecureVoter Backend v2.0 - Starting up...');

// ROUTES
app.use('/api/auth', authRoutes);
app.use('/api/voter', voterRoutes);
app.use('/api/admin/voters', voterManagementRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/blockchain', blockchainRoutes);
app.use('/api/election', electionRoutes);
app.use('/api/candidate', candidateRoutes);
app.use('/api/biometric', biometricRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/voting', votingRoutes);
app.use('/api/analytics/login', loginAnalyticsRoutes);

// DEVELOPMENT ENDPOINTS (only in development mode)
if (process.env.NODE_ENV !== 'production') {
  app.post('/api/dev/clear-rate-limits', (req, res) => {
    try {
      // Import and use the clear function
      const { clearAllRateLimits } = require('./scripts/clearIPBlocks');
      const result = clearAllRateLimits();
      
      console.log('🔧 Development: Rate limits cleared via API endpoint');
      
      res.json({
        success: true,
        message: 'Rate limits and IP blocks cleared successfully',
        result,
        note: 'This endpoint is only available in development mode',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error clearing rate limits:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to clear rate limits',
        error: error.message
      });
    }
  });
  
  console.log('🔧 Development endpoints enabled: /api/dev/clear-rate-limits');
}

// HEALTH AND STATUS ENDPOINTS
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'SecureVoter Backend v2.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '2.0.0',
    features: [
      'Enhanced Security',
      'Audit Logging', 
      'Blockchain Integration',
      'Biometric Authentication'
    ]
  });
});

app.get('/status', (req, res) => {
  const uptime = process.uptime();
  
  res.json({
    service: 'SecureVoter Backend API',
    version: '2.0.0',
    status: 'operational',
    uptime_seconds: uptime,
    uptime_formatted: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m ${Math.floor(uptime % 60)}s`,
    environment: process.env.NODE_ENV || 'development',
    features: {
      authentication: 'JWT + OTP',
      biometrics: 'Face Recognition + Liveness',
      blockchain: 'Ethereum Smart Contracts',
      security: 'Input Validation',
      monitoring: 'Basic Logging'
    },
    endpoints: {
      health: '/health',
      status: '/status'
    },
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    timestamp: new Date().toISOString()
  });
});

// Handle 404 routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.path,
    timestamp: new Date().toISOString()
  });
});

// Initialize blockchain connection on server start
blockchainService.initBlockchain()
  .then(success => {
    if (success) {
      console.log('✅ Blockchain connection initialized successfully');
    } else {
      console.log('⚠️ Failed to initialize blockchain connection - voting features may be limited');
    }
  })
  .catch(error => {
    console.error('❌ Error initializing blockchain connection:', error.message);
  });

// Initialize scheduled election status updates
const { scheduleStatusUpdates } = require('./middleware/electionStatusMiddleware');
scheduleStatusUpdates();
console.log('🗳️  Scheduled election status updates started (every 5 minutes)');

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server with IPv4 binding
const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n🗳️  SecureVoter Backend v2.0 - RUNNING`);
  console.log(`🌐 Server: http://localhost:${PORT}`);
  console.log(`📊 Health: http://localhost:${PORT}/health`);
  console.log(`📈 Status: http://localhost:${PORT}/status`);
  console.log(`🔗 Blockchain: http://localhost:${PORT}/api/blockchain/status`);
  console.log(`\n✅ Ready to accept connections!\n`);
});

// Handle server errors
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use. Please use a different port or kill the process using this port.`);
  } else {
    console.error('❌ Server error:', error);
  }
  process.exit(1);
});

module.exports = app;

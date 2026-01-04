/**
 * SecureVoter Enhanced Backend Server v2.0
 * Professional-grade secure voting system with comprehensive logging and monitoring
 */

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

// Enhanced logging and security systems
const logger = require('./utils/logger');
const securityMiddleware = require('./middleware/securityMiddleware'); // Using enhanced security middleware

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

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 5001;



// ENHANCED SECURITY MIDDLEWARE
// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// HTTPS enforcement (must be before other middleware)
app.use(securityMiddleware.enforceHTTPS());

// Security headers
app.use(securityMiddleware.securityHeaders());

// CORS with enhanced security
app.use(cors(securityMiddleware.corsOptions()));

// Request size limiting
app.use(securityMiddleware.requestSizeLimit());

// Body parsing middleware
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Enhanced request logging
app.use(logger.requestLogger());

// Security monitoring
app.use(securityMiddleware.securityMonitor());

// Input validation and sanitization
app.use(securityMiddleware.validateInput());

// Failed attempt tracking
app.use(securityMiddleware.trackFailedAttempts());

// Rate limiting for all routes
app.use(securityMiddleware.createRateLimiter());

// Log startup
logger.info('SecureVoter Enhanced Backend Server v2.0 starting up', {
  nodeVersion: process.version,
  environment: process.env.NODE_ENV || 'development',
  port: PORT
});

// Apply stricter rate limiting to authentication routes
app.use('/api/auth', securityMiddleware.authRateLimit());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/voter', voterRoutes);
app.use('/api/admin/voters', voterManagementRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/blockchain', blockchainRoutes);
app.use('/api/election', electionRoutes);
app.use('/api/candidate', candidateRoutes);
app.use('/api/biometric', biometricRoutes);
app.use('/api/biometric-enhanced', biometricRoutes); // Alias for enhanced frontend compatibility
app.use('/api/system', systemRoutes);

// ENHANCED MONITORING AND HEALTH ENDPOINTS

// Comprehensive health check
app.get('/health', (req, res) => {
  const healthStatus = logger.healthCheck();
  const systemStats = logger.getSystemStats();
  
  res.status(200).json({
    status: 'ok',
    service: 'SecureVoter Backend v2.0',
    timestamp: new Date().toISOString(),
    health: healthStatus,
    uptime: systemStats.application.uptimeFormatted,
    version: '2.0.0',
    features: [
      'Enhanced Security',
      'Rate Limiting',
      'Audit Logging',
      'Performance Monitoring',
      'Anti-Fraud Detection'
    ]
  });
});

// Detailed system metrics (admin only)
app.get('/metrics', securityMiddleware.strictRateLimit(), (req, res) => {
  try {
    const systemStats = logger.getSystemStats();
    const securityStats = securityMiddleware.getSecurityStats();
    
    // Check if user is admin (simple check for demo)
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.includes('admin')) {
      logger.security('Unauthorized metrics access attempt', {
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, null, req.ip);
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    res.json({
      timestamp: new Date().toISOString(),
      system: systemStats,
      security: securityStats,
      service_info: {
        name: 'SecureVoter Backend',
        version: '2.0.0',
        node_version: process.version,
        pid: process.pid
      }
    });
  } catch (error) {
    logger.error('Error retrieving metrics', error);
    res.status(500).json({ error: 'Failed to retrieve metrics' });
  }
});

// Security events endpoint (admin only)
app.get('/security-events', securityMiddleware.strictRateLimit(), (req, res) => {
  try {
    // Check if user is admin
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.includes('admin')) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const securityStats = securityMiddleware.getSecurityStats();
    res.json({
      timestamp: new Date().toISOString(),
      security_overview: securityStats,
      message: 'For detailed security logs, check logs/security.log'
    });
  } catch (error) {
    logger.error('Error retrieving security events', error);
    res.status(500).json({ error: 'Failed to retrieve security events' });
  }
});

// Service status endpoint
app.get('/status', (req, res) => {
  const uptime = process.uptime();
  const systemStats = logger.getSystemStats();
  
  res.json({
    service: 'SecureVoter Backend API',
    version: '2.0.0',
    status: 'operational',
    uptime_seconds: uptime,
    uptime_formatted: logger.formatDuration(uptime * 1000),
    total_requests: systemStats.application.totalRequests,
    environment: process.env.NODE_ENV || 'development',
    features: {
      authentication: 'JWT + OTP',
      biometrics: 'Face Recognition + Liveness',
      blockchain: 'Ethereum Smart Contracts',
      security: 'Rate Limiting + Input Validation',
      monitoring: 'Comprehensive Logging'
    },
    endpoints: {
      health: '/health',
      metrics: '/metrics (admin)',
      security: '/security-events (admin)',
      status: '/status'
    },
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware (must be last)
app.use((error, req, res, next) => {
  logger.error('Unhandled error in request', error, {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    timestamp: new Date().toISOString()
  });
});

// Handle 404 routes
app.use('*', (req, res) => {
  logger.warn('404 - Route not found', {
    method: req.method,
    path: req.path,
    ip: req.ip
  });
  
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
      logger.info('Blockchain connection initialized successfully');
    } else {
      logger.warn('Failed to initialize blockchain connection - voting features may be limited');
    }
  })
  .catch(error => {
    logger.error('Error initializing blockchain connection', error);
  });

// Graceful shutdown handling
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Uncaught exception handling
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', reason, { promise });
  process.exit(1);
});

// Start server with enhanced logging - explicitly bind to IPv4
const server = app.listen(PORT, '127.0.0.1', () => {
  logger.info(`🚀 SecureVoter Backend v2.0 started successfully`, {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    nodeVersion: process.version,
    pid: process.pid,
    timestamp: new Date().toISOString()
  });
  
  console.log(`\n🗳️  SecureVoter Backend v2.0 - RUNNING`);
  console.log(`🌐 Server: http://localhost:${PORT}`);
  console.log(`📊 Health: http://localhost:${PORT}/health`);
  console.log(`📈 Status: http://localhost:${PORT}/status`);
  console.log(`🔒 Security: Enhanced with rate limiting and monitoring`);
  console.log(`📝 Logs: Check logs/ directory for detailed logging`);
  console.log(`\n✅ Ready to accept connections!\n`);
});

// Handle server errors
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use`, error);
    console.error(`❌ Port ${PORT} is already in use. Please use a different port or kill the process using this port.`);
  } else {
    logger.error('Server error', error);
  }
  process.exit(1);
});

module.exports = app; // For testing

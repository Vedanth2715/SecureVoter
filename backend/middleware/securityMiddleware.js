/**
 * Enhanced Security Middleware
 * Provides rate limiting, input validation, and security headers
 */

const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const xss = require('xss');
const validator = require('validator');
const logger = require('../utils/logger');

class SecurityMiddleware {
    constructor() {
        this.failedAttempts = new Map();
        this.blockedIPs = new Set();
        this.userAttempts = new Map(); // Track user-specific attempts
        this.userLockouts = new Map(); // Track user lockouts
        this.cleanupInterval = setInterval(() => this.cleanup(), 15 * 60 * 1000); // 15 minutes
    }
    
    // Rate limiting configurations
    createRateLimiter(options = {}) {
        // More lenient settings in development
        const isDevelopment = process.env.NODE_ENV !== 'production';
        
        const defaultOptions = {
            windowMs: isDevelopment ? 5 * 60 * 1000 : 15 * 60 * 1000, // 5 minutes in dev, 15 in prod
            max: isDevelopment ? 1000 : 100, // Much higher limit in dev
            message: {
                error: 'Too many requests from this IP, please try again later.',
                retryAfter: isDevelopment ? '5 minutes' : '15 minutes'
            },
            standardHeaders: true,
            legacyHeaders: false,
            skip: (req) => {
                // Skip rate limiting for localhost in development
                if (isDevelopment && (req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === 'localhost')) {
                    return true;
                }
                return false;
            },
            handler: (req, res) => {
                logger.security('Rate limit exceeded', {
                    ip: req.ip,
                    userAgent: req.get('User-Agent'),
                    path: req.path,
                    timestamp: new Date().toISOString(),
                    environment: process.env.NODE_ENV
                }, null, req.ip);
                
                res.status(429).json(options.message || defaultOptions.message);
            }
        };
        
        return rateLimit({ ...defaultOptions, ...options });
    }
    
    // Strict rate limiting for sensitive endpoints
    strictRateLimit() {
        const isDevelopment = process.env.NODE_ENV !== 'production';
        return this.createRateLimiter({
            windowMs: isDevelopment ? 2 * 60 * 1000 : 5 * 60 * 1000, // 2 minutes in dev, 5 in prod
            max: isDevelopment ? 100 : 5, // Much higher limit in dev
            message: {
                error: 'Too many sensitive requests from this IP.',
                retryAfter: isDevelopment ? '2 minutes' : '5 minutes'
            }
        });
    }
    
    // Authentication rate limiting
    authRateLimit() {
        return this.createRateLimiter({
            windowMs: 10 * 60 * 1000, // 10 minutes
            max: 10, // 10 login attempts per 10 minutes
            message: {
                error: 'Too many authentication attempts.',
                retryAfter: '10 minutes'
            }
        });
    }
    
    // User-based rate limiting check
    checkUserRateLimit(userId, maxAttempts = 10, windowMinutes = 15) {
        const currentTime = Date.now();
        const windowStart = currentTime - (windowMinutes * 60 * 1000);
        
        // Clean old attempts
        if (this.userAttempts.has(userId)) {
            const attempts = this.userAttempts.get(userId).filter(timestamp => timestamp > windowStart);
            this.userAttempts.set(userId, attempts);
        }
        
        // Check lockout status
        if (this.userLockouts.has(userId) && this.userLockouts.get(userId) > currentTime) {
            const remaining = Math.ceil((this.userLockouts.get(userId) - currentTime) / 1000);
            return {
                allowed: false,
                message: `User temporarily locked. Try again in ${remaining} seconds.`,
                retryAfter: remaining
            };
        }
        
        // Check attempt count
        const attemptCount = this.userAttempts.get(userId)?.length || 0;
        if (attemptCount >= maxAttempts) {
            // Lock user for 30 minutes
            this.userLockouts.set(userId, currentTime + (30 * 60 * 1000));
            return {
                allowed: false,
                message: 'Too many attempts. User locked for 30 minutes.',
                retryAfter: 1800 // 30 minutes in seconds
            };
        }
        
        // Record this attempt
        if (!this.userAttempts.has(userId)) {
            this.userAttempts.set(userId, []);
        }
        this.userAttempts.get(userId).push(currentTime);
        
        return {
            allowed: true,
            remainingAttempts: maxAttempts - attemptCount - 1
        };
    }
    
    // User-based rate limiting middleware
    userRateLimit(options = {}) {
        const { maxAttempts = 10, windowMinutes = 15, getUserId } = options;
        
        return (req, res, next) => {
            let userId = null;
            
            // Extract user ID using provided function or from common request properties
            if (getUserId && typeof getUserId === 'function') {
                userId = getUserId(req);
            } else {
                // Try common user ID locations
                userId = req.body?.userId || req.body?.voter_id || req.body?.username || req.user?.id;
            }
            
            if (!userId) {
                // No user ID found, skip user-based limiting (IP-based still applies)
                return next();
            }
            
            const rateCheck = this.checkUserRateLimit(userId, maxAttempts, windowMinutes);
            
            if (!rateCheck.allowed) {
                logger.security('User rate limit exceeded', {
                    userId,
                    ip: req.ip,
                    userAgent: req.get('User-Agent'),
                    path: req.path,
                    message: rateCheck.message
                }, userId, req.ip);
                
                return res.status(429).json({
                    success: false,
                    error: rateCheck.message,
                    retryAfter: rateCheck.retryAfter
                });
            }
            
            // Add rate limit info to response headers
            res.set({
                'X-RateLimit-Remaining-User': rateCheck.remainingAttempts,
                'X-RateLimit-Window-User': `${windowMinutes} minutes`
            });
            
            next();
        };
    }
    
    // Helmet security headers
    securityHeaders() {
        const isDevelopment = process.env.NODE_ENV !== 'production';
        
        return helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
                    fontSrc: ["'self'", "https://fonts.gstatic.com"],
                    imgSrc: ["'self'", "data:", "https:", "blob:"],
                    scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                    connectSrc: [
                        "'self'", 
                        "http://localhost:5002", "http://localhost:5174", "http://localhost:5175", 
                        "http://127.0.0.1:8545", "http://127.0.0.1:5174", "http://127.0.0.1:5175", 
                        "http://localhost:5001", "http://127.0.0.1:5001",
                        "https://localhost:5002", "https://localhost:5174", "https://localhost:5175",
                        "https://127.0.0.1:5001", "ws:", "wss:"
                    ],
                    mediaSrc: ["'self'", "blob:"],
                    objectSrc: ["'none'"],
                    baseUri: ["'self'"],
                    frameAncestors: ["'none'"]
                },
                reportOnly: isDevelopment // Only report in development, enforce in production
            },
            strictTransportSecurity: {
                maxAge: 31536000, // 1 year
                includeSubDomains: true,
                preload: true
            },
            noSniff: true,
            xssFilter: true,
            referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
            permissionsPolicy: {
                camera: ['self'],
                microphone: [],
                geolocation: [],
                payment: [],
                usb: []
            },
            crossOriginEmbedderPolicy: false // Allow for development
        });
    }
    
    // HTTPS enforcement middleware
    enforceHTTPS() {
        return (req, res, next) => {
            if (process.env.NODE_ENV === 'production' && !req.secure && 
                req.get('X-Forwarded-Proto') !== 'https') {
                
                logger.security('HTTP request redirected to HTTPS', {
                    ip: req.ip,
                    originalUrl: req.originalUrl,
                    userAgent: req.get('User-Agent')
                }, null, req.ip);
                
                return res.redirect(301, `https://${req.get('Host')}${req.originalUrl}`);
            }
            next();
        };
    }
    
    // Input validation middleware
    validateInput() {
        return (req, res, next) => {
            try {
                // For admin login, use selective validation that doesn't break credentials
                if (req.path === '/api/auth/admin-login') {
                    // Special handling for admin login to prevent credential corruption
                    const originalBody = { ...req.body };
                    
                    // Basic validation for admin login
                    if (req.body.username && typeof req.body.username === 'string') {
                        req.body.username = req.body.username.trim().toLowerCase();
                    }
                    
                    // Password should remain unchanged for bcrypt comparison
                    // Log potential XSS attempts without modifying the password
                    const sanitizedForLogging = JSON.stringify({
                        ...req.body,
                        password: req.body.password ? '***' : undefined
                    });
                    
                    const originalForLogging = JSON.stringify({
                        ...originalBody,
                        password: originalBody.password ? '***' : undefined
                    });
                    
                    if (originalForLogging !== sanitizedForLogging) {
                        logger.security('Potential XSS attempt detected in admin login', {
                            ip: req.ip,
                            userAgent: req.get('User-Agent'),
                            path: req.path,
                            original: originalForLogging,
                            sanitized: sanitizedForLogging
                        }, null, req.ip);
                    }
                    
                    return next();
                }
                
                // For all other routes, use full validation
                const sanitizeObject = (obj, parentKey = '') => {
                    // Bypass sanitization for base64 image payloads to prevent corruption
                    if (typeof obj === 'string') {
                        const isBase64Image = parentKey && typeof parentKey === 'string' &&
                          (parentKey.toLowerCase() === 'imagedata' || parentKey.toLowerCase() === 'image' || parentKey.toLowerCase() === 'faceimage' || parentKey.toLowerCase() === 'photo' || parentKey.toLowerCase() === 'faceDataUrl'.toLowerCase());
                        if (isBase64Image && obj.startsWith('data:image/')) {
                            // Return as-is to keep base64 intact
                            return obj;
                        }
                        return xss(validator.escape(obj));
                    }
                    if (typeof obj === 'object' && obj !== null) {
                        const sanitized = Array.isArray(obj) ? [] : {};
                        for (const [key, value] of Object.entries(obj)) {
                            sanitized[key] = sanitizeObject(value, key);
                        }
                        return sanitized;
                    }
                    return obj;
                };
                
                // Sanitize request body
                if (req.body) {
                    // Debug: check for imageData corruption
                    if (req.body.imageData && req.body.imageData.startsWith('data:image/')) {
                        const originalLength = req.body.imageData.length;
                        req.body = sanitizeObject(req.body);
                        const newLength = req.body.imageData ? req.body.imageData.length : 0;
                        if (originalLength !== newLength) {
                            console.log('[MIDDLEWARE DEBUG] ImageData length changed:', { original: originalLength, new: newLength });
                        }
                    } else {
                        req.body = sanitizeObject(req.body);
                    }
                }
                
                // Validate common patterns
                if (req.body.email && !validator.isEmail(req.body.email)) {
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid email format'
                    });
                }
                
                if (req.body.phone && !validator.isMobilePhone(req.body.phone, 'any', { strictMode: false })) {
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid phone number format'
                    });
                }
                
                // Log potential XSS attempts (lightweight): avoid flagging legitimate base64 images
                try {
                    const originalBody = JSON.stringify(req.body);
                    const sanitizedBody = JSON.stringify(sanitizeObject(req.body));
                    if (originalBody !== sanitizedBody) {
                        // If the only diffs are in non-image fields, log; otherwise skip
                        const involvesImageData = originalBody.includes('data:image/');
                        if (!involvesImageData) {
                            logger.security('Potential XSS attempt detected', {
                                ip: req.ip,
                                userAgent: req.get('User-Agent'),
                                path: req.path,
                                original: originalBody,
                                sanitized: sanitizedBody
                            }, req.user?.id, req.ip);
                        }
                    }
                } catch (e) {
                    // Do not block request due to logging errors
                }
                
                next();
            } catch (error) {
                logger.error('Input validation error', error);
                res.status(500).json({
                    success: false,
                    message: 'Input validation failed'
                });
            }
        };
    }
    
    // Failed attempt tracking
    trackFailedAttempts() {
        return (req, res, next) => {
            const ip = req.ip;
            
            // Check if IP is blocked
            // Allow localhost IP to bypass blocking
            if (this.blockedIPs.has(ip) && ip !== '::1') {
                logger.security('Blocked IP attempted access', { ip }, null, ip);
                return res.status(403).json({
                    success: false,
                    message: 'Access denied'
                });
            }
            
            // Override res.json to track failed attempts
            const originalJson = res.json;
            res.json = (data) => {
                if (data && !data.success && res.statusCode >= 400) {
                    this.recordFailedAttempt(ip, req.path);
                }
                return originalJson.call(res, data);
            };
            
            next();
        };
    }
    
    recordFailedAttempt(ip, path) {
        const key = `${ip}:${path}`;
        const attempts = this.failedAttempts.get(key) || [];
        attempts.push(Date.now());
        
        // Keep only attempts from the last hour
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const recentAttempts = attempts.filter(time => time > oneHourAgo);
        
        this.failedAttempts.set(key, recentAttempts);
        
        // Log each failed attempt
        logger.security('Failed attempt recorded', {
            ip,
            path,
            totalAttempts: recentAttempts.length,
            timestamp: new Date().toISOString()
        });
        
        // Block IP if too many failed attempts
        if (recentAttempts.length >= 10) {
            this.blockedIPs.add(ip);
            logger.security('IP blocked due to excessive failed attempts', {
                ip,
                path,
                attempts: recentAttempts.length,
                blockDuration: '1 hour',
                timestamp: new Date().toISOString()
            }, null, ip);
            
            // Unblock after 1 hour
            setTimeout(() => {
                this.blockedIPs.delete(ip);
                logger.info(`IP ${ip} unblocked after timeout`, {
                    ip,
                    unblockTime: new Date().toISOString()
                });
            }, 60 * 60 * 1000);
        }
    }
    
    // CORS configuration for secure cross-origin requests
    corsOptions() {
        return {
            origin: (origin, callback) => {
                // Allow requests with no origin (like mobile apps or curl requests)
                if (!origin) return callback(null, true);
                
                const allowedOrigins = [
                    'http://localhost:5173',
                    'http://localhost:3000',
                    'http://localhost:5174',
                    'http://localhost:5175',
                    'http://127.0.0.1:5173',
                    'http://127.0.0.1:3000',
                    'http://127.0.0.1:5174',
                    'http://127.0.0.1:5175',
                    'http://localhost:5001',
                    'http://127.0.0.1:5001'
                ];
                
                if (allowedOrigins.includes(origin)) {
                    callback(null, true);
                } else {
                    logger.security('Blocked CORS request from unauthorized origin', {
                        origin,
                        timestamp: new Date().toISOString()
                    });
                    callback(new Error('Not allowed by CORS'));
                }
            },
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-User-Type', 'X-Admin-ID', 'X-Request-Time']
        };
    }
    
    // Request size limiting
    requestSizeLimit() {
        return (req, res, next) => {
            const maxSize = 10 * 1024 * 1024; // 10MB
            const contentLength = req.headers['content-length'];
            
            if (contentLength && parseInt(contentLength) > maxSize) {
                logger.security('Request size limit exceeded', {
                    ip: req.ip,
                    contentLength,
                    maxSize,
                    path: req.path
                });
                
                return res.status(413).json({
                    success: false,
                    message: 'Request too large'
                });
            }
            
            next();
        };
    }
    
    // Security event monitoring
    securityMonitor() {
        return (req, res, next) => {
            // Log suspicious patterns
            const suspiciousPatterns = [
                /\.\.[\/\\]/, // Directory traversal
                /<script[^>]*>.*?<\/script>/gi, // Script tags
                /javascript:/gi, // JavaScript protocol
                /vbscript:/gi, // VBScript protocol
                /on\w+\s*=/gi // Event handlers
            ];
            
            const requestString = JSON.stringify({
                url: req.url,
                query: req.query,
                body: req.body,
                headers: req.headers
            });
            
            for (const pattern of suspiciousPatterns) {
                if (pattern.test(requestString)) {
                    logger.security('Suspicious request pattern detected', {
                        ip: req.ip,
                        userAgent: req.get('User-Agent'),
                        path: req.path,
                        pattern: pattern.toString(),
                        request: requestString
                    }, req.user?.id, req.ip);
                    break;
                }
            }
            
            next();
        };
    }
    
    // Cleanup old data periodically
    cleanup() {
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const now = Date.now();
        
        // Clean up old failed attempts
        for (const [key, attempts] of this.failedAttempts.entries()) {
            const recentAttempts = attempts.filter(time => time > oneHourAgo);
            if (recentAttempts.length === 0) {
                this.failedAttempts.delete(key);
            } else {
                this.failedAttempts.set(key, recentAttempts);
            }
        }
        
        // Clean up old user attempts (15 minutes window)
        const fifteenMinutesAgo = now - (15 * 60 * 1000);
        for (const [userId, attempts] of this.userAttempts.entries()) {
            const recentAttempts = attempts.filter(time => time > fifteenMinutesAgo);
            if (recentAttempts.length === 0) {
                this.userAttempts.delete(userId);
            } else {
                this.userAttempts.set(userId, recentAttempts);
            }
        }
        
        // Clean up expired user lockouts
        for (const [userId, lockoutTime] of this.userLockouts.entries()) {
            if (lockoutTime <= now) {
                this.userLockouts.delete(userId);
                logger.info(`User lockout expired and removed for user: ${userId}`);
            }
        }
    }
    
    // Get security statistics
    getSecurityStats() {
        return {
            failedAttempts: this.failedAttempts.size,
            blockedIPs: this.blockedIPs.size,
            blockedIPsList: Array.from(this.blockedIPs),
            userAttempts: this.userAttempts.size,
            lockedUsers: this.userLockouts.size,
            lockedUsersList: Array.from(this.userLockouts.keys()),
            totalSecurityEvents: logger.securityEvents,
            lastCleanup: new Date().toISOString()
        };
    }
    
    // Reset rate limits for development (use with caution)
    resetRateLimits(userId = null) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('Rate limit reset not allowed in production');
        }
        
        if (userId) {
            // Reset specific user
            this.userAttempts.delete(userId);
            this.userLockouts.delete(userId);
            logger.info(`Rate limits reset for user: ${userId}`);
            return { message: `Rate limits reset for user: ${userId}` };
        } else {
            // Reset all rate limits
            this.failedAttempts.clear();
            this.blockedIPs.clear();
            this.userAttempts.clear();
            this.userLockouts.clear();
            logger.info('All rate limits reset');
            return { message: 'All rate limits reset' };
        }
    }
    
    // Get current rate limit status for a user
    getRateLimitStatus(userId) {
        const currentTime = Date.now();
        const windowStart = currentTime - (15 * 60 * 1000); // 15 minutes
        
        // Get recent attempts
        const attempts = this.userAttempts.get(userId) || [];
        const recentAttempts = attempts.filter(timestamp => timestamp > windowStart);
        
        // Check lockout status
        const lockoutTime = this.userLockouts.get(userId);
        const isLocked = lockoutTime && lockoutTime > currentTime;
        const remainingLockout = isLocked ? Math.ceil((lockoutTime - currentTime) / 1000) : 0;
        
        return {
            userId,
            recentAttempts: recentAttempts.length,
            isLocked,
            remainingLockoutSeconds: remainingLockout,
            lastAttempt: recentAttempts.length > 0 ? new Date(Math.max(...recentAttempts)).toISOString() : null,
            windowStart: new Date(windowStart).toISOString(),
            windowEnd: new Date(currentTime).toISOString()
        };
    }
}

// Create singleton instance
const securityMiddleware = new SecurityMiddleware();

module.exports = securityMiddleware;

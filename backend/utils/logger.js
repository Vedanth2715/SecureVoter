/**
 * Enhanced Logging and Monitoring System
 * Provides comprehensive logging, audit trails, and system monitoring
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

class Logger {
    constructor() {
        this.logsDir = path.join(__dirname, '../logs');
        this.ensureLogsDirectory();
        
        // Initialize different log files
        this.logFiles = {
            general: path.join(this.logsDir, 'application.log'),
            security: path.join(this.logsDir, 'security.log'),
            audit: path.join(this.logsDir, 'audit.log'),
            error: path.join(this.logsDir, 'error.log'),
            performance: path.join(this.logsDir, 'performance.log')
        };
        
        this.startTime = Date.now();
        this.requestCount = 0;
        this.errorCount = 0;
        this.securityEvents = 0;
    }
    
    ensureLogsDirectory() {
        if (!fs.existsSync(this.logsDir)) {
            fs.mkdirSync(this.logsDir, { recursive: true });
        }
    }
    
    formatLogEntry(level, category, message, metadata = {}) {
        const timestamp = new Date().toISOString();
        const logEntry = {
            timestamp,
            level: level.toUpperCase(),
            category,
            message,
            metadata: {
                ...metadata,
                pid: process.pid,
                memory: process.memoryUsage(),
                uptime: process.uptime()
            }
        };
        
        return JSON.stringify(logEntry) + '\n';
    }
    
    writeToFile(filePath, entry) {
        try {
            fs.appendFileSync(filePath, entry);
        } catch (error) {
            console.error('Failed to write to log file:', error);
        }
    }
    
    // General application logging
    info(message, metadata = {}) {
        const entry = this.formatLogEntry('info', 'application', message, metadata);
        this.writeToFile(this.logFiles.general, entry);
        console.log(`[INFO] ${message}`, metadata);
    }
    
    warn(message, metadata = {}) {
        const entry = this.formatLogEntry('warn', 'application', message, metadata);
        this.writeToFile(this.logFiles.general, entry);
        console.warn(`[WARN] ${message}`, metadata);
    }
    
    error(message, error = null, metadata = {}) {
        this.errorCount++;
        const errorInfo = error ? {
            name: error.name,
            message: error.message,
            stack: error.stack
        } : {};
        
        const entry = this.formatLogEntry('error', 'application', message, {
            ...metadata,
            error: errorInfo
        });
        
        this.writeToFile(this.logFiles.error, entry);
        this.writeToFile(this.logFiles.general, entry);
        console.error(`[ERROR] ${message}`, error);
    }
    
    // Security event logging
    security(event, details, userId = null, ipAddress = null) {
        this.securityEvents++;
        const entry = this.formatLogEntry('security', 'security', event, {
            details,
            userId,
            ipAddress,
            userAgent: details.userAgent || 'unknown',
            timestamp: new Date().toISOString()
        });
        
        this.writeToFile(this.logFiles.security, entry);
        console.warn(`[SECURITY] ${event}`, details);
    }
    
    // Audit trail logging
    audit(action, userId, resourceType, resourceId, details = {}) {
        const entry = this.formatLogEntry('audit', 'audit', action, {
            userId,
            resourceType,
            resourceId,
            details,
            timestamp: new Date().toISOString()
        });
        
        this.writeToFile(this.logFiles.audit, entry);
        this.info(`Audit: ${action}`, { userId, resourceType, resourceId });
    }
    
    // Performance logging
    performance(operation, duration, metadata = {}) {
        const entry = this.formatLogEntry('performance', 'performance', operation, {
            duration,
            ...metadata
        });
        
        this.writeToFile(this.logFiles.performance, entry);
        
        // Log slow operations
        if (duration > 1000) {
            this.warn(`Slow operation detected: ${operation} took ${duration}ms`, metadata);
        }
    }
    
    // Request logging middleware
    requestLogger() {
        return (req, res, next) => {
            const startTime = Date.now();
            this.requestCount++;
            
            // Log incoming request
            this.info(`Incoming ${req.method} ${req.path}`, {
                method: req.method,
                path: req.path,
                ip: req.ip,
                userAgent: req.get('User-Agent'),
                requestId: this.requestCount
            });
            
            // Override res.end to log response
            const originalEnd = res.end;
            res.end = function(...args) {
                const duration = Date.now() - startTime;
                
                // Skip logging response to avoid circular dependency issues
                // TODO: Fix logger circular dependency
                console.log(`Response ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
                
                originalEnd.apply(res, args);
            };
            
            next();
        };
    }
    
    // System monitoring
    getSystemStats() {
        const now = Date.now();
        const uptime = now - this.startTime;
        
        return {
            application: {
                uptime: uptime,
                uptimeFormatted: this.formatDuration(uptime),
                totalRequests: this.requestCount,
                totalErrors: this.errorCount,
                securityEvents: this.securityEvents,
                requestsPerMinute: uptime > 0 ? Math.round((this.requestCount / uptime) * 60000) : 0
            },
            system: {
                nodeVersion: process.version,
                platform: os.platform(),
                arch: os.arch(),
                hostname: os.hostname(),
                cpuCount: os.cpus().length,
                totalMemory: os.totalmem(),
                freeMemory: os.freemem(),
                loadAverage: os.loadavg()
            },
            process: {
                pid: process.pid,
                uptime: process.uptime(),
                memory: process.memoryUsage(),
                cpuUsage: process.cpuUsage()
            }
        };
    }
    
    formatDuration(ms) {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);
        
        if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
        if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
        if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
        return `${seconds}s`;
    }
    
    // Log rotation (simple implementation)
    rotateLogs() {
        const maxLogSize = 10 * 1024 * 1024; // 10MB
        
        Object.entries(this.logFiles).forEach(([type, filePath]) => {
            try {
                const stats = fs.statSync(filePath);
                if (stats.size > maxLogSize) {
                    const rotatedPath = `${filePath}.${Date.now()}.old`;
                    fs.renameSync(filePath, rotatedPath);
                    this.info(`Log rotated: ${type} -> ${rotatedPath}`);
                }
            } catch (error) {
                // File doesn't exist yet, that's okay
            }
        });
    }
    
    // Health check
    healthCheck() {
        const stats = this.getSystemStats();
        const memoryUsage = (1 - (stats.system.freeMemory / stats.system.totalMemory)) * 100;
        
        return {
            status: 'healthy',
            checks: {
                memory: {
                    status: memoryUsage < 90 ? 'healthy' : 'warning',
                    usage: `${memoryUsage.toFixed(1)}%`
                },
                errors: {
                    status: this.errorCount < 100 ? 'healthy' : 'warning',
                    count: this.errorCount
                },
                uptime: {
                    status: 'healthy',
                    duration: this.formatDuration(stats.application.uptime)
                }
            },
            timestamp: new Date().toISOString()
        };
    }
}

// Create singleton logger instance
const logger = new Logger();

// Schedule log rotation every hour
setInterval(() => {
    logger.rotateLogs();
}, 60 * 60 * 1000);

module.exports = logger;

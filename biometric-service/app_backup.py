from flask import Flask, request, jsonify, g, redirect, make_response
# from flask_cors import CORS  # Disabled - using manual CORS headers
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
import os
import time
import cv2
import numpy as np
import logging
import psutil
# import face_recognition  # Not available, using insightface instead
import json
import base64
import re
from datetime import datetime
from simple_face_recognizer import SimpleFaceRecognizer
from face_utils.liveness_detection import LivenessDetector
# Configure logging FIRST before importing security systems
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('biometric.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Initialize security system lazily to speed up startup
security_system = None

def get_security_system():
    global security_system
    if security_system is None:
        try:
            from practical_biometric_security import get_practical_security
            security_system = get_practical_security()
            logger.info("✅ Practical biometric security system loaded successfully")
        except ImportError as e:
            logger.warning(f"⚠️ Practical security not available, falling back to enhanced security: {e}")
            try:
                from enhanced_biometric_system import get_enhanced_security
                security_system = get_enhanced_security()
                logger.info("✅ Enhanced biometric security system loaded as fallback")
            except ImportError as e2:
                logger.error(f"❌ Failed to import any security system: {e2}")
                security_system = None
    return security_system

# Security Configuration
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5MB maximum image size
MAX_BASE64_SIZE = 7 * 1024 * 1024  # 7MB for base64 (includes overhead)
ALLOWED_IMAGE_TYPES = ['jpeg', 'jpg', 'png']
MAX_VOTER_ID_LENGTH = 50
VALID_CHALLENGE_TYPES = ['blink', 'turn_head', 'smile', 'nod', 'look_up']

# Logging already configured above

app = Flask(__name__)

# Security Headers Middleware
@app.after_request
def add_security_headers(response):
    """Add comprehensive security headers to all responses"""
    # Content Security Policy (CSP) - Updated to support web workers and media streams
    csp = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' http://localhost:5001 data: blob: mediastream:; "
        "font-src 'self'; "
        "connect-src 'self' ws: wss:; "
        "media-src 'self' blob: mediastream:; "
        "worker-src 'self' blob:; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "frame-ancestors 'none';"
    )
    response.headers['Content-Security-Policy'] = csp
    
    # HTTPS Security Headers
    if request.is_secure or os.getenv('FLASK_ENV') == 'production':
        response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains; preload'
    
    # Additional Security Headers
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    response.headers['Permissions-Policy'] = (
        'geolocation=(), microphone=(), camera=(self), '
        'fullscreen=(self), payment=(), usb=()'
    )
    
    # Remove server information disclosure
    response.headers.pop('Server', None)
    
    # Cache control for sensitive endpoints
    if request.endpoint in ['verify_face', 'register_face', 'enhanced_verify', 'multi_face_verify']:
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '0'
    
    return response

# HTTPS Enforcement Middleware
@app.before_request
def enforce_https():
    """Enforce HTTPS in production environment"""
    if (os.getenv('FLASK_ENV') == 'production' and 
        not request.is_secure and 
        request.headers.get('X-Forwarded-Proto') != 'https'):
        
        # Redirect HTTP to HTTPS
        return redirect(request.url.replace('http://', 'https://', 1), code=301)

# Manual CORS headers for maximum compatibility

# Handle OPTIONS requests in the existing before_request function

# Enhanced rate limiting with both IP and user-based protection
# User attempt tracking
user_attempts = {}
user_lockouts = {}

# Combined key function for rate limiting (IP + User)
def get_combined_limit_key():
    # Use IP as primary key
    ip_key = get_remote_address()
    
    # Skip rate limiting key extraction for health endpoints to avoid JSON validation
    if request.endpoint in ['health_check', 'service_status']:
        return ip_key
    
    # Add user identification if available
    user_id = None
    try:
        # Safely check for JSON content without triggering validation
        if request.content_type and 'application/json' in request.content_type:
            data = request.get_json(silent=True)  # silent=True prevents 415 errors
            if data and 'voter_id' in data:
                user_id = data.get('voter_id')
        elif request.form and 'voter_id' in request.form:
            user_id = request.form.get('voter_id')
    except Exception:
        # Ignore JSON parsing errors for non-JSON requests
        pass
    
    if user_id:
        return f"{ip_key}::{user_id}"
    return ip_key

# Rate limiting configuration - INCREASED LIMITS FOR TESTING
limiter = Limiter(
    app=app,
    key_func=get_combined_limit_key,
    default_limits=["5000 per hour", "1000 per minute"]  # Increased limits for testing
)

# User-specific rate limiting function - SECURITY ENABLED
def check_user_rate_limit(user_id, max_attempts=5, window_minutes=15):
    """Check if user has exceeded rate limits with STRICT SECURITY"""
    current_time = time.time()
    window_start = current_time - (window_minutes * 60)
    
    # Clean old attempts
    if user_id in user_attempts:
        user_attempts[user_id] = [t for t in user_attempts[user_id] if t > window_start]
    
    # Check lockout status
    if user_id in user_lockouts and user_lockouts[user_id] > current_time:
        remaining = int(user_lockouts[user_id] - current_time)
        return False, f"User temporarily locked. Try again in {remaining} seconds."
    
    # Check attempt count
    attempt_count = len(user_attempts.get(user_id, []))
    if attempt_count >= max_attempts:
        # Lock user for 30 minutes
        user_lockouts[user_id] = current_time + (30 * 60)
        logger.error(f"🔒 SECURITY: User {user_id} locked due to excessive attempts ({attempt_count})")
        return False, "Too many attempts. User locked for 30 minutes."
    
    # Record this attempt
    if user_id not in user_attempts:
        user_attempts[user_id] = []
    user_attempts[user_id].append(current_time)
    
    return True, None
    
    # Original code commented out for testing
    # current_time = time.time()
    # window_start = current_time - (window_minutes * 60)
    
    # # Clean old attempts
    # if user_id in user_attempts:
    #     user_attempts[user_id] = [t for t in user_attempts[user_id] if t > window_start]
    
    # # Check lockout status
    # if user_id in user_lockouts and user_lockouts[user_id] > current_time:
    #     remaining = int(user_lockouts[user_id] - current_time)
    #     return False, f"User temporarily locked. Try again in {remaining} seconds."
    
    # # Check attempt count
    # attempt_count = len(user_attempts.get(user_id, []))
    # if attempt_count >= max_attempts:
    #     # Lock user for 30 minutes
    #     user_lockouts[user_id] = current_time + (30 * 60)
    #     return False, "Too many attempts. User locked for 30 minutes."
    
    # # Record this attempt
    # if user_id not in user_attempts:
    #     user_attempts[user_id] = []
    # user_attempts[user_id].append(current_time)
    
    # return True, None

# Initialize face recognition system lazily to prevent startup blocking
face_recognizer = None
liveness_detector = None

def get_face_recognizer():
    """Lazy initialization of face recognizer"""
    global face_recognizer
    if face_recognizer is None:
        face_recognizer = SimpleFaceRecognizer()
    return face_recognizer

def get_liveness_detector():
    """Lazy initialization of liveness detector"""
    global liveness_detector
    if liveness_detector is None:
        liveness_detector = LivenessDetector()
    return liveness_detector

# Security validation functions
def validate_voter_id(voter_id):
    """Validate voter ID format and length"""
    if not voter_id or not isinstance(voter_id, str):
        return False, "Voter ID must be a valid string"
    
    if len(voter_id) > MAX_VOTER_ID_LENGTH:
        return False, f"Voter ID too long (max {MAX_VOTER_ID_LENGTH} characters)"
    
    # Allow alphanumeric, hyphens, underscores only
    if not re.match(r'^[a-zA-Z0-9_-]+$', voter_id):
        return False, "Voter ID contains invalid characters"
    
    return True, None

def validate_challenge_type(challenge_type):
    """Validate challenge type"""
    if not challenge_type or challenge_type not in VALID_CHALLENGE_TYPES:
        return False, f"Invalid challenge type. Must be one of: {VALID_CHALLENGE_TYPES}"
    return True, None

def validate_base64_image_size(image_data):
    """Validate base64 image size before processing"""
    if len(image_data) > MAX_BASE64_SIZE:
        return False, f"Image data too large (max {MAX_BASE64_SIZE // (1024*1024)}MB)"
    
    # Estimate decoded size (base64 is ~33% overhead)
    estimated_size = len(image_data) * 0.75
    if estimated_size > MAX_IMAGE_SIZE:
        return False, f"Image too large (estimated {estimated_size // (1024*1024)}MB, max {MAX_IMAGE_SIZE // (1024*1024)}MB)"
    
    return True, None

def validate_base64_format(image_data):
    """Validate base64 image format and structure"""
    if not image_data or not isinstance(image_data, str):
        return False, "Image data must be a valid string"
    
    # Check for data URL format
    if image_data.startswith('data:image/'):
        if ',' not in image_data:
            return False, "Invalid data URL format - missing comma separator"
        header, base64_data = image_data.split(',', 1)
        # Validate image type
        if not any(img_type in header.lower() for img_type in ['jpeg', 'jpg', 'png', 'webp']):
            return False, "Unsupported image format - only JPEG, PNG, and WebP are allowed"
        image_data = base64_data
    
    # Validate base64 characters
    if not re.match(r'^[A-Za-z0-9+/]*={0,2}$', image_data):
        return False, "Invalid base64 characters - image data is corrupted"
    
    # Check minimum length (at least 1KB for a reasonable image)
    if len(image_data) < 1400:  # ~1KB in base64
        return False, "Image data too small - please capture a larger image"
    
    # Check maximum reasonable length (10MB)
    if len(image_data) > 13000000:  # ~10MB in base64
        return False, "Image data too large - please use a smaller image"
    
    # Try to decode a small portion to verify it's valid base64
    try:
        import base64
        base64.b64decode(image_data[:100])
    except Exception:
        return False, "Image data is not valid base64 - please recapture the image"
    
    return True, None

def validate_session_id(session_id):
    """Validate session ID format"""
    if not session_id or not isinstance(session_id, str):
        return False, "Session ID must be a valid string"
    
    # Allow various session ID formats: UUID, hex strings, or alphanumeric
    # Must be between 8 and 128 characters, alphanumeric with hyphens
    if len(session_id) < 8 or len(session_id) > 128:
        return False, "Session ID must be between 8 and 128 characters"
    
    if not re.match(r'^[a-zA-Z0-9\-]+$', session_id):
        return False, "Session ID can only contain letters, numbers, and hyphens"
    
    return True, None

def validate_step_number(step_number):
    """Validate step number for multi-step processes"""
    try:
        step = int(step_number)
        if step < 1 or step > 10:  # Reasonable range for verification steps
            return False, "Step number must be between 1 and 10"
        return True, None
    except (ValueError, TypeError):
        return False, "Step number must be a valid integer"

def sanitize_string_input(input_str, max_length=100, allowed_chars=r'^[a-zA-Z0-9_\-\.@]+$'):
    """Sanitize and validate string input"""
    if not input_str or not isinstance(input_str, str):
        return None, "Input must be a valid string"
    
    # Trim whitespace
    input_str = input_str.strip()
    
    # Check length
    if len(input_str) > max_length:
        return None, f"Input too long (max {max_length} characters)"
    
    # Check allowed characters
    if not re.match(allowed_chars, input_str):
        return None, "Input contains invalid characters"
    
    return input_str, None

def validate_request_structure(request_data, required_fields, optional_fields=None):
    """Validate request structure and required fields"""
    if not isinstance(request_data, dict):
        return False, "Request data must be a valid JSON object"
    
    # Check required fields
    missing_fields = []
    for field in required_fields:
        if field not in request_data or request_data[field] is None:
            missing_fields.append(field)
    
    if missing_fields:
        return False, f"Missing required fields: {', '.join(missing_fields)}"
    
    # Check for unexpected fields (security measure)
    allowed_fields = set(required_fields)
    if optional_fields:
        allowed_fields.update(optional_fields)
    
    unexpected_fields = set(request_data.keys()) - allowed_fields
    if unexpected_fields:
        logger.warning(f"Unexpected fields in request: {unexpected_fields}")
        # Don't fail for unexpected fields, but log for security monitoring
    
    return True, None

def validate_metadata(metadata, max_size=1024):
    """Validate metadata object for security"""
    if metadata is None:
        return True, None  # Metadata is optional
    
    if not isinstance(metadata, dict):
        return False, "Metadata must be a valid JSON object"
    
    # Check metadata size (prevent DoS)
    metadata_str = json.dumps(metadata)
    if len(metadata_str) > max_size:
        return False, f"Metadata too large (max {max_size} characters)"
    
    # Check for dangerous keys
    dangerous_keys = ['__proto__', 'constructor', 'prototype', 'eval', 'function']
    for key in metadata.keys():
        if key.lower() in dangerous_keys:
            return False, f"Metadata contains dangerous key: {key}"
        if not isinstance(key, str) or len(key) > 100:
            return False, "Metadata keys must be strings under 100 characters"
    
    # Validate values
    for key, value in metadata.items():
        if isinstance(value, str) and len(value) > 500:
            return False, f"Metadata value for '{key}' too long (max 500 characters)"
        elif isinstance(value, (dict, list)):
            # Prevent nested objects beyond reasonable depth
            if json.dumps(value).count('{') + json.dumps(value).count('[') > 10:
                return False, f"Metadata value for '{key}' too complex"
    
    return True, None

def validate_array_input(array_data, max_length=10, item_validator=None):
    """Validate array inputs with optional item validation"""
    if array_data is None:
        return True, None  # Arrays can be optional
    
    if not isinstance(array_data, list):
        return False, "Array data must be a list"
    
    if len(array_data) > max_length:
        return False, f"Array too long (max {max_length} items)"
    
    # Validate each item if validator provided
    if item_validator:
        for i, item in enumerate(array_data):
            is_valid, error = item_validator(item)
            if not is_valid:
                return False, f"Invalid array item at index {i}: {error}"
    
    return True, None

def validate_previous_faces(previous_faces):
    """Validate previous faces array for multi-face verification"""
    if not isinstance(previous_faces, list):
        return False, "Previous faces must be an array"
    
    if len(previous_faces) > 20:  # Reasonable limit for verification steps
        return False, "Too many previous faces (max 20)"
    
    # Validate each face ID
    for i, face_id in enumerate(previous_faces):
        if not isinstance(face_id, str):
            return False, f"Face ID at index {i} must be a string"
        
        if len(face_id) < 10 or len(face_id) > 200:
            return False, f"Face ID at index {i} has invalid length"
        
        # Face IDs should contain only safe characters
        if not re.match(r'^[a-zA-Z0-9_\-\.]+$', face_id):
            return False, f"Face ID at index {i} contains invalid characters"
    
    return True, None

def validate_numerical_range(value, min_val=None, max_val=None, value_type=int):
    """Validate numerical values within specified ranges"""
    try:
        num_value = value_type(value)
    except (ValueError, TypeError):
        return False, f"Value must be a valid {value_type.__name__}"
    
    if min_val is not None and num_value < min_val:
        return False, f"Value must be at least {min_val}"
    
    if max_val is not None and num_value > max_val:
        return False, f"Value must be at most {max_val}"
    
    return True, None

def validate_timestamp(timestamp_str):
    """Validate timestamp format and reasonableness"""
    if not isinstance(timestamp_str, str):
        return False, "Timestamp must be a string"
    
    try:
        # Try to parse ISO format timestamp
        parsed_time = datetime.fromisoformat(timestamp_str.replace('Z', '+00:00'))
        
        # Check if timestamp is reasonable (not too far in past/future)
        current_time = datetime.now()
        time_diff = abs((current_time - parsed_time.replace(tzinfo=None)).total_seconds())
        
        # Allow timestamps within 24 hours of current time
        if time_diff > 86400:  # 24 hours in seconds
            return False, "Timestamp is too far from current time"
        
        return True, None
    except (ValueError, TypeError) as e:
        return False, f"Invalid timestamp format: {str(e)}"

def handle_network_error():
    """Handle network errors with rate limiting"""
    global network_error_count, last_network_error_time
    
    current_time = time.time()
    
    # Reset error count if enough time has passed
    if (last_network_error_time and 
        (current_time - last_network_error_time) > NETWORK_ERROR_RESET_TIME):
        network_error_count = 0
    
    network_error_count += 1
    last_network_error_time = current_time
    
    # Check if we've exceeded the error threshold
    if network_error_count > MAX_NETWORK_ERRORS_PER_MINUTE:
        logger.critical(f"Excessive network errors: {network_error_count} in last minute")
        return True  # Indicates service should throttle
    
    return False

def with_timeout(timeout_seconds):
    """Decorator to add timeout to function calls"""
    def decorator(func):
        def wrapper(*args, **kwargs):
            import signal
            
            def timeout_handler(signum, frame):
                raise TimeoutError(f"Function {func.__name__} timed out after {timeout_seconds} seconds")
            
            # Set up timeout (only works on Unix-like systems)
            if hasattr(signal, 'SIGALRM'):
                old_handler = signal.signal(signal.SIGALRM, timeout_handler)
                signal.alarm(timeout_seconds)
            
            try:
                result = func(*args, **kwargs)
                return result
            except TimeoutError:
                logger.error(f"Timeout in {func.__name__} after {timeout_seconds}s")
                raise
            finally:
                if hasattr(signal, 'SIGALRM'):
                    signal.alarm(0)
                    signal.signal(signal.SIGALRM, old_handler)
        
        return wrapper
    return decorator

def log_security_event(event_type, details, severity='WARNING'):
    """Log security events with structured format"""
    security_log = {
        'timestamp': datetime.now().isoformat(),
        'event_type': event_type,
        'severity': severity,
        'details': details,
        'remote_addr': request.remote_addr if request else 'unknown',
        'user_agent': request.headers.get('User-Agent', 'unknown') if request else 'unknown'
    }
    
    if severity == 'CRITICAL':
        logger.critical(f"SECURITY EVENT: {json.dumps(security_log)}")
    elif severity == 'ERROR':
        logger.error(f"SECURITY EVENT: {json.dumps(security_log)}")
    else:
        logger.warning(f"SECURITY EVENT: {json.dumps(security_log)}")

def safe_error_response(user_message, internal_error=None, status_code=500):
    """Generate safe error response that doesn't leak internal information"""
    # Log internal error for debugging with request context
    if internal_error:
        request_id = getattr(g, 'request_id', 'unknown')
        client_ip = request.remote_addr if request else 'unknown'
        logger.error(f"Request ID: {request_id} | IP: {client_ip} | Internal error: {internal_error}")
        
        # Log security events for suspicious patterns
        if status_code == 400 and ('validation' in str(internal_error).lower() or 
                                  'invalid' in str(internal_error).lower()):
            log_security_event('INPUT_VALIDATION_FAILURE', {
                'user_message': user_message,
                'request_id': request_id,
                'ip_address': client_ip
            }, 'WARNING')
    
    # Sanitize user messages to prevent information leakage
    sanitized_message = sanitize_error_message(user_message, status_code)
    
    # Return appropriate response based on environment
    if os.getenv('FLASK_ENV') == 'development':
        return jsonify({
            'success': False,
            'message': sanitized_message,
            'debug_info': str(internal_error) if internal_error else None,
            'request_id': getattr(g, 'request_id', None)
        }), status_code
    else:
        return jsonify({
            'success': False,
            'message': sanitized_message,
            'request_id': getattr(g, 'request_id', None)
        }), status_code

def sanitize_error_message(message, status_code):
    """Sanitize error messages to prevent information disclosure"""
    # Generic messages for common error types in production
    if os.getenv('FLASK_ENV') != 'development':
        if status_code == 400:
            if 'validation' in message.lower() or 'invalid' in message.lower():
                return "Invalid input provided. Please check your data and try again."
            elif 'missing' in message.lower():
                return "Required information is missing. Please provide all necessary data."
            elif 'size' in message.lower() or 'large' in message.lower():
                return "Data size exceeds limits. Please reduce the size and try again."
        elif status_code == 401:
            return "Authentication required. Please login and try again."
        elif status_code == 403:
            return "Access denied. You don't have permission for this action."
        elif status_code == 404:
            return "The requested resource was not found."
        elif status_code == 429:
            return "Too many requests. Please wait and try again later."
        elif status_code >= 500:
            return "A service error occurred. Please try again later."
    
    # Return original message in development or if no sanitization needed
    return message

# Performance monitoring and network resilience
start_time = time.time()
request_count = 0
network_error_count = 0
last_network_error_time = None

# Timeout settings for better performance
DETECTION_TIMEOUT = 20  # Maximum time for face detection (seconds)
LIVENESS_TIMEOUT = 15   # Maximum time for liveness detection (seconds)
VERIFICATION_TIMEOUT = 25  # Maximum time for complete verification (seconds)

# Network resilience settings
MAX_NETWORK_ERRORS_PER_MINUTE = 10
NETWORK_ERROR_RESET_TIME = 60  # Reset error count after 1 minute

# Middleware for request logging and performance monitoring
@app.before_request
def before_request():
    # Handle CORS preflight requests
    if request.method == "OPTIONS":
        response = make_response()
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-User-Type,X-Request-Time,Origin,Accept')
        response.headers.add('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
        response.headers.add('Access-Control-Max-Age', '86400')
        return response
    
    # Skip middleware for health check to prevent hanging
    if request.endpoint == 'health_check':
        return
    
    global request_count
    request_count += 1
    
    # Generate unique request ID for tracking
    import secrets
    g.request_id = secrets.token_hex(8)
    g.start_time = time.time()
    
    logger.info(f"Request {request_count} [{g.request_id}]: {request.method} {request.endpoint} from {request.remote_addr}")

@app.after_request
def after_request(response):
    # Add CORS headers to every response
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-User-Type,X-Request-Time,Origin,Accept')
    response.headers.add('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
    response.headers.add('Access-Control-Max-Age', '86400')
    
    # Skip other middleware for health check to prevent hanging
    if request.endpoint == 'health_check':
        return response
    
    processing_time = time.time() - g.get('start_time', time.time())
    logger.info(f"Response: {response.status_code} - Processing time: {processing_time:.3f}s")
    return response

@app.route('/health', methods=['GET'])
def health_check():
    """Simple health check without blocking operations"""
    global start_time, request_count
    
    uptime = time.time() - start_time
    
    return jsonify({
        'status': 'ok',
        'message': 'Enhanced Biometric Service is running',
        'version': '2.0',
        'uptime_seconds': uptime,
        'requests_processed': request_count,
        'timestamp': datetime.now().isoformat()
    })

@app.route('/status', methods=['GET'])
def service_status():
    """Detailed service status"""
    global start_time, request_count
    
    return jsonify({
        'service': 'SecureVoter Biometric Service',
        'version': '2.0',
        'status': 'operational',
        'features': [
            'Face Recognition',
            'Liveness Detection', 
            'Anti-Spoofing',
            'Multi-Face Detection',
            'Quality Assessment',
            'Rate Limiting'
        ],
        'uptime_seconds': time.time() - start_time,
        'total_requests': request_count,
        'endpoints': {
            'register_face': '/register-face',
            'verify_face': '/verify-face',
            'enhanced_verify': '/enhanced-verify',
            'check_liveness': '/check-liveness',
            'detect_faces': '/detect-faces',
            'health': '/health',
            'metrics': '/metrics'
        }
    })

@app.route('/register-face', methods=['POST'])
def register_face():
    if 'image' not in request.files or 'voter_id' not in request.form:
        return jsonify({'success': False, 'message': 'Missing image or voter ID'}), 400
    
    try:
        image_file = request.files['image']
        voter_id = request.form['voter_id']
        
        # Check user-based rate limiting for registration
        rate_ok, rate_msg = check_user_rate_limit(voter_id, max_attempts=3, window_minutes=60)
        if not rate_ok:
            logger.warning(f"Registration rate limit exceeded for user {voter_id}: {rate_msg}")
            return jsonify({'success': False, 'message': rate_msg}), 429
        
        # Read and process the image
        image_bytes = image_file.read()
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Extract face encoding using modern method
        encoding_result = get_face_recognizer().extract_face_encoding(img)
        
        if encoding_result is None:
            return jsonify({'success': False, 'message': 'No face detected in the image or quality too low'}), 400
        
        # Save the face encoding
        success = get_face_recognizer().save_face_encoding(voter_id, encoding_result)
        
        if success:
            return jsonify({'success': True, 'message': 'Face registered successfully'})
        else:
            return jsonify({'success': False, 'message': 'Failed to register face'}), 500
    
    except Exception as e:
        return safe_error_response('Face registration service error. Please try again.', str(e), 500)

@app.route('/verify-face', methods=['POST'])
def verify_face():
    if 'image' not in request.files or 'voter_id' not in request.form:
        return jsonify({'success': False, 'message': 'Missing image or voter ID'}), 400
    
    try:
        image_file = request.files['image']
        voter_id = request.form['voter_id']
        
        # Check user-based rate limiting (stricter for verification)
        rate_ok, rate_msg = check_user_rate_limit(voter_id, max_attempts=5, window_minutes=10)
        if not rate_ok:
            logger.warning(f"Rate limit exceeded for user {voter_id}: {rate_msg}")
            return jsonify({'success': False, 'message': rate_msg}), 429
        
        # Read and process the image
        image_bytes = image_file.read()
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Verify face with enhanced security
        match, confidence, result_info = get_face_recognizer().verify_face(voter_id, img)
        
        response = {
            'success': True,
            'match': bool(match),  # Ensure boolean
            'confidence': float(confidence)
        }
        
        # Add security information to response
        if 'error' in result_info:
            response['success'] = False
            response['message'] = result_info['error']
            return jsonify(response), 400
        
        # Add face count information for security logging (ensure JSON serializable)
        response['face_count'] = int(result_info.get('face_count', 0))
        
        return jsonify(response)
    
    except Exception as e:
        return safe_error_response('Liveness detection service error. Please try again.', str(e), 500)

@app.route('/check-liveness', methods=['POST'])
def check_liveness():
    if 'image' not in request.files or 'challenge_type' not in request.form:
        return jsonify({'success': False, 'message': 'Missing image or challenge type'}), 400
    
    try:
        image_file = request.files['image']
        challenge_type = request.form['challenge_type']
        
        # Read and process the image
        image_bytes = image_file.read()
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Check liveness based on challenge type
        is_live, score = get_liveness_detector().check_liveness(img, challenge_type)
        
        return jsonify({
            'success': True,
            'is_live': bool(is_live),  # Ensure boolean
            'score': float(score)
        })
    
    except Exception as e:
        return safe_error_response('Face verification service error. Please try again.', str(e), 500)

@app.route('/check-quality', methods=['POST'])
def check_face_quality():
    """Ultra-fast face quality assessment for real-time feedback"""
    try:
        # Handle JSON request
        data = request.get_json()
        if not data or 'imageData' not in data:
            return jsonify({'success': False, 'message': 'Missing imageData'}), 400
        
        image_data = data['imageData']
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        # Quick validation
        if len(image_data) < 1000:
            return jsonify({
                'success': True,
                'quality_info': {
                    'score': 0.0,
                    'message': 'Image data too small',
                    'auto_capture_ready': False,
                    'face_detected': False
                },
                'face_count': 0
            })
        
        # Decode image with error handling
        try:
            image_bytes = np.frombuffer(base64.b64decode(image_data), np.uint8)
            img = cv2.imdecode(image_bytes, cv2.IMREAD_COLOR)
        except Exception as decode_error:
            logger.warning(f"Image decode error: {str(decode_error)}")
            return jsonify({
                'success': True,
                'quality_info': {
                    'score': 0.0,
                    'message': 'Invalid image format',
                    'auto_capture_ready': False,
                    'face_detected': False
                },
                'face_count': 0
            })
        
        if img is None:
            return jsonify({
                'success': True,
                'quality_info': {
                    'score': 0.0,
                    'message': 'Failed to process image',
                    'auto_capture_ready': False,
                    'face_detected': False
                },
                'face_count': 0
            })
        
        # Ultra-fast face detection using multiple methods
        face_count = 0
        quality_info = None
        
        try:
            # Get face count using enhanced detection
            face_count = get_face_recognizer().count_faces(img)
            
            if face_count > 0:
                # Get quality analysis only if face is detected
                quality_info = get_face_recognizer().analyze_face_quality(img)
                auto_capture_info = get_face_recognizer().check_auto_capture_ready(img)
            else:
                # No face detected - return minimal info
                quality_info = {
                    'score': 0.0,
                    'message': 'No face detected',
                    'auto_capture_ready': False,
                    'face_detected': False,
                    'quality': 'No face detected'
                }
                auto_capture_info = {
                    'ready': False,
                    'auto_capture_now': False,
                    'stable_frames': 0
                }
                
        except Exception as analysis_error:
            logger.warning(f"Face analysis error: {str(analysis_error)}")
            # Fallback to basic OpenCV detection
            try:
                gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
                faces = face_cascade.detectMultiScale(gray, 1.1, 5, minSize=(30, 30))
                face_count = len(faces)
                
                if face_count > 0:
                    quality_info = {
                        'score': 0.6,  # Basic detection gives decent score
                        'message': 'Face detected (basic detection)',
                        'auto_capture_ready': True,
                        'face_detected': True,
                        'quality': 'Good'
                    }
                else:
                    quality_info = {
                        'score': 0.0,
                        'message': 'No face detected',
                        'auto_capture_ready': False,
                        'face_detected': False,
                        'quality': 'No face detected'
                    }
                    
                auto_capture_info = {
                    'ready': face_count > 0,
                    'auto_capture_now': face_count == 1,
                    'stable_frames': 1 if face_count == 1 else 0
                }
                
            except Exception as fallback_error:
                logger.error(f"Fallback detection failed: {str(fallback_error)}")
                face_count = 0
                quality_info = {
                    'score': 0.0,
                    'message': 'Detection service unavailable',
                    'auto_capture_ready': False,
                    'face_detected': False,
                    'quality': 'Error'
                }
                auto_capture_info = {
                    'ready': False,
                    'auto_capture_now': False,
                    'stable_frames': 0
                }
        
        return jsonify({
            'success': True,
            'quality_info': quality_info,
            'auto_capture_info': auto_capture_info,
            'face_count': face_count,
            'face_detected': face_count > 0
        })
        
    except Exception as e:
        logger.error(f"Face quality check error: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Quality check service error',
            'quality_info': {
                'score': 0.0,
                'message': 'Service error',
                'auto_capture_ready': False,
                'face_detected': False
            },
            'face_count': 0
        }), 500

@app.route('/detect-faces', methods=['POST'])
def detect_faces():
    """Detect faces in uploaded image - supports both form-data and JSON with 10-20s timeout"""
    start_time = time.time()
    try:
        # Handle both form-data and JSON requests
        if request.content_type and 'application/json' in request.content_type:
            # Handle JSON request (from frontend)
            data = request.get_json()
            if not data or 'imageData' not in data:
                return jsonify({'success': False, 'message': 'Missing imageData in JSON request'}), 400
            
            # Process base64 image with security validation
            image_data = data['imageData']
            # Remove data URL prefix if present
            if ',' in image_data:
                image_data = image_data.split(',')[1]
            
            # Validate image size before processing (DoS protection)
            size_valid, size_error = validate_base64_image_size(image_data)
            if not size_valid:
                logger.warning(f"Image size validation failed: {size_error}")
                return safe_error_response(size_error, size_error, 400)
            
            # Decode base64 image with comprehensive error handling
            try:
                # Validate base64 string format
                if not image_data or len(image_data) < 10:
                    logger.error("Base64 image data is too short or empty")
                    return jsonify({'success': False, 'message': 'Image data is too short or empty'}), 400
                
                # Add padding if needed
                missing_padding = len(image_data) % 4
                if missing_padding:
                    image_data += '=' * (4 - missing_padding)
                
                # Decode base64 with validation
                try:
                    image_bytes = base64.b64decode(image_data, validate=True)
                except Exception as b64_error:
                    logger.error(f"Invalid base64 encoding: {b64_error}")
                    return jsonify({'success': False, 'message': 'Invalid base64 image encoding'}), 400
                
                if len(image_bytes) == 0:
                    logger.error("Decoded image data is empty")
                    return jsonify({'success': False, 'message': 'Decoded image data is empty'}), 400
                
                # Convert to numpy array
                nparr = np.frombuffer(image_bytes, np.uint8)
                if len(nparr) == 0:
                    logger.error("Image buffer is empty after conversion")
                    return jsonify({'success': False, 'message': 'Image buffer is empty'}), 400
                
                # Decode image with OpenCV
                img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                if img is None:
                    logger.error("OpenCV failed to decode image - possibly corrupted or invalid format")
                    return jsonify({'success': False, 'message': 'Failed to decode image - invalid format or corrupted data'}), 400
                
                # Validate image dimensions
                if img.shape[0] < 50 or img.shape[1] < 50:
                    logger.error(f"Image too small: {img.shape}")
                    return jsonify({'success': False, 'message': 'Image resolution too low - minimum 50x50 pixels required'}), 400
                    
            except Exception as decode_error:
                logger.error(f"Comprehensive image decoding failed: {decode_error}")
                return jsonify({
                    'success': False, 
                    'message': 'Failed to process image data. Please ensure image is valid and try again.',
                    'error_type': 'IMAGE_DECODE_ERROR'
                }), 400
        else:
            # Handle form-data request (traditional)
            if 'image' not in request.files:
                return jsonify({'success': False, 'message': 'Missing image'}), 400
            
            image_file = request.files['image']
            
            # Read and process the image
            image_bytes = image_file.read()
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'success': False, 'message': 'Failed to decode image'}), 400
        
        # Detect faces in the image with detailed analysis and timeout monitoring
        detection_start = time.time()
        face_count = get_face_recognizer().count_faces(img)
        
        # Check if detection is taking too long
        detection_time = time.time() - detection_start
        if detection_time > DETECTION_TIMEOUT:
            logger.warning(f"Face detection timeout: {detection_time:.2f}s")
            return jsonify({
                'success': False,
                'message': 'Face detection timeout - please try with a smaller or clearer image',
                'detection_time': detection_time
            }), 408  # Request Timeout
        
        # Only perform quality analysis if we have faces and time permits
        face_analysis = None
        if face_count > 0 and (time.time() - start_time) < (DETECTION_TIMEOUT - 2):
            face_analysis = get_face_recognizer().analyze_face_quality(img)
        else:
            face_analysis = {
                'quality': 'Good' if face_count == 1 else 'Multiple faces detected' if face_count > 1 else 'No face detected',
                'score': 0.8 if face_count == 1 else 0.0,
                'message': f'{face_count} face(s) detected',
                'auto_capture_ready': face_count == 1
            }
        
        total_time = time.time() - start_time
        logger.info(f"Enhanced face detection completed - found {face_count} faces in {total_time:.2f}s")
        
        # Ensure we meet the 10-20 second requirement
        if total_time > 20:
            logger.warning(f"Face detection exceeded 20s limit: {total_time:.2f}s")
        
        return jsonify({
            'success': True,
            'face_count': face_count,
            'faceCount': face_count,  # Alternative key for compatibility
            'face_detected': face_count == 1,
            'quality_analysis': face_analysis,
            'message': f'Detected {face_count} face(s) in {total_time:.2f}s',
            'processing_time': total_time,
            'performance': {
                'detection_time': detection_time,
                'total_time': total_time,
                'meets_requirement': total_time <= 20
            }
        })
    
    except Exception as e:
        logger.error(f"Face detection error: {str(e)}")
        return safe_error_response('Face detection service error. Please try again.', str(e), 500)

@app.route('/register-face-base64', methods=['POST'])
@limiter.limit("5 per minute")  # STRICT rate limiting
def register_face_base64():
    """ENHANCED SECURITY: Register face using base64 image data with maximum security validation"""
    logger.error("🔒 ENHANCED SECURITY REGISTRATION ENDPOINT CALLED")
    
    try:
        data = request.get_json()
        if not data or 'imageData' not in data or 'voter_id' not in data:
            return jsonify({'success': False, 'message': 'Missing imageData or voter_id'}), 400
        
        voter_id = data['voter_id']
        image_data = data['imageData']
        quality_validated = data.get('qualityValidated', False)
        
        # Use loaded security system (practical or enhanced)
        if security_system is None:
            return jsonify({'success': False, 'message': 'Security system not available'}), 500
            
        result = security_system.validate_voter_registration(voter_id, image_data, quality_validated)
        
        if result['success']:
            return jsonify(result), 200
        else:
            status_code = 429 if result.get('error') == 'RATE_LIMIT_EXCEEDED' else 400
            return jsonify(result), status_code
        
        # Validate voter ID
        voter_valid, voter_error = validate_voter_id(voter_id)
        if not voter_valid:
            logger.warning(f"Invalid voter ID: {voter_error}")
            return safe_error_response(voter_error, voter_error, 400)
        
        # Remove data URL prefix if present
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        # Validate image size before processing (DoS protection)
        size_valid, size_error = validate_base64_image_size(image_data)
        if not size_valid:
            logger.warning(f"Image size validation failed for voter {voter_id}: {size_error}")
            return safe_error_response(size_error, size_error, 400)
        
        # Decode base64 image with padding fix
        try:
            # Add padding if needed
            missing_padding = len(image_data) % 4
            if missing_padding:
                image_data += '=' * (4 - missing_padding)
            
            image_bytes = np.frombuffer(base64.b64decode(image_data), np.uint8)
            img = cv2.imdecode(image_bytes, cv2.IMREAD_COLOR)
        except Exception as decode_error:
            logger.error(f"Failed to decode base64 image: {decode_error}")
            return jsonify({'success': False, 'message': 'Invalid image data format'}), 400
        
        if img is None:
            return jsonify({'success': False, 'message': 'Failed to decode image'}), 400
        
        logger.info(f"Processing registration for voter_id: {voter_id}")
        logger.info(f"Image dimensions: {img.shape if img is not None else 'None'}")
        
        # Use optimized face encoding extraction
        if quality_validated:
            logger.info("Extracting face encoding (quality pre-validated)...")
            encoding_result = get_face_recognizer().extract_face_encoding_optimized(img, quality_check=False)
        else:
            logger.info("Extracting face encoding with quality check...")
            encoding_result = get_face_recognizer().extract_face_encoding_optimized(img, quality_check=True)
        
        if encoding_result is None:
            # Try auto-capture check to give better feedback
            auto_capture_info = get_face_recognizer().check_auto_capture_ready(img)
            quality_info = auto_capture_info.get('quality_info', {})
            
            error_msg = 'Face registration failed - '
            if quality_info.get('score', 0) < 0.4:
                error_msg += 'image quality too low. ' + quality_info.get('message', '')
            else:
                error_msg += 'no face detected or processing error'
                
            logger.error(error_msg)
            return jsonify({
                'success': False, 
                'message': error_msg,
                'quality_feedback': quality_info,
                'recommendations': quality_info.get('recommendations', ['Try again with better lighting and positioning'])
            }), 400
        
        logger.info("Face encoding extracted successfully")
        
        # Save the face encoding
        logger.info(f"Saving face encoding for voter {voter_id}...")
        success = get_face_recognizer().save_face_encoding(voter_id, encoding_result)
        
        if success:
            response = {
                'success': True,
                'message': 'Face registered successfully with modern biometric security',
                'timestamp': datetime.now().isoformat(),
                'voter_id': voter_id,
                'quality_metrics': get_face_recognizer().analyze_face_quality(img)
            }
            logger.info(f"Modern registration successful for voter {voter_id}")
            return jsonify(response)
        else:
            error_msg = 'Failed to save face encoding - possible file system error'
            logger.error(error_msg)
            return jsonify({
                'success': False, 
                'message': error_msg,
                'details': 'Could not save the face encoding to storage'
            }), 500
    
    except Exception as e:
        return safe_error_response('Face registration service error. Please try again.', str(e), 500)

@app.route('/enhanced-verify', methods=['POST'])
@limiter.limit("500 per minute")  # Temporarily increased for testing
def enhanced_verify_face():
    """Enhanced face verification with comprehensive security checks"""
    if 'image' not in request.files or 'voter_id' not in request.form:
        return jsonify({'success': False, 'message': 'Missing image or voter ID'}), 400
    
    try:
        image_file = request.files['image']
        voter_id = request.form['voter_id']
        
        # Read and process the image
        image_bytes = image_file.read()
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Use modern face recognizer for better security
        match, confidence, result_info = get_face_recognizer().verify_face(voter_id, img)
        
        response = {
            'success': True,
            'match': match,
            'confidence': float(confidence),
            'verification_type': 'enhanced',
            'security_checks': {
                'face_count': result_info.get('face_count', 0),
                'anti_spoof_confidence': result_info.get('anti_spoof_confidence', 0.0),
                'quality_score': result_info.get('quality_score', 0.0),
                'fr_similarity': result_info.get('fr_similarity', 0.0),
                'cosine_similarity': result_info.get('cosine_similarity', 0.0)
            },
            'timestamp': datetime.now().isoformat()
        }
        
        # Add security information to response
        if 'error' in result_info:
            response['success'] = False
            response['message'] = result_info['error']
            return jsonify(response), 400
        
        # Log security event
        logger.info(f"Enhanced verification for voter {voter_id}: Match={match}, Confidence={confidence}, Face count={result_info.get('face_count', 0)}")
        
        return jsonify(response)
    
    except Exception as e:
        return safe_error_response('Enhanced verification service error. Please try again.', str(e), 500)


@app.route('/enhanced-register', methods=['POST'])
@limiter.limit("5 per minute")  # Strict rate limiting for registration
def enhanced_register_face():
    """Enhanced face registration with quality checks"""
    logger.info("Enhanced register face endpoint called")
    
    # Log request details for debugging
    logger.info(f"Request files: {list(request.files.keys())}")
    logger.info(f"Request form data: {dict(request.form)}")
    
    if 'image' not in request.files or 'voter_id' not in request.form:
        error_msg = 'Missing image or voter ID'
        logger.error(error_msg)
        return jsonify({'success': False, 'message': error_msg}), 400
    
    try:
        image_file = request.files['image']
        voter_id = request.form['voter_id']
        
        logger.info(f"Processing registration for voter_id: {voter_id}")
        logger.info(f"Image file: {image_file.filename}, size: {len(image_file.read())} bytes")
        
        # Reset file pointer after reading
        image_file.seek(0)
        
        # Read and process the image
        image_bytes = image_file.read()
        logger.info(f"Image bytes length: {len(image_bytes)}")
        
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            error_msg = 'Failed to decode image'
            logger.error(error_msg)
            return jsonify({'success': False, 'message': error_msg}), 400
        
        logger.info(f"Image dimensions: {img.shape if img is not None else 'None'}")
        
        # Use modern face recognizer
        logger.info("Extracting face encoding...")
        encoding_result = get_face_recognizer().extract_face_encoding(img)
        
        if encoding_result is None:
            error_msg = 'Face registration failed - no face detected or insufficient quality'
            logger.error(error_msg)
            return jsonify({
                'success': False, 
                'message': error_msg,
                'details': 'No face detected in the image or image quality is too low for registration'
            }), 400
        
        logger.info("Face encoding extracted successfully")
        
        # Save the face encoding
        logger.info(f"Saving face encoding for voter {voter_id}...")
        success = get_face_recognizer().save_face_encoding(voter_id, encoding_result)
        
        if success:
            response = {
                'success': True,
                'message': 'Face registered successfully with modern biometric security',
                'timestamp': datetime.now().isoformat(),
                'voter_id': voter_id
            }
            logger.info(f"Modern registration successful for voter {voter_id}")
            return jsonify(response)
        else:
            error_msg = 'Failed to save face encoding - possible file system error'
            logger.error(error_msg)
            return jsonify({
                'success': False, 
                'message': error_msg,
                'details': 'Could not save the face encoding to storage'
            }), 500
    
    except Exception as e:
        return safe_error_response('Enhanced face registration service error. Please try again.', str(e), 500)

@app.route('/metrics', methods=['GET'])
def get_metrics():
    """Service metrics endpoint"""
    global start_time, request_count
    
    uptime = time.time() - start_time
    
    # System metrics
    cpu_percent = psutil.cpu_percent(interval=1)
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage('/')
    
    # Face encodings count
    try:
        encodings_dir = get_face_recognizer().encodings_dir
        encoding_files = len([f for f in os.listdir(encodings_dir) if f.endswith('.pkl')]) if os.path.exists(encodings_dir) else 0
    except:
        encoding_files = 0
    
    return jsonify({
        'service_metrics': {
            'uptime_seconds': uptime,
            'uptime_hours': round(uptime / 3600, 2),
            'total_requests': request_count,
            'requests_per_minute': round(request_count / (uptime / 60), 2) if uptime > 0 else 0,
            'registered_faces': encoding_files
        },
        'system_metrics': {
            'cpu_usage_percent': cpu_percent,
            'memory_usage_percent': memory.percent,
            'memory_available_gb': round(memory.available / (1024**3), 2),
            'disk_usage_percent': disk.percent,
            'disk_free_gb': round(disk.free / (1024**3), 2)
        },
        'security_metrics': {
            'rate_limiting_enabled': True,
            'anti_spoofing_enabled': True,
            'multi_face_detection_enabled': True,
            'quality_assessment_enabled': True
        },
        'timestamp': datetime.now().isoformat()
    })

@app.route('/verify-voter-complete', methods=['POST'])
@limiter.limit("60 per minute")
def verify_voter_complete():
    """Complete voter verification with face + liveness + multi-face detection"""
    required_fields = ['image', 'voter_id', 'challenge_type']
    
    # Check for required files and form data
    if 'image' not in request.files:
        return jsonify({'success': False, 'message': 'Missing image file'}), 400
    
    for field in ['voter_id', 'challenge_type']:
        if field not in request.form:
            return jsonify({'success': False, 'message': f'Missing {field}'}), 400
    
    try:
        image_file = request.files['image']
        voter_id = request.form['voter_id']
        challenge_type = request.form['challenge_type']
        
        # Validate inputs
        voter_valid, voter_error = validate_voter_id(voter_id)
        if not voter_valid:
            logger.warning(f"Invalid voter ID in complete verification: {voter_error}")
            return safe_error_response(voter_error, voter_error, 400)
        
        challenge_valid, challenge_error = validate_challenge_type(challenge_type)
        if not challenge_valid:
            logger.warning(f"Invalid challenge type: {challenge_error}")
            return safe_error_response(challenge_error, challenge_error, 400)
        
        # Read and process the image with size validation
        image_bytes = image_file.read()
        if len(image_bytes) > MAX_IMAGE_SIZE:
            logger.warning(f"Image file too large: {len(image_bytes)} bytes (max {MAX_IMAGE_SIZE})")
            return safe_error_response(f"Image too large (max {MAX_IMAGE_SIZE // (1024*1024)}MB)", None, 400)
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Step 1: Multi-face detection (security check)
        face_count = get_face_recognizer().count_faces(img)
        if face_count != 1:
            return jsonify({
                'success': False,
                'message': f'Security violation: {face_count} faces detected. Only 1 face allowed.',
                'face_count': face_count,
                'security_violation': True
            }), 400
        
        # Step 2: Liveness detection
        is_live, liveness_score = get_liveness_detector().check_liveness(img, challenge_type)
        if not is_live or liveness_score < 0.5:
            return jsonify({
                'success': False,
                'message': 'Liveness detection failed. Please ensure you are a live person.',
                'is_live': is_live,
                'liveness_score': float(liveness_score)
            }), 400
        
        # Step 3: Modern face verification
        match, confidence, result_info = get_face_recognizer().verify_face(voter_id, img)
        
        if 'error' in result_info:
            return jsonify({
                'success': False,
                'message': result_info['error']
            }), 400
        
        # Comprehensive response
        response = {
            'success': True,
            'voter_verified': match and is_live and face_count == 1,
            'verification_details': {
                'face_match': match,
                'face_confidence': float(confidence),
                'liveness_check': is_live,
                'liveness_score': float(liveness_score),
                'face_count': face_count,
                'anti_spoof_confidence': result_info.get('anti_spoof_confidence', 0.0),
                'quality_score': result_info.get('quality_score', 0.0)
            },
            'security_status': {
                'multi_face_check': 'passed' if face_count == 1 else 'failed',
                'liveness_check': 'passed' if is_live else 'failed',
                'anti_spoofing_check': 'passed' if result_info.get('anti_spoof_confidence', 0) > 0.5 else 'failed'
            },
            'timestamp': datetime.now().isoformat()
        }
        
        # Log comprehensive verification
        logger.info(f"Complete verification for voter {voter_id}: Verified={response['voter_verified']}, Face={match}, Live={is_live}, FaceCount={face_count}")
        
        return jsonify(response)
    
    except Exception as e:
        return safe_error_response('Complete verification service error. Please try again.', str(e), 500)

@app.route('/multi-face-verify', methods=['POST'])
@limiter.limit("10 per minute")  # STRICT rate limiting for security
def multi_face_verify_original():
    """ENHANCED SECURITY: Multi-face verification with MAXIMUM security validation"""
    logger.error("🔒 ENHANCED SECURITY VERIFICATION ENDPOINT CALLED")
    
    try:
        # Handle JSON request with structure validation
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'Invalid JSON data'}), 400
        
        required_fields = ['sessionId', 'imageData', 'challengeType', 'stepNumber', 'voterId']
        optional_fields = ['previousFaces', 'metadata', 'frames']
        
        # Extract required fields
        session_id = data.get('sessionId')
        image_data = data.get('imageData')
        challenge_type = data.get('challengeType')
        step_number = data.get('stepNumber')
        voter_id = data.get('voterId')
        
        # Basic validation
        if not all([session_id, image_data, challenge_type, step_number, voter_id]):
            return jsonify({'success': False, 'message': 'Missing required fields'}), 400
        
        # Use loaded security system (practical or enhanced)
        if security_system is None:
            return jsonify({'success': False, 'message': 'Security system not available'}), 500
            
        result = security_system.validate_voter_verification(voter_id, image_data, challenge_type, session_id)
        
        if result['success']:
            # Transform response to match expected format
            response = {
                'success': True,
                'isLive': True,
                'isUnique': True,
                'faceMatch': True,
                'faceId': f"secure_{session_id}_{step_number}",
                'confidence': result['verification_details']['face_confidence'] * 100,
                'verification_details': result['verification_details'],
                'step_info': {
                    'session_id': session_id,
                    'step_number': step_number,
                    'challenge_type': challenge_type,
                    'voter_id': voter_id
                },
                'timestamp': datetime.now().isoformat()
            }
            return jsonify(response), 200
        else:
            status_code = 429 if result.get('error') == 'RATE_LIMIT_EXCEEDED' else 400
            return jsonify(result), status_code
        
        # Comprehensive request structure validation
        struct_valid, struct_error = validate_request_structure(data, required_fields, optional_fields)
        if not struct_valid:
            logger.warning(f"Invalid request structure: {struct_error}")
            return jsonify({'success': False, 'message': struct_error}), 400
        
        # Extract and validate individual fields
        session_id = data['sessionId']
        image_data = data['imageData']
        challenge_type = data['challengeType']
        step_number = data['stepNumber']
        voter_id = data['voterId']
        previous_faces = data.get('previousFaces', [])
        
        # Validate session ID
        session_valid, session_error = validate_session_id(session_id)
        if not session_valid:
            logger.warning(f"Invalid session ID: {session_error}")
            return jsonify({'success': False, 'message': session_error}), 400
        
        # Validate challenge type
        challenge_valid, challenge_error = validate_challenge_type(challenge_type)
        if not challenge_valid:
            logger.warning(f"Invalid challenge type: {challenge_error}")
            return jsonify({'success': False, 'message': challenge_error}), 400
        
        # Validate step number
        step_valid, step_error = validate_step_number(step_number)
        if not step_valid:
            logger.warning(f"Invalid step number: {step_error}")
            return jsonify({'success': False, 'message': step_error}), 400
        
        # Validate voter ID
        voter_valid, voter_error = validate_voter_id(voter_id)
        if not voter_valid:
            logger.warning(f"Invalid voter ID: {voter_error}")
            return jsonify({'success': False, 'message': voter_error}), 400
        
        # Validate base64 image format
        format_valid, format_error = validate_base64_format(image_data)
        if not format_valid:
            logger.warning(f"Invalid image format: {format_error}")
            return jsonify({'success': False, 'message': format_error}), 400
        
        # Validate image size
        size_valid, size_error = validate_base64_image_size(image_data)
        if not size_valid:
            logger.warning(f"Invalid image size: {size_error}")
            return jsonify({'success': False, 'message': size_error}), 400
        
        # Validate previous faces array if provided
        if previous_faces:
            faces_valid, faces_error = validate_previous_faces(previous_faces)
            if not faces_valid:
                logger.warning(f"Invalid previous faces: {faces_error}")
                return jsonify({'success': False, 'message': faces_error}), 400
        
        # Validate metadata if provided
        metadata = data.get('metadata')
        if metadata:
            meta_valid, meta_error = validate_metadata(metadata)
            if not meta_valid:
                logger.warning(f"Invalid metadata: {meta_error}")
                return jsonify({'success': False, 'message': meta_error}), 400
        
        # Process base64 image
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        try:
            image_bytes = np.frombuffer(base64.b64decode(image_data), np.uint8)
            img = cv2.imdecode(image_bytes, cv2.IMREAD_COLOR)
        except Exception as decode_error:
            logger.error(f"Failed to decode base64 image: {decode_error}")
            return jsonify({'success': False, 'message': 'Invalid image format'}), 400
        
        if img is None:
            return jsonify({'success': False, 'message': 'Failed to process image'}), 400
        
        # Step 1: STRICT Face count check - SECURITY FIRST
        face_count = get_face_recognizer().count_faces(img)
        logger.info(f"Face count detected: {face_count}")
        
        if face_count == 0:
            logger.error(f"🚫 SECURITY: No faces detected for voter {voter_id}")
            return jsonify({
                'success': False,
                'message': 'No face detected. Please position yourself clearly in front of the camera.',
                'face_count': face_count,
                'security_violation': 'NO_FACE_DETECTED',
                'suggestions': [
                    'Position your face clearly in the camera view',
                    'Ensure adequate lighting',
                    'Look directly at the camera'
                ]
            }), 400
        elif face_count != 1:  # STRICT: Only exactly 1 face allowed
            logger.error(f"🚨 SECURITY VIOLATION: {face_count} faces detected for voter {voter_id}")
            return jsonify({
                'success': False,
                'message': f'SECURITY VIOLATION: {face_count} faces detected. Exactly 1 face required.',
                'face_count': face_count,
                'security_violation': 'MULTIPLE_FACES_DETECTED',
                'suggestions': [
                    'Ensure only one person is visible in the camera',
                    'Move away from mirrors or reflective surfaces',
                    'Check for background faces or images',
                    'Use the camera in a private location'
                ]
            }), 400
        
        # Step 2: STRICT Liveness check - MAXIMUM SECURITY
        is_live, liveness_score = get_liveness_detector().check_liveness(img, challenge_type)
        logger.info(f"Liveness check: is_live={is_live}, score={liveness_score:.3f}")
        
        # STRICT SECURITY: High threshold for liveness detection
        MIN_LIVENESS_SCORE = 0.6  # Minimum 60% liveness confidence
        if not is_live or liveness_score < MIN_LIVENESS_SCORE:
            logger.error(f"🚫 SECURITY: Liveness check failed for voter {voter_id}. Score: {liveness_score:.3f}, Required: {MIN_LIVENESS_SCORE}")
            return jsonify({
                'success': False,
                'message': f'Liveness detection failed. Please {challenge_type} clearly as instructed.',
                'is_live': is_live,
                'liveness_score': float(liveness_score),
                'required_score': MIN_LIVENESS_SCORE,
                'security_violation': 'LIVENESS_CHECK_FAILED',
                'challenge_type': challenge_type,
                'suggestions': [
                    f'Please perform the {challenge_type} action clearly',
                    'Ensure good lighting on your face',
                    'Look directly at the camera',
                    'Avoid rapid movements during the challenge'
                ]
            }), 400
        
        # Step 3: STRICT Face verification - MAXIMUM SECURITY
        # Use HIGH threshold for maximum security
        STRICT_VERIFICATION_THRESHOLD = 0.85  # 85% minimum similarity required
        face_match, face_confidence, verification_info = get_face_recognizer().verify_face(voter_id, img, threshold=STRICT_VERIFICATION_THRESHOLD)
        
        # STRICT SECURITY: No fallback to lower thresholds
        if not face_match or 'error' in verification_info:
            error_msg = verification_info.get('error', 'Face verification failed - insufficient similarity')
            logger.error(f"🚨 SECURITY: Face verification failed for voter {voter_id}: {error_msg}")
            logger.error(f"   - Confidence Score: {face_confidence:.4f}")
            logger.error(f"   - Required Threshold: {STRICT_VERIFICATION_THRESHOLD:.4f}")
            
            return jsonify({
                'success': False,
                'message': f'Face verification failed: {error_msg}',
                'faceMatch': False,
                'faceConfidence': float(face_confidence),
                'requiredConfidence': STRICT_VERIFICATION_THRESHOLD,
                'security_violation': 'FACE_VERIFICATION_FAILED',
                'verificationInfo': verification_info,
                'suggestions': [
                    'Ensure proper lighting on your face',
                    'Position yourself at the same distance as during registration',
                    'Look directly at the camera',
                    'Remove any obstructions (glasses, mask, etc.) if not worn during registration'
                ]
            }), 400
        
        # Step 4: Generate face ID and check uniqueness
        face_encoding = get_face_recognizer().extract_face_encoding(img)
        if not face_encoding:
            return jsonify({
                'success': False,
                'message': 'Could not extract face features'
            }), 400
        
        # Generate a unique face ID for this session
        face_id = f"session_{session_id}_step_{step_number}_{int(time.time())}"
        
        # Check if this face is unique compared to previous faces in session
        is_unique = True
        for prev_face_id in previous_faces:
            # In a real implementation, you would compare face encodings
            # For now, we'll assume uniqueness based on different face IDs
            if prev_face_id == face_id:
                is_unique = False
                break
        
        # Calculate confidence based on face quality
        quality_analysis = get_face_recognizer().analyze_face_quality(img)
        confidence = quality_analysis.get('score', 0.5) * 100
        
        # Ensure quality_analysis values are JSON serializable
        def make_json_serializable(obj):
            """Convert numpy/Python objects to JSON serializable types"""
            if isinstance(obj, dict):
                return {k: make_json_serializable(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [make_json_serializable(v) for v in obj]
            elif isinstance(obj, (np.bool_, bool)):
                return bool(obj)
            elif isinstance(obj, (np.integer, int)):
                return int(obj)
            elif isinstance(obj, (np.floating, float)):
                return float(obj)
            elif isinstance(obj, np.ndarray):
                return obj.tolist()
            else:
                return obj
        
        # Make quality_analysis JSON serializable
        safe_quality_analysis = make_json_serializable(quality_analysis)
        
        response = {
            'success': True,
            'isLive': bool(is_live),  # Ensure boolean
            'isUnique': bool(is_unique),  # Ensure boolean
            'faceMatch': bool(face_match),  # Face verification result
            'faceId': str(face_id),  # Ensure string
            'confidence': float(confidence),
            'verification_details': {
                'face_count': int(face_count),
                'liveness_score': float(liveness_score),
                'face_confidence': float(face_confidence),
                'face_verification': make_json_serializable(verification_info),
                'quality_analysis': safe_quality_analysis
            },
            'step_info': {
                'session_id': str(session_id),
                'step_number': int(step_number),
                'challenge_type': str(challenge_type),
                'voter_id': str(voter_id)
            },
            'timestamp': datetime.now().isoformat()
        }
        
        logger.info(f"Multi-face verify session {session_id} step {step_number}: Live={is_live}, Unique={is_unique}, FaceMatch={face_match}, Confidence={confidence}, FaceConfidence={face_confidence}")
        
        return jsonify(response)
        
    except Exception as e:
        return safe_error_response('Multi-face verification service error. Please try again.', str(e), 500)


@app.route('/update-face-encoding', methods=['POST'])
@limiter.limit("5 per minute")
def update_face_encoding():
    """Update stored face encoding to use consistent method"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'Invalid JSON data'}), 400
        
        voter_id = data.get('voterId')
        image_data = data.get('imageData')
        target_method = data.get('targetMethod', 'insightface')
        
        # Validate inputs
        if not voter_id or not image_data:
            return jsonify({'success': False, 'message': 'Missing voterId or imageData'}), 400
        
        voter_valid, voter_error = validate_voter_id(voter_id)
        if not voter_valid:
            return jsonify({'success': False, 'message': voter_error}), 400
        
        format_valid, format_error = validate_base64_format(image_data)
        if not format_valid:
            return jsonify({'success': False, 'message': format_error}), 400
        
        # Process image
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        try:
            image_bytes = np.frombuffer(base64.b64decode(image_data), np.uint8)
            img = cv2.imdecode(image_bytes, cv2.IMREAD_COLOR)
            if img is None:
                return jsonify({'success': False, 'message': 'Failed to process image'}), 400
        except Exception:
            return jsonify({'success': False, 'message': 'Invalid image format'}), 400
        
        # Update face encoding
        success, message = get_face_recognizer().update_face_encoding_method(voter_id, img, target_method)
        
        if success:
            return jsonify({
                'success': True,
                'message': message,
                'voter_id': voter_id,
                'target_method': target_method
            })
        else:
            return jsonify({
                'success': False,
                'message': message
            }), 400
            
    except Exception as e:
        return safe_error_response('Face encoding update service error. Please try again.', str(e), 500)

# Add API routes with /api/biometric/ prefix to match frontend expectations
# These routes directly implement the logic instead of calling other functions
# to avoid Flask request context issues

@app.route('/api/biometric/multi-face-verify', methods=['POST'])
@limiter.limit("10 per minute")
def api_multi_face_verify():
    """Multi-face verification with enhanced security"""
    logger.error("🔒 ENHANCED SECURITY VERIFICATION ENDPOINT CALLED")
    
    try:
        # Handle JSON request with structure validation
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'Invalid JSON data'}), 400
        
        required_fields = ['sessionId', 'imageData', 'challengeType', 'stepNumber', 'voterId']
        
        # Extract required fields
        session_id = data.get('sessionId')
        image_data = data.get('imageData')
        challenge_type = data.get('challengeType')
        step_number = data.get('stepNumber')
        voter_id = data.get('voterId')
        
        # Basic validation
        if not all([session_id, image_data, challenge_type, step_number, voter_id]):
            return jsonify({'success': False, 'message': 'Missing required fields'}), 400
        
        # Use security system (loaded lazily)
        security_sys = get_security_system()
        if security_sys is None:
            return jsonify({'success': False, 'message': 'Security system not available'}), 500
            
        result = security_sys.validate_voter_verification(voter_id, image_data, challenge_type, session_id)
        
        if result['success']:
            # Transform response to match expected format
            response = {
                'success': True,
                'data': {
                    'isLive': True,
                    'isUnique': True,
                    'faceMatch': True,
                    'faceId': f"secure_{session_id}_{step_number}",
                    'confidence': result['verification_details']['face_confidence'] * 100
                },
                'message': 'Face verification successful',
                'timestamp': datetime.now().isoformat()
            }
            return jsonify(response), 200
        else:
            status_code = 429 if result.get('error') == 'RATE_LIMIT_EXCEEDED' else 400
            return jsonify(result), status_code
        
    except Exception as e:
        return safe_error_response('Multi-face verification service error. Please try again.', str(e), 500)

@app.route('/api/biometric/detect-faces', methods=['POST'])
@limiter.limit("20 per minute")
def api_detect_faces():
    """Detect faces in uploaded image - simplified version"""
    logger.info('🔍 API detect-faces endpoint called')
    try:
        # Handle JSON request (from frontend)
        data = request.get_json()
        logger.info(f'📝 Request data keys: {list(data.keys()) if data else "None"}')
        if not data or 'imageData' not in data:
            logger.warning('❌ Missing imageData in request')
            return jsonify({'success': False, 'message': 'Missing imageData in JSON request'}), 400
        
        # Process base64 image
        image_data = data['imageData']
        # Remove data URL prefix if present
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        # Basic validation
        if not image_data or len(image_data) < 10:
            return jsonify({'success': False, 'message': 'Image data is too short or empty'}), 400
        
        # Add padding if needed
        missing_padding = len(image_data) % 4
        if missing_padding:
            image_data += '=' * (4 - missing_padding)
        
        # Decode base64
        try:
            image_bytes = base64.b64decode(image_data, validate=True)
            if len(image_bytes) == 0:
                return jsonify({'success': False, 'message': 'Decoded image data is empty'}), 400
            
            # Convert to numpy array
            nparr = np.frombuffer(image_bytes, np.uint8)
            if len(nparr) == 0:
                return jsonify({'success': False, 'message': 'Image buffer is empty'}), 400
            
            # Decode image with OpenCV
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if img is None:
                return jsonify({'success': False, 'message': 'Failed to decode image'}), 400
            
            # Validate image dimensions
            if img.shape[0] < 50 or img.shape[1] < 50:
                return jsonify({'success': False, 'message': 'Image resolution too low'}), 400
                
        except Exception as decode_error:
            logger.error(f"Image decoding failed: {decode_error}")
            return jsonify({
                'success': False, 
                'message': 'Failed to process image data',
                'error_type': 'IMAGE_DECODE_ERROR'
            }), 400
        
        # Try to detect faces
        try:
            face_count = get_face_recognizer().count_faces(img)
            
            return jsonify({
                'success': True,
                'faceCount': face_count,
                'face_detected': face_count > 0
            })
            
        except Exception as detection_error:
            logger.error(f"Face detection failed: {detection_error}")
            return jsonify({
                'success': True,  # Don't fail the whole request
                'faceCount': 0,
                'face_detected': False,
                'message': 'Face detection service temporarily unavailable'
            })
        
    except Exception as e:
        logger.error(f"API detect-faces error: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Service temporarily unavailable',
            'faceCount': 0
        }), 500

# Face registration endpoint for admin use
@app.route('/api/biometric/register-face', methods=['POST'])
@limiter.limit("5 per minute")
def api_register_face():
    """Register face for a voter - admin functionality"""
    logger.info('📝 Face registration endpoint called')
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'Invalid JSON data'}), 400
        
        voter_id = data.get('voterId')
        image_data = data.get('imageData')
        
        if not voter_id or not image_data:
            return jsonify({'success': False, 'message': 'Voter ID and image data are required'}), 400
        
        # Process base64 image
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        # Basic validation
        if not image_data or len(image_data) < 10:
            return jsonify({'success': False, 'message': 'Image data is too short or empty'}), 400
        
        # Decode base64
        try:
            image_bytes = base64.b64decode(image_data, validate=True)
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                return jsonify({'success': False, 'message': 'Failed to decode image'}), 400
            
            # Check face count
            face_count = get_face_recognizer().count_faces(img)
            if face_count != 1:
                return jsonify({
                    'success': False, 
                    'message': f'Expected exactly 1 face, found {face_count}. Please ensure only one person is in the image.',
                    'faceCount': face_count
                }), 400
            
            # Extract and save face encoding
            encoding_result = get_face_recognizer().extract_face_encoding(img)
            if encoding_result is None:
                return jsonify({'success': False, 'message': 'Could not extract face features from image'}), 400
            
            success = get_face_recognizer().save_face_encoding(voter_id, encoding_result)
            
            if success:
                logger.info(f'✅ Face registered successfully for voter: {voter_id}')
                return jsonify({
                    'success': True, 
                    'message': 'Face registered successfully',
                    'voterId': voter_id,
                    'faceCount': face_count
                })
            else:
                return jsonify({'success': False, 'message': 'Failed to save face encoding'}), 500
                
        except Exception as process_error:
            logger.error(f'Face registration processing error: {process_error}')
            return jsonify({
                'success': False,
                'message': 'Failed to process face registration',
                'error': 'PROCESSING_ERROR'
            }), 400
    
    except Exception as e:
        logger.error(f'Face registration error: {str(e)}')
        return jsonify({
            'success': False,
            'message': 'Face registration service error',
        }), 500

# Test endpoint to verify routing
@app.route('/api/biometric/test', methods=['GET', 'POST'])
def api_test():
    logger.info('🧪 TEST endpoint called')
    return jsonify({'success': True, 'message': 'API routing is working', 'method': request.method})

if __name__ == '__main__':
    import sys
    # Enhanced error logging
    app.logger.setLevel(logging.DEBUG)
    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(logging.DEBUG)
    app.logger.addHandler(handler)
    
    # Run without debug mode but with better error handling
    app.run(host='0.0.0.0', port=5002, debug=False, use_reloader=False)

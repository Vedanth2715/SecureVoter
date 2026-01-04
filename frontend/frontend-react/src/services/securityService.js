import axios from 'axios';
import { logout } from './authService';
import API_CONFIG from './apiConfig';
import { dataURLtoBlob } from '../utils/base64Utils';

const BIOMETRIC_URL = API_CONFIG.BIOMETRIC_URL || 'http://localhost:5002';

// Security violation types
const VIOLATION_TYPES = {
  MULTIPLE_FACES: 'multiple_faces',
  NO_FACE: 'no_face',
  FACE_MISMATCH: 'face_mismatch',
  SESSION_EXPIRED: 'session_expired',
  UNAUTHORIZED_ACCESS: 'unauthorized_access'
};

// Detect faces in an image
const detectFaces = async (imageFile) => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    
    // Get auth config but override Content-Type for form data
    const config = {
      ...API_CONFIG.getAuthConfig(),
      headers: {
        ...API_CONFIG.getAuthConfig().headers,
        'Content-Type': 'multipart/form-data'
      }
    };
    
    const response = await axios.post(`${BIOMETRIC_URL}/detect-faces`, formData, config);
    
    // Log face detection results for security monitoring
    console.log(`Face detection result: ${response.data.face_count} faces detected`);
    
    return response.data;
  } catch (error) {
    console.error('Face detection error:', error);
    // Return a structured error response instead of throwing
    return {
      success: false,
      message: error.response?.data?.message || 'Face detection failed',
      error: true,
      face_count: 0
    };
  }
};

// Verify face with security checks
const verifyFaceWithSecurity = async (voterId, imageFile) => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('voter_id', voterId);
    
    // Get auth config but override Content-Type for form data
    const config = {
      ...API_CONFIG.getAuthConfig(),
      headers: {
        ...API_CONFIG.getAuthConfig().headers,
        'Content-Type': 'multipart/form-data'
      }
    };
    
    const response = await axios.post(`${BIOMETRIC_URL}/verify-face`, formData, config);
    
    // Check for security violations
    if (!response.data.success) {
      handleSecurityViolation(response.data.message);
      return response.data;
    }
    
    // Check for multiple faces
    if (response.data.face_count > 1) {
      handleSecurityViolation(VIOLATION_TYPES.MULTIPLE_FACES);
      return {
        success: false,
        message: 'Multiple faces detected - security violation'
      };
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Face verification failed' };
  }
};

// Check liveness with security
const checkLivenessWithSecurity = async (imageFile, challengeType) => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('challenge_type', challengeType);
    
    // Get auth config but override Content-Type for form data
    const config = {
      ...API_CONFIG.getAuthConfig(),
      headers: {
        ...API_CONFIG.getAuthConfig().headers,
        'Content-Type': 'multipart/form-data'
      }
    };
    
    const response = await axios.post(`${BIOMETRIC_URL}/check-liveness`, formData, config);
    
    // Check for security violations
    if (!response.data.success) {
      handleSecurityViolation(response.data.message);
      return response.data;
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Liveness check failed' };
  }
};

// Handle security violations
const handleSecurityViolation = (violationType) => {
  // Log the security violation
  console.error(`Security violation detected: ${violationType}`);
  
  // Depending on the violation type, take appropriate action
  switch (violationType) {
    case VIOLATION_TYPES.MULTIPLE_FACES:
      // Multiple faces detected - serious security violation
      alert('Security violation: Multiple faces detected. Session terminated.');
      logout();
      break;
      
    case VIOLATION_TYPES.NO_FACE:
      // No face detected - could be a technical issue
      alert('No face detected. Please ensure your face is clearly visible.');
      break;
      
    case VIOLATION_TYPES.FACE_MISMATCH:
      // Face doesn't match - potential fraud
      alert('Face verification failed. Session terminated.');
      logout();
      break;
      
    case VIOLATION_TYPES.SESSION_EXPIRED:
      // Session expired
      alert('Your session has expired. Please log in again.');
      logout();
      break;
      
    case VIOLATION_TYPES.UNAUTHORIZED_ACCESS:
      // Unauthorized access attempt
      alert('Unauthorized access detected. Session terminated.');
      logout();
      break;
      
    default:
      // Unknown security violation
      alert('Security check failed. Please try again.');
      break;
  }
  
  // Return false to indicate violation was handled
  return false;
};

// Complete voter verification (Face + Liveness + Multi-Face Detection)
const verifyVoterComplete = async (voterId, imageFile, challengeType) => {
  try {
    // Import image utilities for consistent handling
    const { validateImageFile, processWebcamScreenshot, extractBase64 } = await import('../utils/imageUtils');
    
    // Validate image file first
    if (imageFile && typeof imageFile === 'object' && imageFile.constructor === File) {
      const validation = validateImageFile(imageFile);
      if (!validation.valid) {
        throw new Error(validation.error);
      }
    }
    
    // Use backend proxy instead of direct biometric service
    const response = await axios.post(
      `${API_CONFIG.BASE_URL}/api/biometric/verify-voter-complete`,
      {
        voterId: voterId,
        imageData: imageFile, // Backend will handle the image processing
        challengeType: challengeType || 'blink'
      },
      {
        ...API_CONFIG.getAuthConfig(),
        timeout: 30000, // 30 second timeout for biometric verification
        headers: {
          ...API_CONFIG.getAuthConfig().headers,
          'Content-Type': 'application/json'
        }
      }
    );
    
    // Handle security violations from the comprehensive check
    if (!response.data.success) {
      if (response.data.security_violation) {
        handleSecurityViolation(VIOLATION_TYPES.MULTIPLE_FACES);
      } else {
        handleSecurityViolation(response.data.message);
      }
      return response.data;
    }
    
    // Check if voter is fully verified
    if (!response.data.voter_verified) {
      const details = response.data.verification_details;
      let message = 'Verification failed: ';
      
      if (!details.face_match) message += 'Face not recognized. ';
      if (!details.liveness_check) message += 'Liveness check failed. ';
      if (details.face_count !== 1) message += `Multiple faces detected (${details.face_count}). `;
      
      return {
        success: false,
        message: message.trim(),
        verification_details: details
      };
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Complete voter verification failed' };
  }
};

// Enhanced verify face with security using the enhanced-verify endpoint
const verifyFaceEnhanced = async (voterId, imageFile) => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('voter_id', voterId);
    
    // Get auth config but override Content-Type for form data
    const config = {
      ...API_CONFIG.getAuthConfig(),
      headers: {
        ...API_CONFIG.getAuthConfig().headers,
        'Content-Type': 'multipart/form-data'
      }
    };
    
    const response = await axios.post(`${BIOMETRIC_URL}/enhanced-verify`, formData, config);
    
    // Handle security violations
    if (!response.data.success) {
      handleSecurityViolation(response.data.message);
      return response.data;
    }
    
    // Check security metrics
    const securityChecks = response.data.security_checks;
    if (securityChecks.face_count > 1) {
      handleSecurityViolation(VIOLATION_TYPES.MULTIPLE_FACES);
      return {
        success: false,
        message: 'Multiple faces detected - security violation'
      };
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Enhanced face verification failed' };
  }
};

// Multi-face detection during vote casting
const performVoteCastingSecurity = async (voterId, imageFile) => {
  try {
    // First, detect number of faces
    const faceDetection = await detectFaces(imageFile);
    
    if (!faceDetection.success) {
      console.error('Face detection failed during security check:', faceDetection.message);
      return {
        success: false,
        message: 'Face detection service unavailable. Please try again.',
        error: true
      };
    }
    
    // Security violation if not exactly 1 face
    if (faceDetection.face_count !== 1) {
      // Log the security violation
      console.warn(`Security violation: ${faceDetection.face_count} faces detected during voting for voter ${voterId}`);
      
      handleSecurityViolation(VIOLATION_TYPES.MULTIPLE_FACES);
      return {
        success: false,
        message: `Security violation: ${faceDetection.face_count} faces detected during voting. Only 1 face allowed.`,
        face_count: faceDetection.face_count,
        security_violation: true,
        violation_type: VIOLATION_TYPES.MULTIPLE_FACES,
        timestamp: new Date().toISOString()
      };
    }
    
    // Then verify the single face matches the voter
    const faceVerification = await verifyFaceEnhanced(voterId, imageFile);
    
    if (!faceVerification.success || !faceVerification.match) {
      console.warn(`Face verification failed during vote casting for voter ${voterId}`);
      handleSecurityViolation(VIOLATION_TYPES.FACE_MISMATCH);
      return {
        success: false,
        message: 'Face verification failed during vote casting',
        security_violation: true,
        violation_type: VIOLATION_TYPES.FACE_MISMATCH,
        timestamp: new Date().toISOString()
      };
    }
    
    // Log successful security check
    console.log(`Security check passed for voter ${voterId}: 1 face detected, identity verified`);
    
    return {
      success: true,
      message: 'Vote casting security checks passed',
      face_count: faceDetection.face_count,
      face_match: faceVerification.match,
      confidence: faceVerification.confidence,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('Vote casting security check error:', error);
    return {
      success: false,
      message: error.response?.data?.message || 'Vote casting security check failed',
      error: true
    };
  }
};

// Periodic security check during voting
const setupPeriodicSecurityCheck = (voterId, webcamRef, onSecurityViolation, interval = 3000) => {
  // Set up interval for periodic checks
  const intervalId = setInterval(async () => {
    try {
      // Only proceed if webcam is available
      if (webcamRef.current) {
        const imageSrc = webcamRef.current.getScreenshot();
        if (!imageSrc) {
          console.warn('Could not capture image from webcam for security check');
          return;
        }
        
        // Convert base64 to blob using CSP-compliant approach
        const base64Data = imageSrc.split(',')[1];
        const mimeString = imageSrc.split(',')[0].split(':')[1].split(';')[0];
        
        // Decode base64 without using atob
        const padding = '='.repeat((4 - base64Data.length % 4) % 4);
        const base64 = base64Data + padding;
        const rawData = _base64ToBinary(base64);
        
        const ab = new ArrayBuffer(rawData.length);
        const ia = new Uint8Array(ab);
        
        for (let i = 0; i < rawData.length; i++) {
          ia[i] = rawData.charCodeAt(i);
        }
        
        const blob = new Blob([ab], { type: mimeString });
        const imageFile = new File([blob], `security-check-${Date.now()}.jpg`, { type: 'image/jpeg' });
        
        // Perform face detection
        const faceDetection = await detectFaces(imageFile);
        
        // Check for security violations
        if (faceDetection.success) {
          if (faceDetection.face_count > 1) {
            console.warn(`Security violation detected: ${faceDetection.face_count} faces found during voting`);
            
            // Call the violation handler if provided
            if (typeof onSecurityViolation === 'function') {
              onSecurityViolation({
                type: VIOLATION_TYPES.MULTIPLE_FACES,
                message: `Multiple faces detected (${faceDetection.face_count})`,
                face_count: faceDetection.face_count,
                timestamp: new Date().toISOString()
              });
            }
          } else if (faceDetection.face_count === 0) {
            console.warn('No face detected during security check');
            
            // Notify about missing face if handler provided
            if (typeof onSecurityViolation === 'function') {
              onSecurityViolation({
                type: VIOLATION_TYPES.NO_FACE,
                message: 'No face detected during security check',
                face_count: 0,
                timestamp: new Date().toISOString()
              });
            }
          }
        }
      }
    } catch (error) {
      console.error('Periodic security check error:', error);
    }
  }, interval);
  
  // Return function to clear interval
  return () => {
    clearInterval(intervalId);
    console.log('Periodic security check stopped');
  };
};

// Helper function to decode base64 without atob
const _base64ToBinary = (base64) => {
  const lookup = {
    '/': 63, '+': 62,
    '0': 52, '1': 53, '2': 54, '3': 55, '4': 56, '5': 57, '6': 58, '7': 59, '8': 60, '9': 61,
    'A': 0, 'B': 1, 'C': 2, 'D': 3, 'E': 4, 'F': 5, 'G': 6, 'H': 7, 'I': 8, 'J': 9, 'K': 10, 'L': 11, 'M': 12,
    'N': 13, 'O': 14, 'P': 15, 'Q': 16, 'R': 17, 'S': 18, 'T': 19, 'U': 20, 'V': 21, 'W': 22, 'X': 23, 'Y': 24, 'Z': 25,
    'a': 26, 'b': 27, 'c': 28, 'd': 29, 'e': 30, 'f': 31, 'g': 32, 'h': 33, 'i': 34, 'j': 35, 'k': 36, 'l': 37, 'm': 38,
    'n': 39, 'o': 40, 'p': 41, 'q': 42, 'r': 43, 's': 44, 't': 45, 'u': 46, 'v': 47, 'w': 48, 'x': 49, 'y': 50, 'z': 51
  };
  
  let result = '';
  let bits = 0;
  let bitsLength = 0;
  
  for (let i = 0; i < base64.length; i++) {
    if (base64[i] === '=') continue;
    bits = (bits << 6) | lookup[base64[i]];
    bitsLength += 6;
    if (bitsLength >= 8) {
      bitsLength -= 8;
      result += String.fromCharCode((bits >> bitsLength) & 0xff);
    }
  }
  
  return result;
};

// Start security monitoring with webcam
const startSecurityMonitoring = (voterId, webcamRef, onSecurityViolation, interval = 3000) => {
  // This is just a wrapper around setupPeriodicSecurityCheck for backward compatibility
  return setupPeriodicSecurityCheck(voterId, webcamRef, onSecurityViolation, interval);
};

// Stop security monitoring (for backward compatibility)
const stopSecurityMonitoring = (intervalId) => {
  if (typeof intervalId === 'function') {
    // If it's a cleanup function from setupPeriodicSecurityCheck
    intervalId();
  } else if (intervalId) {
    // If it's a direct interval ID
    clearInterval(intervalId);
  }
  console.log('Security monitoring stopped');
};

// These functions are placeholders to maintain backward compatibility
// with existing code that might be importing the default export
const checkFaceMatch = async (imageFile, voterId) => {
  // Delegate to verifyFaceWithSecurity
  return verifyFaceWithSecurity(voterId, imageFile);
};

const captureAndVerifyFace = async (webcamRef, voterId) => {
  if (!webcamRef.current) return { success: false, message: 'Camera not available' };
  
  const imageSrc = webcamRef.current.getScreenshot();
  if (!imageSrc) return { success: false, message: 'Could not capture image' };
  
  // Convert to file using CSP-compliant approach
  const blob = dataURLtoBlob(imageSrc);
  const imageFile = new File([blob], `verify-${Date.now()}.jpg`, { type: 'image/jpeg' });
  
  return verifyFaceWithSecurity(voterId, imageFile);
};

const getSecurityStatus = () => {
  return {
    active: true,
    lastCheck: new Date().toISOString(),
    violations: 0
  };
};

const resetSecurityStatus = () => {
  console.log('Security status reset');
  return true;
};

const checkLiveness = async (imageFile, challengeType) => {
  return checkLivenessWithSecurity(imageFile, challengeType);
};

const verifyFaceWithServer = async (imageFile, voterId) => {
  return verifyFaceWithSecurity(voterId, imageFile);
};

export default {
  startSecurityMonitoring,
  stopSecurityMonitoring,
  checkFaceMatch,
  captureAndVerifyFace,
  getSecurityStatus,
  resetSecurityStatus,
  checkLiveness,
  verifyFaceWithServer
};

export {
  detectFaces,
  verifyFaceWithSecurity,
  checkLivenessWithSecurity,
  verifyVoterComplete,
  verifyFaceEnhanced,
  performVoteCastingSecurity,
  handleSecurityViolation,
  setupPeriodicSecurityCheck,
  VIOLATION_TYPES
};

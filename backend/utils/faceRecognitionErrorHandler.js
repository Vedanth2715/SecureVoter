/**
 * Face Recognition Error Handler Utility
 * Provides user-friendly error messages and suggestions for face recognition issues
 */

const FaceRecognitionErrors = {
  // Image Quality Issues
  LOW_IMAGE_QUALITY: {
    title: 'Image Quality Too Low',
    message: 'The camera image is not clear enough for verification.',
    icon: '📷',
    color: 'warning',
    suggestions: [
      'Move closer to the camera',
      'Ensure the camera is in focus',
      'Clean your camera lens',
      'Improve the lighting around you'
    ],
    action: 'retry'
  },

  INVALID_IMAGE_FORMAT: {
    title: 'Invalid Image Format',
    message: 'There was an issue with the camera capture.',
    icon: '⚠️',
    color: 'error',
    suggestions: [
      'Allow camera permissions',
      'Refresh the page and try again',
      'Try using a different browser'
    ],
    action: 'retry'
  },

  // Face Detection Issues
  NO_FACE_DETECTED: {
    title: 'No Face Detected',
    message: 'Please ensure your face is clearly visible to the camera.',
    icon: '👤',
    color: 'warning',
    suggestions: [
      'Position your face in the center of the frame',
      'Remove sunglasses or face coverings',
      'Ensure good lighting on your face',
      'Look directly at the camera'
    ],
    action: 'retry'
  },

  MULTIPLE_FACES: {
    title: 'Multiple Faces Detected',
    message: 'Only one person should be visible in the camera.',
    icon: '👥',
    color: 'error',
    suggestions: [
      'Ensure you are alone in the frame',
      'Move away from mirrors or reflective surfaces',
      'Check for other people in the background',
      'Use the front-facing camera if available'
    ],
    action: 'retry'
  },

  // Liveness Detection Issues
  LIVENESS_FAILED: {
    title: 'Liveness Verification Failed',
    message: 'Please perform the requested action clearly.',
    icon: '🤖',
    color: 'warning',
    suggestions: {
      blink: [
        'Blink your eyes slowly and naturally',
        'Keep looking at the camera while blinking',
        'Ensure your eyes are clearly visible',
        'Avoid wearing glasses if possible'
      ],
      head_movement: [
        'Move your head slowly and smoothly',
        'Keep your face in the center of the frame',
        'Follow the movement instruction carefully',
        'Maintain eye contact with the camera'
      ],
      default: [
        'Perform the requested action slowly',
        'Keep your face clearly visible',
        'Ensure good lighting',
        'Look directly at the camera'
      ]
    },
    action: 'retry'
  },

  LIVENESS_SERVICE_ERROR: {
    title: 'Verification Service Error',
    message: 'There was a technical issue with the verification process.',
    icon: '🔧',
    color: 'error',
    suggestions: [
      'Check your internet connection',
      'Try again in a few moments',
      'Ensure camera permissions are granted',
      'Contact support if the issue persists'
    ],
    action: 'retry'
  },

  // Face Recognition Issues
  FACE_VERIFICATION_FAILED: {
    title: 'Face Recognition Failed',
    message: 'Your face could not be matched with the registered profile.',
    icon: '🆔',
    color: 'error',
    suggestions: [
      'Ensure you are the registered voter',
      'Try with better lighting',
      'Remove any face coverings',
      'Position your face clearly in the frame',
      'Contact an administrator if you continue having issues'
    ],
    action: 'contact_support'
  },

  // Service Issues
  SERVICE_UNAVAILABLE: {
    title: 'Service Temporarily Unavailable',
    message: 'The biometric verification service is currently unavailable.',
    icon: '🔌',
    color: 'error',
    suggestions: [
      'Please try again in a few minutes',
      'Check your internet connection',
      'Contact technical support if the issue persists'
    ],
    action: 'wait_retry'
  },

  MISSING_FIELDS: {
    title: 'Missing Required Information',
    message: 'Some required information is missing for verification.',
    icon: '📝',
    color: 'warning',
    suggestions: [
      'Please refresh the page and try again',
      'Ensure all required fields are filled',
      'Contact support if the issue persists'
    ],
    action: 'refresh'
  },

  // Network Issues
  NETWORK_ERROR: {
    title: 'Connection Error',
    message: 'There was a problem connecting to the verification service.',
    icon: '🌐',
    color: 'error',
    suggestions: [
      'Check your internet connection',
      'Try refreshing the page',
      'Wait a moment and try again'
    ],
    action: 'retry'
  }
};

/**
 * Get user-friendly error information from backend error response
 * @param {Object} error - Error object from axios/fetch
 * @param {string} challengeType - Type of challenge (blink, head_movement, etc.)
 * @returns {Object} Formatted error information for display
 */
function getErrorInfo(error, challengeType = null) {
  // Extract error details from response
  let errorCode = 'NETWORK_ERROR';
  let errorData = {};

  if (error.response && error.response.data) {
    errorCode = error.response.data.error || 'SERVICE_ERROR';
    errorData = error.response.data;
  } else if (error.code) {
    errorCode = error.code === 'ERR_NETWORK' ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE';
  }

  // Get base error info
  const baseError = FaceRecognitionErrors[errorCode] || FaceRecognitionErrors.SERVICE_UNAVAILABLE;
  
  // Customize suggestions for liveness errors based on challenge type
  let suggestions = baseError.suggestions;
  if (errorCode === 'LIVENESS_FAILED' && typeof suggestions === 'object' && challengeType) {
    suggestions = suggestions[challengeType] || suggestions.default;
  }

  return {
    code: errorCode,
    title: baseError.title,
    message: errorData.message || baseError.message,
    icon: baseError.icon,
    color: baseError.color,
    suggestions: Array.isArray(suggestions) ? suggestions : baseError.suggestions?.default || [],
    action: baseError.action,
    details: errorData.details || null,
    httpStatus: error.response?.status || null,
    challengeType: challengeType,
    originalError: process.env.NODE_ENV === 'development' ? error.message : null
  };
}

/**
 * Get action buttons configuration based on error type
 * @param {string} action - Action type from error info
 * @returns {Array} Array of action button configurations
 */
function getActionButtons(action) {
  const actionConfigs = {
    retry: [
      { text: 'Try Again', variant: 'primary', action: 'retry' },
      { text: 'Cancel', variant: 'secondary', action: 'cancel' }
    ],
    refresh: [
      { text: 'Refresh Page', variant: 'primary', action: 'refresh' },
      { text: 'Cancel', variant: 'secondary', action: 'cancel' }
    ],
    contact_support: [
      { text: 'Contact Support', variant: 'primary', action: 'contact_support' },
      { text: 'Try Again', variant: 'secondary', action: 'retry' },
      { text: 'Cancel', variant: 'outline', action: 'cancel' }
    ],
    wait_retry: [
      { text: 'Wait & Retry', variant: 'primary', action: 'wait_retry' },
      { text: 'Cancel', variant: 'secondary', action: 'cancel' }
    ]
  };

  return actionConfigs[action] || actionConfigs.retry;
}

/**
 * Format error message for logging
 * @param {Object} errorInfo - Error information object
 * @returns {string} Formatted log message
 */
function formatErrorForLogging(errorInfo) {
  return `Face Recognition Error [${errorInfo.code}]: ${errorInfo.message}` +
         (errorInfo.challengeType ? ` (Challenge: ${errorInfo.challengeType})` : '') +
         (errorInfo.httpStatus ? ` (HTTP: ${errorInfo.httpStatus})` : '');
}

/**
 * Get progress message for multi-step verification
 * @param {string} step - Current verification step
 * @param {number} stepNumber - Step number
 * @param {boolean} completed - Whether verification is completed
 * @returns {Object} Progress information
 */
function getProgressInfo(step, stepNumber = 1, completed = false) {
  const stepMessages = {
    validation: { message: 'Validating camera input...', progress: 10 },
    face_detection: { message: 'Detecting face in image...', progress: 25 },
    image_quality: { message: 'Checking image quality...', progress: 40 },
    liveness_detection: { message: 'Verifying you are a real person...', progress: 60 },
    face_verification: { message: 'Matching your face with records...', progress: 80 },
    blink: { message: 'Processing blink verification...', progress: 70 },
    head_movement: { message: 'Processing movement verification...', progress: 70 },
    completed: { message: 'Verification completed successfully!', progress: 100 }
  };

  const stepInfo = stepMessages[step] || { message: 'Processing...', progress: 50 };
  
  return {
    step,
    stepNumber,
    completed,
    message: stepInfo.message,
    progress: completed ? 100 : stepInfo.progress,
    icon: completed ? '✅' : '🔄'
  };
}

module.exports = {
  FaceRecognitionErrors,
  getErrorInfo,
  getActionButtons,
  formatErrorForLogging,
  getProgressInfo
};

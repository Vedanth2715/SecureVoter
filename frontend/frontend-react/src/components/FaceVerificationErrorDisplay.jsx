import React from 'react';
import PropTypes from 'prop-types';
import './FaceVerificationErrorDisplay.css';

/**
 * Enhanced Face Verification Error Display Component
 * Provides specific, actionable error messages for different types of verification failures
 */
const FaceVerificationErrorDisplay = ({ 
  error, 
  errorType, 
  challengeType, 
  onRetry, 
  onCancel, 
  onRefresh, 
  onContactSupport,
  retryCount = 0,
  maxRetries = 3 
}) => {
  
  // Enhanced error categorization with specific solutions
  const getErrorDetails = () => {
    // If we have a structured error response from backend
    if (error && typeof error === 'object' && error.step) {
      return categorizeBackendError(error);
    }
    
    // If we have an error message string, try to categorize it
    if (typeof error === 'string') {
      return categorizeErrorMessage(error);
    }
    
    // Default fallback
    return {
      type: 'GENERAL_ERROR',
      title: 'Verification Failed',
      message: error?.message || error || 'Face verification failed. Please try again.',
      icon: '❌',
      color: 'error',
      suggestions: ['Please try again with better positioning', 'Ensure good lighting', 'Look directly at the camera'],
      action: 'retry'
    };
  };

  const categorizeBackendError = (errorData) => {
    const { step, message, faceCount, lockdown, isEmergency } = errorData;
    
    // EMERGENCY LOCKDOWN HANDLING
    if (step === 'emergency_lockdown' || lockdown === true || isEmergency === true) {
      return {
        type: 'EMERGENCY_LOCKDOWN',
        title: '🚨 Emergency Security Mode',
        message: 'The biometric verification system is currently in emergency lockdown mode for security reasons.',
        icon: '🔒',
        color: 'error',
        suggestions: [
          'The system is temporarily restricted for maximum security',
          'This is a protective measure to ensure voting integrity',
          'Please contact the election administrator immediately',
          'Do not attempt to bypass this security measure',
          'Alternative voting methods may be available - ask staff'
        ],
        action: 'contact_support'
      };
    }
    
    switch (step) {
      case 'face_detection':
        if (faceCount === 0) {
          return {
            type: 'NO_FACE_DETECTED',
            title: 'No Face Detected',
            message: 'We couldn\'t detect your face in the camera.',
            icon: '🔍',
            color: 'warning',
            suggestions: [
              'Position your face in the center of the camera frame',
              'Ensure your entire face is visible and not cut off',
              'Remove sunglasses, masks, or face coverings',
              'Improve lighting - face a window or turn on room lights',
              'Move closer to the camera if you\'re too far away',
              'Clean your camera lens if it appears blurry'
            ],
            action: 'retry'
          };
        }
        // If face was detected but there's still an error
        return {
          type: 'FACE_DETECTION_ERROR',
          title: 'Face Detection Issue',
          message: message || 'There was an issue with face detection.',
          icon: '🔍',
          color: 'warning',
          suggestions: [
            'Ensure your face is clearly visible',
            'Improve lighting conditions',
            'Position yourself properly in the camera frame',
            'Try again with a neutral expression'
          ],
          action: 'retry'
        };
        
      case 'multi_face_detection':
        return {
          type: 'MULTIPLE_FACES',
          title: 'Multiple Faces Detected',
          message: `We detected ${faceCount} faces. Only you should be visible for security.`,
          icon: '👥',
          color: 'error',
          suggestions: [
            'Ensure you are alone in the camera frame',
            'Move away from mirrors or reflective surfaces',
            'Check for other people in the background',
            'Use a plain background if possible',
            'Make sure no one else is in the room',
            'Avoid areas with TV screens or posters showing faces'
          ],
          action: 'retry'
        };
        
      case 'face_recognition':
        return {
          type: 'FACE_VERIFICATION_FAILED',
          title: 'Face Recognition Failed',
          message: 'Your face doesn\'t match the registered voter profile.',
          icon: '🆔',
          color: 'error',
          suggestions: [
            'Ensure you are the registered voter attempting to vote',
            'Try with better lighting - face a window or bright light',
            'Remove glasses, hat, or any face coverings if worn during registration',
            'Look directly at the camera with a neutral expression',
            'Ensure your face is clearly visible and not in shadows',
            'Contact an administrator if you registered with different lighting/appearance'
          ],
          action: retryCount >= maxRetries - 1 ? 'contact_support' : 'retry'
        };
        
      case 'liveness_detection':
        return {
          type: 'LIVENESS_FAILED',
          title: 'Liveness Check Failed',
          message: getLivenessErrorMessage(challengeType),
          icon: '🤖',
          color: 'warning',
          suggestions: getLivenessSuggestions(challengeType),
          action: 'retry'
        };
        
      default:
        return {
          type: 'SERVICE_ERROR',
          title: 'Verification Service Error',
          message: message || 'There was a technical issue during verification.',
          icon: '⚠️',
          color: 'error',
          suggestions: [
            'Check your internet connection',
            'Refresh the page and try again',
            'Contact support if the issue persists'
          ],
          action: 'refresh'
        };
    }
  };

  const categorizeErrorMessage = (message) => {
    const lowerMessage = message.toLowerCase();
    
    // Emergency lockdown detection
    if (lowerMessage.includes('emergency') || lowerMessage.includes('lockdown') ||
        lowerMessage.includes('restricted') || lowerMessage.includes('security mode')) {
      return {
        type: 'EMERGENCY_LOCKDOWN',
        title: '🚨 Emergency Security Mode',
        message: 'Biometric verification is temporarily restricted for security reasons.',
        icon: '🔒',
        color: 'error',
        suggestions: [
          'The system is in maximum security mode',
          'Please contact the election administrator',
          'This restriction is for voting system protection',
          'Alternative authentication may be available'
        ],
        action: 'emergency_lockdown'
      };
    }
    
    if (lowerMessage.includes('no face') || lowerMessage.includes('face not detected')) {
      return {
        type: 'NO_FACE_DETECTED',
        title: 'No Face Detected',
        message: 'Please ensure your face is clearly visible.',
        icon: '🔍',
        color: 'warning',
        suggestions: [
          'Position yourself directly in front of the camera',
          'Ensure good lighting on your face',
          'Remove any face coverings',
          'Move closer to the camera'
        ],
        action: 'retry'
      };
    }
    
    if (lowerMessage.includes('multiple face') || lowerMessage.includes('more than one')) {
      return {
        type: 'MULTIPLE_FACES',
        title: 'Multiple Faces Detected',
        message: 'Only one person should be visible.',
        icon: '👥',
        color: 'error',
        suggestions: [
          'Ensure you are alone in the frame',
          'Move away from mirrors',
          'Check your background for other faces'
        ],
        action: 'retry'
      };
    }
    
    if (lowerMessage.includes('liveness') || lowerMessage.includes('not live') || 
        lowerMessage.includes('real person')) {
      return {
        type: 'LIVENESS_FAILED',
        title: 'Liveness Check Failed',
        message: 'Please perform the requested action naturally.',
        icon: '🤖',
        color: 'warning',
        suggestions: getLivenessSuggestions(challengeType),
        action: 'retry'
      };
    }
    
    if (lowerMessage.includes('lighting') || lowerMessage.includes('too dark') || 
        lowerMessage.includes('brightness')) {
      return {
        type: 'POOR_LIGHTING',
        title: 'Poor Lighting Detected',
        message: 'The image is too dark for accurate verification.',
        icon: '💡',
        color: 'warning',
        suggestions: [
          'Face towards a window or bright light source',
          'Turn on room lights or desk lamp',
          'Avoid backlighting (light behind you)',
          'Ensure your face is evenly lit without harsh shadows',
          'Use natural daylight if possible'
        ],
        action: 'retry'
      };
    }
    
    if (lowerMessage.includes('quality') || lowerMessage.includes('blurry') || 
        lowerMessage.includes('resolution')) {
      return {
        type: 'LOW_IMAGE_QUALITY',
        title: 'Image Quality Too Low',
        message: 'The camera image is not clear enough.',
        icon: '📷',
        color: 'warning',
        suggestions: [
          'Clean your camera lens',
          'Move closer to the camera',
          'Ensure the camera is in focus',
          'Stay still during capture',
          'Check if your camera resolution is adequate'
        ],
        action: 'retry'
      };
    }
    
    if (lowerMessage.includes('network') || lowerMessage.includes('connection') ||
        lowerMessage.includes('timeout')) {
      return {
        type: 'NETWORK_ERROR',
        title: 'Connection Issue',
        message: 'Unable to connect to verification service.',
        icon: '🌐',
        color: 'error',
        suggestions: [
          'Check your internet connection',
          'Try refreshing the page',
          'Wait a moment and try again'
        ],
        action: 'refresh'
      };
    }
    
    // Default case
    return {
      type: 'GENERAL_ERROR',
      title: 'Verification Failed',
      message: message,
      icon: '❌',
      color: 'error',
      suggestions: [
        'Ensure good lighting and clear camera view',
        'Position your face clearly in the frame',
        'Try again with a neutral expression'
      ],
      action: 'retry'
    };
  };

  const getLivenessErrorMessage = (challengeType) => {
    switch (challengeType) {
      case 'blink':
        return 'Please blink your eyes naturally when requested.';
      case 'turn_head':
      case 'head_movement':
        return 'Please turn your head as instructed while keeping your face visible.';
      case 'smile':
        return 'Please smile naturally when requested.';
      case 'nod':
        return 'Please nod your head up and down when requested.';
      case 'look_up':
        return 'Please look up briefly, then back at the camera.';
      default:
        return 'Please perform the requested liveness check action.';
    }
  };

  const getLivenessSuggestions = (challengeType) => {
    const commonSuggestions = [
      'Perform actions slowly and naturally',
      'Keep your face in the camera frame during the action',
      'Ensure good lighting throughout the process',
      'Look directly at the camera when not performing the action'
    ];

    const specificSuggestions = {
      blink: [
        'Close and open your eyes slowly and naturally',
        'Don\'t squeeze your eyes shut - just a normal blink',
        'Keep looking at the camera before and after blinking',
        'Avoid wearing sunglasses or tinted glasses'
      ],
      turn_head: [
        'Turn your head slowly left, then right',
        'Keep your face visible in the frame',
        'Don\'t turn too far - just a slight movement',
        'Return to center position facing the camera'
      ],
      head_movement: [
        'Move your head smoothly as instructed',
        'Don\'t move too quickly or too far',
        'Keep your entire face visible during movement',
        'Return to the center position when done'
      ],
      smile: [
        'Smile naturally - don\'t force it',
        'Keep your eyes open while smiling',
        'Hold the smile briefly, then return to neutral',
        'Avoid exaggerated facial expressions'
      ],
      nod: [
        'Nod your head up and down slowly',
        'Don\'t nod too vigorously',
        'Keep your face in the camera frame',
        'Return to looking directly at the camera'
      ]
    };

    return [...(specificSuggestions[challengeType] || []), ...commonSuggestions];
  };

  const renderActionButtons = (action) => {
    const buttonConfigs = {
      retry: [
        { text: 'Try Again', variant: 'primary', onClick: onRetry, icon: '🔄' },
        { text: 'Cancel', variant: 'secondary', onClick: onCancel, icon: '❌' }
      ],
      refresh: [
        { text: 'Refresh Page', variant: 'primary', onClick: onRefresh, icon: '🔄' },
        { text: 'Cancel', variant: 'secondary', onClick: onCancel, icon: '❌' }
      ],
      contact_support: [
        { text: 'Contact Support', variant: 'primary', onClick: onContactSupport, icon: '📞' },
        { text: 'Try Again', variant: 'secondary', onClick: onRetry, icon: '🔄' },
        { text: 'Cancel', variant: 'outline', onClick: onCancel, icon: '❌' }
      ],
      emergency_lockdown: [
        { text: 'Contact Administrator', variant: 'primary', onClick: onContactSupport, icon: '🚨' },
        { text: 'Go Back', variant: 'secondary', onClick: onCancel, icon: '←' }
      ]
    };

    const buttons = buttonConfigs[action] || 
                   (action === 'emergency_lockdown' ? buttonConfigs.emergency_lockdown : buttonConfigs.retry);
    
    return (
      <div className="error-actions">
        {buttons.map((button, index) => (
          <button
            key={index}
            className={`error-button error-button-${button.variant}`}
            onClick={button.onClick}
            disabled={!button.onClick}
          >
            <span className="button-icon">{button.icon}</span>
            {button.text}
          </button>
        ))}
      </div>
    );
  };

  const errorDetails = getErrorDetails() || {
    type: 'UNKNOWN_ERROR',
    title: 'Verification Error',
    message: 'An unexpected error occurred during verification.',
    icon: '❌',
    color: 'error',
    suggestions: ['Please try again', 'Contact support if the issue persists'],
    action: 'retry'
  };
  const attemptText = maxRetries > 1 ? `(Attempt ${retryCount + 1} of ${maxRetries})` : '';

  return (
    <div className={`face-verification-error ${errorDetails.color}`}>
      <div className="error-header">
        <span className="error-icon">{errorDetails.icon}</span>
        <div className="error-title-section">
          <h3 className="error-title">{errorDetails.title}</h3>
          {attemptText && <span className="error-attempts">{attemptText}</span>}
        </div>
      </div>
      
      <div className="error-body">
        <p className="error-message">{errorDetails.message}</p>
        
        {errorDetails.suggestions && errorDetails.suggestions.length > 0 && (
          <div className="error-suggestions">
            <h4>💡 How to fix this:</h4>
            <ul>
              {errorDetails.suggestions.map((suggestion, index) => (
                <li key={index}>{suggestion}</li>
              ))}
            </ul>
          </div>
        )}
        
        {retryCount >= maxRetries - 1 && errorDetails.type === 'FACE_VERIFICATION_FAILED' && (
          <div className="error-warning">
            <p><strong>⚠️ Multiple attempts failed</strong></p>
            <p>If you continue having issues, this may indicate:</p>
            <ul>
              <li>You might not be the registered voter for this ID</li>
              <li>Your appearance may have changed significantly since registration</li>
              <li>There may be technical issues with the camera or lighting</li>
            </ul>
            <p>Please contact an administrator for assistance.</p>
          </div>
        )}
      </div>
      
      <div className="error-footer">
        {renderActionButtons(errorDetails.action)}
      </div>
    </div>
  );
};

FaceVerificationErrorDisplay.propTypes = {
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]).isRequired,
  errorType: PropTypes.string,
  challengeType: PropTypes.string,
  onRetry: PropTypes.func,
  onCancel: PropTypes.func,
  onRefresh: PropTypes.func,
  onContactSupport: PropTypes.func,
  retryCount: PropTypes.number,
  maxRetries: PropTypes.number
};

export default FaceVerificationErrorDisplay;

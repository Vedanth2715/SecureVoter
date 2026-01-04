/**
 * Voting Session Service
 * Handles 5-minute voting sessions with background multi-face detection
 */

import faceDetectionService from './faceDetectionService';
import axios from 'axios';
import API_CONFIG from './apiConfig';

class VotingSessionService {
  constructor() {
    this.sessionData = null;
    this.timerInterval = null;
    
    // Initialize callbacks with safe default functions
    this.onSessionExpired = () => console.log('Session expired - no callback defined');
    this.onMultipleFacesDetected = () => console.log('Multiple faces detected - no callback defined');
    this.onNoFaceDetected = () => console.log('No face detected - no callback defined');
    this.onTimerUpdate = () => {}; // Silent default for timer updates
    
    this.faceDetectionInitialized = false;
    
    // Development mode settings
    this.isDevelopmentMode = process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost';
    
    if (this.isDevelopmentMode) {
      console.log('🔧 Voting session running in DEVELOPMENT mode');
    }
  }

  /**
   * Start a new voting session
   */
  startSession(electionId, electionName, callbacks = {}) {
    return new Promise(async (resolve, reject) => {
      try {
        // Check if session is already active for this election
        if (this.sessionData && this.sessionData.isActive && this.sessionData.electionId === electionId) {
          console.log('🔄 Session already active for this election, returning existing session');
          resolve(this.sessionData);
          return;
        }
        
        // Clear any existing session
        this.endSession();

        // Set up session data
        const sessionStartTime = Date.now();
        const sessionEndTime = sessionStartTime + (5 * 60 * 1000); // 5 minutes
        const sessionId = `vs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        this.sessionData = {
          sessionId,
          electionId,
          electionName,
          startTime: sessionStartTime,
          endTime: sessionEndTime,
          timeRemaining: 5 * 60, // 300 seconds
          isActive: true
        };

        console.log('Generated session ID:', sessionId);

        // Register session with backend API
        try {
          console.log('🔄 Attempting to register session with backend...');
          await this.registerSessionWithBackend(electionId, sessionId);
          console.log('✅ Backend session registration completed');
        } catch (error) {
          console.error('❌ Backend session registration failed:', error);
          // Continue with local session - don't fail the entire process
        }

        // Set callbacks
        this.onSessionExpired = callbacks.onSessionExpired || (() => {});
        this.onMultipleFacesDetected = callbacks.onMultipleFacesDetected || (() => {});
        this.onNoFaceDetected = callbacks.onNoFaceDetected || (() => {});
        this.onTimerUpdate = callbacks.onTimerUpdate || (() => {});

        // Start timer
        this.startTimer();

        // Initialize and start face detection
        this.initializeFaceDetection();

        console.log('🗳️ Voting session started:', {
          electionId,
          electionName,
          duration: '5 minutes'
        });

        resolve(this.sessionData);
      } catch (error) {
        console.error('Error starting voting session:', error);
        reject(error);
      }
    });
  }

  /**
   * Register the voting session with the backend API
   */
  async registerSessionWithBackend(electionId, sessionId) {
    try {
      const token = localStorage.getItem('token');
      const userId = localStorage.getItem('voterId') || localStorage.getItem('userId'); // Voter ID for voters
      
      // Get user info from token if userId not available
      let actualUserId = userId;
      if (!actualUserId && token) {
        try {
          // Decode JWT to get user ID (basic decode, not verification)
          const payload = JSON.parse(atob(token.split('.')[1]));
          actualUserId = payload.id || payload.userId;
        } catch (e) {
          console.warn('Could not decode user ID from token');
        }
      }
      
      const sessionData = {
        userId: actualUserId || sessionId, // Fallback to sessionId if no userId
        electionId,
        authenticationToken: token
      };
      
      console.log('Registering session with backend:', { userId: actualUserId, electionId });
      
      const response = await axios.post(
        `${API_CONFIG.BASE_URL}/api/voting/start-session`,
        sessionData,
        API_CONFIG.getAuthConfig()
      );
      
      if (response.data.success) {
        console.log('✅ Session registered with backend successfully');
        // Update our local session with backend session ID if different
        if (response.data.sessionData?.sessionId && response.data.sessionData.sessionId !== sessionId) {
          this.sessionData.backendSessionId = response.data.sessionData.sessionId;
          console.log('Backend provided session ID:', response.data.sessionData.sessionId);
        }
      } else {
        console.warn('Backend session registration failed:', response.data.message);
      }
    } catch (error) {
      console.warn('⚠️ Failed to register session with backend:', error.message);
      
      if (error.response) {
        console.log('Backend response:', error.response.status, error.response.data);
        
        // Handle 409 Conflict - user already has an active session
        if (error.response.status === 409) {
          console.log('🔧 User already has an active voting session, using existing session');
          
          // If the backend provides existing session data, use it
          if (error.response.data.existingSession) {
            const existingSession = error.response.data.existingSession;
            console.log('Using existing session:', existingSession);
            
            // Update our session with the existing backend session info
            if (existingSession.sessionId) {
              this.sessionData.backendSessionId = existingSession.sessionId;
            }
          }
          
          // Continue with local session - this is expected behavior
          console.log('🔧 Continuing with local session');
          return;
        }
      }
      
      // Continue with local session even if backend registration fails
      // This allows the app to work in offline/development mode
      console.log('🔧 Continuing with local session only');
    }
  }

  /**
   * Start the 5-minute countdown timer
   */
  startTimer() {
    this.timerInterval = setInterval(() => {
      if (!this.sessionData || !this.sessionData.isActive) {
        return;
      }

      const now = Date.now();
      const timeRemaining = Math.max(0, Math.floor((this.sessionData.endTime - now) / 1000));
      
      this.sessionData.timeRemaining = timeRemaining;

      // Update timer display
      if (typeof this.onTimerUpdate === 'function') {
        this.onTimerUpdate(timeRemaining);
      }

      // Check if session expired
      if (timeRemaining <= 0) {
        this.handleSessionExpiration();
      }
    }, 1000);
  }

  /**
   * Initialize face detection service for security monitoring
   * DISABLED: Face detection is now handled by SecureVotingSession component
   */
  async initializeFaceDetection() {
    console.log('💡 Face detection initialization skipped - handled by SecureVotingSession component');
    // Face detection is now handled centrally by the SecureVotingSession component
    // to prevent duplicate initialization and multiple camera instances
    return;
  }

  /**
   * Handle no face detected for extended period
   */
  handleNoFaceDetected() {
    console.log('🚫 No face detected - potential security violation');
    this.endSession();
    if (typeof this.onNoFaceDetected === 'function') {
      this.onNoFaceDetected();
    } else if (typeof this.onSessionExpired === 'function') {
      // Fallback to session expired handler
      this.onSessionExpired();
    }
  }

  /**
   * Handle session expiration
   */
  handleSessionExpiration() {
    console.log('⏰ Voting session expired');
    this.endSession();
    if (typeof this.onSessionExpired === 'function') {
      this.onSessionExpired();
    }
  }

  /**
   * Handle multiple faces detected
   */
  handleMultipleFacesDetected() {
    console.log('👥 Multiple faces detected - terminating session');
    this.endSession();
    if (typeof this.onMultipleFacesDetected === 'function') {
      this.onMultipleFacesDetected();
    }
  }

  /**
   * End the current session
   */
  endSession() {
    if (this.sessionData) {
      this.sessionData.isActive = false;
    }

    // Clear timer
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    // Stop face detection service
    try {
      faceDetectionService.stopDetection();
    } catch (error) {
      console.warn('Error stopping face detection:', error);
    }

    console.log('🛑 Voting session ended');
  }

  /**
   * Get current session data
   */
  getCurrentSession() {
    return this.sessionData;
  }

  /**
   * Check if session is active
   */
  isSessionActive() {
    return this.sessionData && this.sessionData.isActive;
  }

  /**
   * Format time remaining as MM:SS
   */
  formatTimeRemaining(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }
}

// Create singleton instance
const votingSessionService = new VotingSessionService();
export default votingSessionService;

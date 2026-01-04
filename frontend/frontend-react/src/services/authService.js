import axios from 'axios';
import API_CONFIG from './apiConfig';

const API_URL = API_CONFIG.BASE_URL;

// Session timeouts in milliseconds - different for admin vs voter
const ADMIN_SESSION_TIMEOUT = 4 * 60 * 60 * 1000; // 4 hours for admin
const VOTER_SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes for voters

// Token refresh threshold (refresh if less than 1 hour left)
const TOKEN_REFRESH_THRESHOLD = 60 * 60 * 1000;

// Get session timeout based on user type
const getSessionTimeout = () => {
  const userType = localStorage.getItem('userType');
  return userType === 'admin' ? ADMIN_SESSION_TIMEOUT : VOTER_SESSION_TIMEOUT;
};

// Start the auto logout timer with dynamic timeout based on user type
const startAutoLogoutTimer = (callback) => {
  // Clear any existing timer
  if (typeof window !== 'undefined' && window.autoLogoutTimer) {
    clearTimeout(window.autoLogoutTimer);
  }
  
  const timeout = getSessionTimeout();
  const userType = localStorage.getItem('userType');
  
  // Set new timer
  window.autoLogoutTimer = setTimeout(() => {
    console.log(`Auto logout timer triggered for ${userType} after ${timeout/1000/60} minutes`);
    if (callback) callback();
  }, timeout);
  
  console.log(`Auto logout timer started for ${userType}: ${timeout/1000/60} minutes`);
};

// Reset the auto logout timer
const resetAutoLogoutTimer = (callback) => {
  console.log('Resetting auto logout timer');
  startAutoLogoutTimer(callback);
};

// Check token validity and refresh if needed (SERVER-SIDE VALIDATION ONLY)
const checkAndRefreshToken = async () => {
  try {
    const token = localStorage.getItem('token');
    const userType = localStorage.getItem('userType');
    
    if (!token) {
      console.log('No token found, cannot refresh');
      return false;
    }
    
    console.log(`Checking and refreshing token for ${userType}...`);
    
    // Validate token server-side (SECURE) - using the correct endpoint
    const response = await axios.post(
      API_CONFIG.getAuthUrl('VALIDATE_TOKEN'), // This maps to /api/auth/refresh-token
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-User-Type': userType || '',
          'X-Request-Time': new Date().toISOString()
        },
        withCredentials: true,
        timeout: 10000
      }
    );
    
    if (response.data.success && response.data.token) {
      // Server provides a new token when refresh is successful
      localStorage.setItem('token', response.data.token);
      console.log(`Token refreshed successfully for ${userType}`);
      return true;
    } else {
      console.log('Token validation failed - response indicates failure');
      // Don't auto-logout immediately, might be a network issue
      return false;
    }
    
  } catch (error) {
    console.error('Error during token refresh:', error);
    
    // Only logout on definitive authentication errors
    if (error.response) {
      const status = error.response.status;
      if (status === 401 || status === 403) {
        console.log('Authentication error - token expired or invalid, logging out');
        logout();
        return false;
      } else {
        console.log(`Server error (${status}) during token refresh - not logging out automatically`);
        return false;
      }
    } else {
      // Network error or timeout - don't logout
      console.log('Network error during token refresh - not logging out automatically');
      return false;
    }
  }
};

// JWT parsing removed for security - all token validation is now server-side only
// This prevents client-side token manipulation attacks

// Get auth header with current token
const getAuthHeader = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Send OTP to the user's mobile number (no auth required for voter login)
const sendOTP = async (userId, mobileNumber) => {
  console.log('Sending OTP for user:', userId, 'to mobile:', mobileNumber);
  try {
    // Use basic config without auth headers for voter login
    const response = await axios.post(API_CONFIG.getAuthUrl('SEND_OTP'), {
      userId,
      mobileNumber
    }, {
      ...API_CONFIG.AXIOS_CONFIG,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to send OTP' };
  }
};

// Verify OTP entered by the user (no auth required for voter login)
const verifyOTP = async (userId, otp, purpose = 'voter_verification', sessionId = null) => {
  console.log('Verifying OTP for user:', userId, 'with purpose:', purpose);
  try {
    // Use basic config without auth headers for voter login
    const response = await axios.post(API_CONFIG.getAuthUrl('VERIFY_OTP'), {
      userId,
      otp,
      purpose,
      sessionId
    }, {
      ...API_CONFIG.AXIOS_CONFIG,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    // Start auto logout timer on successful verification
    if (response.data.success) {
      startAutoLogoutTimer();
    }
    
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to verify OTP' };
  }
};

// Get remaining time for OTP verification
const getOTPRemainingTime = async (userId) => {
  try {
    const response = await axios.get(`${API_CONFIG.getAuthUrl('OTP_REMAINING_TIME')}/${userId}`, API_CONFIG.getAuthConfig());
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to get remaining time' };
  }
};

// Logout the user
const logout = (navigate = null) => {
  console.log('authService - Logout called');
  
  // Clear all stored authentication data
  localStorage.removeItem('user');
  localStorage.removeItem('token');
  localStorage.removeItem('userType');
  localStorage.removeItem('voterId');
  localStorage.removeItem('voterName');
  localStorage.removeItem('adminId');
  localStorage.removeItem('adminName');
  localStorage.removeItem('tempVoterData');
  
  // Clear the auto logout timer
  if (typeof window !== 'undefined' && window.autoLogoutTimer) {
    console.log('authService - Clearing auto logout timer');
    clearTimeout(window.autoLogoutTimer);
    window.autoLogoutTimer = null;
  }
  
  // Redirect to login page - use navigate if provided
  if (navigate && typeof navigate === 'function') {
    console.log('authService - Redirecting to login page');
    navigate('/login');
  } else {
    console.warn('Navigate function not provided to logout. Manual redirect required.');
    // Fallback for cases where navigate is not available
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }
};

// Activity monitor to reset the auto logout timer (only for voters, not admins)
const setupActivityMonitor = (callback) => {
  const userType = localStorage.getItem('userType');
  
  // Only set up aggressive activity monitoring for voters, not admins
  if (userType === 'voter') {
    console.log('Setting up activity monitoring for voter');
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    
    // Add event listeners for user activity
    events.forEach(event => {
      document.addEventListener(event, () => resetAutoLogoutTimer(callback), true);
    });
  } else {
    console.log('Activity monitoring disabled for admin users - using standard session timeout only');
  }
};

// Validate voter credentials (no auth required for voter login)
const validateVoter = async (voterId, mobileNumber) => {
  try {
    console.log('Validating voter with ID:', voterId, 'and mobile number:', mobileNumber);
    // Use basic config without auth headers for voter validation
    const response = await axios.post(API_CONFIG.getAuthUrl('VALIDATE_VOTER'), {
      voterId,
      mobileNumber
    }, {
      ...API_CONFIG.AXIOS_CONFIG,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to validate voter' };
  }
};

// Check if voter has already voted in an election
const checkVoterStatus = async (voterId, electionId) => {
  try {
    const response = await axios.get(
      `${API_CONFIG.getAuthUrl('VOTER_STATUS')}/${voterId}/${electionId}`, 
      API_CONFIG.getAuthConfig()
    );
    return response.data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to check voter status' };
  }
};

// Clear admin session to avoid conflicts with voter authentication
const clearAdminSession = () => {
  console.log('Clearing admin session for voter authentication');
  const currentUserType = localStorage.getItem('userType');
  if (currentUserType === 'admin') {
    localStorage.removeItem('token');
    localStorage.removeItem('userType');
    localStorage.removeItem('adminId');
    localStorage.removeItem('adminName');
    localStorage.removeItem('user');
    console.log('Admin session cleared');
  }
};

export {
  sendOTP,
  verifyOTP,
  getOTPRemainingTime,
  logout,
  startAutoLogoutTimer,
  resetAutoLogoutTimer,
  setupActivityMonitor,
  validateVoter,
  checkVoterStatus,
  checkAndRefreshToken,
  getAuthHeader,
  clearAdminSession
};

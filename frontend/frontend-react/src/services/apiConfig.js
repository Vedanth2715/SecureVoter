// Centralized API Configuration
const API_CONFIG = {
  // Base API URL
  BASE_URL: import.meta.env.VITE_API_URL || 'http://localhost:5001',
  // Biometric Service URL
  BIOMETRIC_URL: import.meta.env.VITE_BIOMETRIC_URL || 'http://localhost:5002',
  
  // API Endpoints
  ENDPOINTS: {
    // Authentication
    AUTH: {
      VERIFY_VOTER: '/api/auth/verify-voter',
      VALIDATE_VOTER: '/api/auth/verify-voter',
      ADMIN_LOGIN: '/api/auth/admin-login',
      SEND_OTP: '/api/auth/send-otp',
      VERIFY_OTP: '/api/auth/verify-otp',
      OTP_REMAINING_TIME: '/api/auth/otp-remaining-time',
      VOTER_STATUS: '/api/auth/voter-status',
      VALIDATE_TOKEN: '/api/auth/refresh-token',
      REFRESH_TOKEN: '/api/auth/refresh-token'
    },
    
    // Biometric
    BIOMETRIC: {
      VERIFY_VOTER: '/api/biometric/verify-voter',
      ENHANCED_VERIFY: '/api/biometric/verify',
      VERIFY_VOTER_COMPLETE: '/api/biometric/verify-voter-complete', 
      DETECT_FACES: '/api/biometric/detect-faces',
      CHECK_QUALITY: '/api/biometric/check-quality',
      SERVICE_STATUS: '/api/biometric/service-status',
      MULTI_FACE_VERIFY: '/api/biometric/multi-face-verify'
    },
    
    // Voter Management
    VOTER: {
      PROFILE: '/api/voter/profile',
      INFO: '/api/voter/info',
      VOTE: '/api/voter/vote',
      VOTING_HISTORY: '/api/voter/voting-history',
      FINISHED_ELECTIONS: '/api/voter/finished-elections'
    },
    
    // Elections
    ELECTION: {
      ACTIVE: '/api/election/active',
      ALL: '/api/elections',
      BY_ID: '/api/election',
      RESULTS: '/api/election/results'
    },
    
    // Admin
    ADMIN: {
      DASHBOARD: '/api/admin/dashboard',
      REGISTER_VOTER: '/api/admin/register-voter',
      REGISTER_VOTER_WITH_FACE: '/api/admin/voters/register-with-face',
      MANAGE_VOTERS: '/api/admin/voters',
      MANAGE_ELECTIONS: '/api/admin/elections',
      MANAGE_CANDIDATES: '/api/admin/candidates'
    },
    
    // Blockchain
    BLOCKCHAIN: {
      CONTRACT_INFO: '/api/blockchain/contract-info',
      VOTE_TRANSACTION: '/api/blockchain/vote',
      CAST_VOTE: '/api/blockchain/vote',
      TRANSACTION_STATUS: '/api/blockchain/transaction',
      VERIFY_SEND_OTP: '/api/blockchain/verify/send-otp',
      VERIFY_TRANSACTION: '/api/blockchain/verify/transaction'
    },
    
    // System
    SYSTEM: {
      HEALTH: '/health',
      STATUS: '/status',
      METRICS: '/metrics'
    }
  },
  
  // Helper methods to get full URLs
  getUrl: (endpoint) => {
    return `${API_CONFIG.BASE_URL}${endpoint}`;
  },
  
  // Authentication endpoints
  getAuthUrl: (endpointKey) => {
    const url = API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.AUTH[endpointKey]);
    console.log('API_CONFIG - Auth URL:', url);
    return url;
  },
  
  // Biometric endpoints
  getBiometricUrl: (endpointKey) => {
    return API_CONFIG.getUrl(API_CONFIG.ENDPOINTS.BIOMETRIC[endpointKey]);
  },
  
  // Default axios configuration
  AXIOS_CONFIG: {
    timeout: 30000,
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json',
    }
  },
  
  // Get axios config with auth token
  getAuthConfig: () => {
    const token = localStorage.getItem('token');
    const userType = localStorage.getItem('userType');
    
    if (!token) {
      console.error('API_CONFIG - No token found when trying to create auth config');
    }
    
    return {
      ...API_CONFIG.AXIOS_CONFIG,
      withCredentials: true,
      headers: {
        ...API_CONFIG.AXIOS_CONFIG.headers,
        'Authorization': token ? `Bearer ${token}` : '',
        'X-User-Type': userType || '',
        'X-Request-Time': new Date().toISOString()
      }
    };
  },
  
  // Get admin-specific auth config
  getAdminAuthConfig: () => {
    const token = localStorage.getItem('token');
    const adminId = localStorage.getItem('adminId');
    
    if (!token || !adminId) {
      console.error('API_CONFIG - Missing admin authentication data');
    }
    
    return {
      ...API_CONFIG.AXIOS_CONFIG,
      withCredentials: true,
      headers: {
        ...API_CONFIG.AXIOS_CONFIG.headers,
        'Authorization': token ? `Bearer ${token}` : '',
        'X-User-Type': 'admin',
        'X-Admin-ID': adminId || '',
        'X-Request-Time': new Date().toISOString()
      }
    };
  }
};

export default API_CONFIG;

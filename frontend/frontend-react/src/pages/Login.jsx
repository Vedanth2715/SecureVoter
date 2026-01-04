import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import { useAuth } from '../contexts/AuthContext';
import './Login.css';

const Login = () => {
  const [adminCredentials, setAdminCredentials] = useState({ username: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const navigate = useNavigate();
  const { login } = useAuth();

  // Countdown timer for rate limiting
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else if (isRateLimited && countdown === 0) {
      setIsRateLimited(false);
      setError('');
    }
  }, [countdown, isRateLimited]);

  // Function to handle rate limit errors
  const handleRateLimitError = (errorResponse) => {
    setIsRateLimited(true);
    
    // Extract retry time from response
    let retryTime = 600; // Default 10 minutes
    
    if (errorResponse?.retryAfter) {
      retryTime = typeof errorResponse.retryAfter === 'string' 
        ? parseInt(errorResponse.retryAfter.replace(/\D/g, '')) * 60 
        : errorResponse.retryAfter;
    } else if (errorResponse?.error?.includes('10 minutes')) {
      retryTime = 600; // 10 minutes
    } else if (errorResponse?.error?.includes('5 minutes')) {
      retryTime = 300; // 5 minutes
    }
    
    setRetryAfter(retryTime);
    setCountdown(retryTime);
    
    const minutes = Math.ceil(retryTime / 60);
    setError(`Too many login attempts. Please wait ${minutes} minutes before trying again. You can also try refreshing the page or restarting your browser.`);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    // Normalize username to lowercase to match backend expectations
    const normalizedCredentials = {
      ...adminCredentials,
      username: adminCredentials.username.toLowerCase().trim()
    };

    console.log('Admin credentials before login:', normalizedCredentials);
    try {
      // Admin login
      console.log('Attempting admin login with:', normalizedCredentials.username);
      console.log('API URL:', API_CONFIG.getAuthUrl('ADMIN_LOGIN'));
      const response = await axios.post(API_CONFIG.getAuthUrl('ADMIN_LOGIN'), normalizedCredentials, API_CONFIG.AXIOS_CONFIG);
      console.log('Received response:', response.data);
      
      if (response.data.success) {
        // Ensure we have the correct user data structure
        const userData = {
          id: response.data.user?.id || 'admin-id',
          name: response.data.user?.fullName || response.data.user?.name || normalizedCredentials.username,
          role: 'admin' // Explicitly set role for additional verification
        };
        
        console.log('Admin login successful, user data:', userData);
        
        // Call login function to handle all authentication state management
        const loginSuccess = login(userData, response.data.token, 'admin');
        console.log('Login function returned:', loginSuccess);
        
        // Verify localStorage is updated before navigation
        const token = localStorage.getItem('token');
        const userType = localStorage.getItem('userType');
        const adminId = localStorage.getItem('adminId');
        
        console.log('Login.jsx - Verifying localStorage before navigation:', { 
          token: !!token, 
          userType, 
          adminId 
        });
        
        if (token && userType === 'admin' && adminId) {
          // Force a direct navigation to admin dashboard
          console.log('Login.jsx - All auth data verified, navigating to admin dashboard...');
          navigate('/admin-dashboard');
        } else {
          console.error('Login.jsx - Authentication data not properly stored in localStorage');
          setError('Authentication failed. Please try again.');
        }
      } else {
        // Handle case where success is false but no error was thrown
        setError(response.data.message || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      console.error('Login error:', err);
      
      // Handle rate limiting (429 status code)
      if (err.response?.status === 429) {
        handleRateLimitError(err.response?.data);
        return; // Return early to prevent generic error handling
      }
      
      // Handle other specific errors
      let errorMessage = 'Unable to process your request. Please check your credentials and try again.';
      
      if (err.response?.status === 401) {
        errorMessage = 'Invalid credentials. Please verify your username and password.';
      } else if (err.response?.status === 403) {
        errorMessage = 'Access denied. Your account may be deactivated.';
      } else if (err.response?.status >= 500) {
        errorMessage = 'Server error. Please try again in a moment.';
      } else if (err.code === 'ERR_NETWORK') {
        errorMessage = 'Network error. Please check your internet connection and ensure the server is running.';
      } else if (err.response?.data?.message) {
        errorMessage = err.response.data.message;
      }
      
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };



  return (
    <div className="login-container admin-login-container">
      <div className="login-card">
        <div className="login-header">
          <h1>SecureVoter Admin</h1>
          <p>Secure Blockchain Voting System</p>
          <div className="login-hint">Default admin: vedanth / 271520</div>
        </div>

        {error && (
          <div className={`error-message ${isRateLimited ? 'rate-limit-error' : ''}`}>
            <div className="error-content">
              <span className="error-text">{error}</span>
              
              {isRateLimited && (
                <div className="rate-limit-info">
                  <div className="countdown-display">
                    <span className="countdown-label">Retry in:</span>
                    <span className="countdown-timer">
                      {Math.floor(countdown / 60)}:{(countdown % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                  
                  <div className="recovery-options">
                    <button 
                      type="button" 
                      className="recovery-button"
                      onClick={() => window.location.reload()}
                    >
                      🔄 Refresh Page
                    </button>
                    <button 
                      type="button" 
                      className="recovery-button"
                      onClick={() => {
                        setIsRateLimited(false);
                        setCountdown(0);
                        setError('');
                      }}
                    >
                      ✖ Dismiss
                    </button>
                  </div>
                  
                  <div className="rate-limit-tips">
                    <h4>💡 Tips to resolve this:</h4>
                    <ul>
                      <li>Wait for the countdown to complete</li>
                      <li>Refresh your browser or clear cookies</li>
                      <li>Try using incognito/private browsing mode</li>
                      <li>Check if your credentials are correct</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleAdminLogin} className="login-form">
          <div className="form-group">
            <label htmlFor="admin-username">Username</label>
            <input
              id="admin-username"
              name="username"
              type="text"
              value={adminCredentials.username}
              onChange={(e) => setAdminCredentials({...adminCredentials, username: e.target.value})}
              placeholder="Enter admin username"
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              name="password"
              type="password"
              value={adminCredentials.password}
              onChange={(e) => setAdminCredentials({...adminCredentials, password: e.target.value})}
              placeholder="Enter admin password"
              required
            />
          </div>
          <button type="submit" className="login-btn" disabled={isLoading}>
            {isLoading ? 'Logging in...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
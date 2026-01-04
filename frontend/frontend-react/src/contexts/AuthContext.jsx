import React, { createContext, useContext, useState, useEffect } from 'react';
import { startAutoLogoutTimer, checkAndRefreshToken } from '../services/authService';

const AuthContext = createContext();
export default AuthContext;

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userType, setUserType] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is authenticated on app load
    const token = localStorage.getItem('token');
    const storedUserType = localStorage.getItem('userType');
    const voterId = localStorage.getItem('voterId');
    const voterName = localStorage.getItem('voterName');
    const adminId = localStorage.getItem('adminId');
    const adminName = localStorage.getItem('adminName');

    console.log('AuthContext - Checking authentication on load:', { 
      token: !!token, 
      userType: storedUserType,
      adminId,
      adminName
    });

    if (token && storedUserType) {
      // Check token validity and refresh if needed
      checkAndRefreshToken().then(isValid => {
        if (isValid) {
          setIsAuthenticated(true);
          setUserType(storedUserType);
          
          if (storedUserType === 'voter' && voterId && voterName) {
            setUser({
              id: voterId,
              name: voterName,
              type: 'voter',
              role: 'voter'
            });
          } else if (storedUserType === 'admin' && adminId && adminName) {
            console.log('AuthContext - Restoring admin session with stored data');
            setUser({
              id: adminId,
              name: adminName,
              type: 'admin',
              role: 'admin'
            });
          } else if (storedUserType === 'admin') {
            // Fallback for existing admin sessions without stored data
            console.log('AuthContext - Using fallback for admin session without stored data');
            setUser({
              id: adminId || 'admin-id',
              name: adminName || 'Administrator',
              type: 'admin',
              role: 'admin'
            });
          }
          
          // Start auto logout timer
          startAutoLogoutTimer(() => {
            console.log('AuthContext - Auto logout timer triggered');
            logoutUser();
          });
          
          // Set up periodic token refresh with different intervals for admin vs voter
          const userType = localStorage.getItem('userType');
          const refreshInterval = userType === 'admin' ? 60 * 60 * 1000 : 15 * 60 * 1000; // 1 hour for admin, 15 minutes for voter
          
          console.log(`Setting up token refresh for ${userType}: every ${refreshInterval/1000/60} minutes`);
          
          const tokenRefreshInterval = setInterval(() => {
            checkAndRefreshToken().catch(err => {
              console.error('Token refresh failed:', err);
              // Don't immediately logout on refresh failure - could be network issue
              console.log('Token refresh failed, but not logging out immediately');
            });
          }, refreshInterval);
          
          // Set loading to false immediately after setting up the authentication
          setLoading(false);
          
          return () => clearInterval(tokenRefreshInterval);
        } else {
          console.log('AuthContext - No valid authentication found');
          // Clear any invalid authentication data
          logoutUser();
          setLoading(false);
        }
      }).catch(error => {
        console.error('AuthContext - Error checking token validity:', error);
        logoutUser();
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, []);

  const login = (userData, token, userType) => {
    console.log('AuthContext - Login called with:', { userData, userType });
    
    if (!userData || !token || !userType) {
      console.error('AuthContext - Login failed: Missing required data', { userData, token, userType });
      return false;
    }
    
    try {
      // Store token first
      localStorage.setItem('token', token);
      console.log('AuthContext - Token stored:', token);
      localStorage.setItem('userType', userType);
      
      if (userType === 'voter') {
        localStorage.setItem('voterId', userData.id);
        localStorage.setItem('voterName', userData.name);
        setUser({
          id: userData.id,
          name: userData.name,
          type: 'voter',
          role: 'voter'
        });
      } else if (userType === 'admin') {
        // For admin users, store the admin data
        console.log('AuthContext - Storing admin data:', userData);
        localStorage.setItem('adminId', userData.id || 'admin-id');
        localStorage.setItem('adminName', userData.name || 'Administrator');
        
        // Set user state immediately
        const adminUser = {
          id: userData.id || 'admin-id',
          name: userData.name || 'Administrator',
          type: 'admin',
          role: 'admin'
        };
        console.log('AuthContext - Setting admin user state:', adminUser);
        setUser(adminUser);
      } else {
        console.error('AuthContext - Invalid user type:', userType);
        return false;
      }
      
      // Update authentication state
      console.log('AuthContext - Setting authenticated state to true');
      setIsAuthenticated(true);
      setUserType(userType);
      
      // Start auto logout timer with logout callback
      startAutoLogoutTimer(() => {
        console.log('AuthContext - Auto logout timer triggered');
        logoutUser();
      });
      
      // Verify localStorage was updated correctly
      const storedToken = localStorage.getItem('token');
      const storedUserType = localStorage.getItem('userType');
      const storedAdminId = localStorage.getItem('adminId');
      
      console.log('AuthContext - Verification of stored data:', { 
        tokenStored: !!storedToken, 
        userTypeStored: storedUserType,
        adminIdStored: storedAdminId
      });
      
      // Return success status
      return true;
    } catch (error) {
      console.error('AuthContext - Error during login process:', error);
      return false;
    }
  };

  const logoutUser = (navigate = null) => {
    console.log('AuthContext - Logout called');
    
    // Clear auto logout timer if it exists
    if (typeof window !== 'undefined' && window.autoLogoutTimer) {
      clearTimeout(window.autoLogoutTimer);
      window.autoLogoutTimer = null;
    }
    
    // Clear all auth data
    localStorage.removeItem('token');
    localStorage.removeItem('userType');
    localStorage.removeItem('voterId');
    localStorage.removeItem('voterName');
    localStorage.removeItem('adminId');
    localStorage.removeItem('adminName');
    localStorage.removeItem('tempVoterData');
    
    setUser(null);
    setIsAuthenticated(false);
    setUserType(null);
    
    // Redirect to login page if navigate function is provided
    if (navigate) {
      console.log('AuthContext - Redirecting to login page');
      navigate('/login');
    } else {
      console.warn('Navigate function not provided to logout. Manual redirect required.');
      // Fallback for cases where navigate is not available
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
  };

  const value = {
    user,
    isAuthenticated,
    userType,
    loading,
    login,
    logout: logoutUser
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

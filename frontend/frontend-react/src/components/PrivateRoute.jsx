import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

// Debug helper function
const logAuthInfo = (message, data) => {
  console.log(`PrivateRoute - ${message}`, data);
};

const PrivateRoute = ({ element, userType, ...rest }) => {
  const { isAuthenticated, userType: currentUserType, user, loading } = useAuth();

  // Check localStorage directly for debugging
  const token = localStorage.getItem('token');
  const storedUserType = localStorage.getItem('userType');
  const adminId = localStorage.getItem('adminId');
  
  logAuthInfo('Current authentication state', { 
    loading, 
    isAuthenticated, 
    currentUserType, 
    user: !!user,
    token: !!token,
    storedUserType,
    adminId
  });

  if (loading) {
    logAuthInfo('Still loading authentication state', null);
    return (
      <div className="loading">
        <div className="loading-spinner"></div>
        <p>Verifying authentication...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    logAuthInfo('User not authenticated, redirecting to login', null);
    // Redirect to login if not authenticated
    return <Navigate to="/login" replace />;
  }

  // Additional check to ensure user object exists and has correct role/type
  if (!user) {
    logAuthInfo('User object is missing despite being authenticated', { token: !!token });
    return <Navigate to="/login" replace />;
  }
  
  if (userType && user.type !== userType) {
    logAuthInfo('User type mismatch', { required: userType, current: user?.type });
    
    // Redirect to appropriate dashboard based on user type
    if (user?.type === 'admin') {
      logAuthInfo('Redirecting admin to admin dashboard', null);
      return <Navigate to="/admin-dashboard" replace />;
    } else if (user?.type === 'voter') {
      logAuthInfo('Redirecting voter to voting dashboard', null);
      return <Navigate to="/voting-dashboard" replace />;
    }
    
    // Fallback to login if user type is unknown or invalid
    logAuthInfo('Invalid user type, redirecting to login', { userType: user?.type });
    return <Navigate to="/login" replace />;
  }

  // User is authenticated and has the correct user type
  logAuthInfo('Access granted', { userType, path: window.location.pathname });
  return element;
};

export default PrivateRoute;

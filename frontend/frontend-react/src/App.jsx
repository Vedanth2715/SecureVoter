import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';
import { AuthProvider } from './contexts/AuthContext';
import { BlockchainProvider } from './contexts/BlockchainContext';
import ErrorBoundary from './components/ErrorBoundary';
import PrivateRoute from './components/PrivateRoute';
import './styles/modern-voting-theme.css';
import './styles/admin-contrast-fix.css';
import './styles/logout-button-override.css';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Import pages
import Login from './pages/Login';
import VoterLogin from './pages/VoterLogin';
import LandingPage from './pages/LandingPage';
import AdminDashboard from './pages/AdminDashboard';
import VoterDashboard from './pages/VoterDashboard';
import CastVote from './pages/CastVote';
import VoteConfirmation from './pages/VoteConfirmation';
import AdminManageCandidates from './pages/AdminManageCandidates';
import AdminManageElections from './pages/AdminManageElections';
import AdminRegisterVoter from './pages/AdminRegisterVoter';
import AdminMonitoring from './pages/AdminMonitoring';
import AdminResults from './pages/AdminResults';
import VoteCastingPanel from './components/VoteCastingPanel';
import VoteSuccess from './components/VoteSuccess';
import ElectionResults from './pages/ElectionResults';

/**
 * SecureVoter Main Application Component
 * 
 * Features:
 * - Error Boundary for graceful error handling
 * - Authentication context for state management
 * - Blockchain status monitoring
 * - Protected routing based on user roles
 * - Comprehensive navigation system
 */
function App() {
  return (
    <Router>
      <ErrorBoundary>
        <AuthProvider>
          <BlockchainProvider>
            <div className="App">
              <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/voter-login" element={<VoterLogin />} />
                
                {/* Admin Routes - Protected */}
                <Route path="/admin-dashboard" element={<PrivateRoute element={<AdminDashboard />} userType="admin" />} />
                <Route path="/admin/candidates" element={<PrivateRoute element={<AdminManageCandidates />} userType="admin" />} />
                <Route path="/admin/voters/register" element={<PrivateRoute element={<AdminRegisterVoter />} userType="admin" />} />
                <Route path="/admin/elections" element={<PrivateRoute element={<AdminManageElections />} userType="admin" />} />
                <Route path="/admin/monitoring" element={<PrivateRoute element={<AdminMonitoring />} userType="admin" />} />
                <Route path="/admin/results" element={<PrivateRoute element={<AdminResults />} userType="admin" />} />
                
                {/* Voter Routes - Protected */}
                <Route path="/voting-dashboard" element={<PrivateRoute element={<VoterDashboard />} userType="voter" />} />
                <Route path="/voter/cast-vote" element={<PrivateRoute element={<CastVote />} userType="voter" />} />
                <Route path="/vote-confirmation" element={<PrivateRoute element={<VoteConfirmation />} userType="voter" />} />
                <Route path="/vote-casting" element={<PrivateRoute element={<VoteCastingPanel />} userType="voter" />} />
                <Route path="/vote-success" element={<PrivateRoute element={<VoteSuccess />} userType="voter" />} />
                <Route path="/election-results/:electionId" element={<PrivateRoute element={<ElectionResults />} userType="voter" />} />
                
                {/* Default Route - Landing Page */}
                <Route path="/" element={<LandingPage />} />
                
                {/* Fallback route for unknown paths */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </BlockchainProvider>
        </AuthProvider>
      </ErrorBoundary>
    </Router>
  );
}

export default App;

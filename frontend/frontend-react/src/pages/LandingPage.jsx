import React from 'react';
import { useNavigate } from 'react-router-dom';
import HeroSection from '../components/HeroSection';
import './LandingPage.css';

const LandingPage = () => {
  const navigate = useNavigate();

  const handleVoterLogin = () => {
    navigate('/voter-login');
  };

  const handleAdminLogin = () => {
    navigate('/login');
  };

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-logo">🗳️ SecureVoter</div>
        <nav className="landing-nav">
          <button onClick={handleVoterLogin} className="nav-button">Voter Login</button>
          <button onClick={handleAdminLogin} className="nav-button admin-button">Admin Login</button>
        </nav>
      </header>

      <main>
        <HeroSection 
          title="Secure Digital Voting Platform" 
          subtitle="Blockchain-secured, biometrically-verified voting system for transparent and tamper-proof elections"
          onPrimaryAction={handleVoterLogin}
          onSecondaryAction={handleAdminLogin}
        />
        
        <section className="features-section">
          <h2>Why Choose SecureVoter?</h2>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">🔒</div>
              <h3>Uncompromising Security</h3>
              <p>Multi-layered security with blockchain, biometrics, and encryption ensures your vote remains secure and tamper-proof.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">👤</div>
              <h3>Biometric Verification</h3>
              <p>Advanced facial recognition with liveness detection prevents identity fraud and ensures one-person-one-vote.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">⚡</div>
              <h3>Fast & Accessible</h3>
              <p>Vote from anywhere with internet access while maintaining the highest security standards.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">📊</div>
              <h3>Transparent Results</h3>
              <p>Blockchain verification allows for transparent, auditable results without compromising voter privacy.</p>
            </div>
          </div>
        </section>
        
        <section className="how-it-works">
          <h2>How It Works</h2>
          <div className="steps-container">
            <div className="step">
              <div className="step-number">1</div>
              <h3>Register & Verify</h3>
              <p>Create your secure voter account with proper identification and biometric registration.</p>
            </div>
            <div className="step">
              <div className="step-number">2</div>
              <h3>Authenticate</h3>
              <p>Verify your identity using facial recognition and one-time password.</p>
            </div>
            <div className="step">
              <div className="step-number">3</div>
              <h3>Cast Your Vote</h3>
              <p>Select your candidate in a secure environment with multi-face detection.</p>
            </div>
            <div className="step">
              <div className="step-number">4</div>
              <h3>Verify</h3>
              <p>Receive a blockchain receipt confirming your vote was recorded securely.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-logo">🗳️ SecureVoter</div>
          <div className="footer-links">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
            <a href="#">Contact</a>
          </div>
          <div className="footer-copyright">
            &copy; {new Date().getFullYear()} SecureVoter. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
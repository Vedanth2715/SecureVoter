import React from 'react';
import '../styles/modern-voting-theme.css';
import './HeroSection.css';

const HeroSection = ({ title, subtitle, onPrimaryAction, onSecondaryAction }) => {
  return (
    <section className="hero-section">
      <div className="hero-content">
        <h1 className="hero-title">{title}</h1>
        <p className="hero-subtitle">{subtitle}</p>
        
        {/* Security Features Grid */}
        <div className="hero-features">
          <div className="hero-feature">
            <span className="hero-feature-icon">🔐</span>
            <h3>Blockchain Security</h3>
            <p>Immutable vote records on distributed ledger</p>
          </div>
          <div className="hero-feature">
            <span className="hero-feature-icon">👁️</span>
            <h3>Biometric Auth</h3>
            <p>Advanced face recognition with liveness detection</p>
          </div>
          <div className="hero-feature">
            <span className="hero-feature-icon">📱</span>
            <h3>Multi-Factor Security</h3>
            <p>OTP verification and multi-face detection</p>
          </div>
          <div className="hero-feature">
            <span className="hero-feature-icon">🗳️</span>
            <h3>Democratic Process</h3>
            <p>Transparent and verifiable voting system</p>
          </div>
        </div>
        
        <div className="hero-buttons">
          <button className="primary-button" onClick={onPrimaryAction}>
            🗳️ Cast Your Vote
          </button>
          <button className="secondary-button" onClick={onSecondaryAction}>
            👨‍💼 Admin Portal
          </button>
        </div>
        
        {/* Background Shapes */}
        <div className="hero-background">
          <div className="hero-shape shape-1"></div>
          <div className="hero-shape shape-2"></div>
          <div className="hero-shape shape-3"></div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;

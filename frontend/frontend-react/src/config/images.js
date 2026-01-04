// Centralized image configuration for AI-generated voting images
// This file provides easy access to all voting-related images throughout the application

export const AI_IMAGES = {
  // Voting Process Images
  votingProcess: {
    castingVote: '/src/assets/images/ai-generated/voting-process/casting-vote.jpg',
    digitalVoting: '/src/assets/images/ai-generated/voting-process/digital-voting.jpg',
    ballotBox: '/src/assets/images/ai-generated/voting-process/ballot-box.jpg',
    votingBooth: '/src/assets/images/ai-generated/voting-process/voting-booth.jpg',
    mobileVoting: '/src/assets/images/ai-generated/voting-process/mobile-voting.jpg'
  },

  // Democracy Symbols
  democracySymbols: {
    ballotPaper: '/src/assets/images/ai-generated/democracy-symbols/ballot-paper.jpg',
    electionSeals: '/src/assets/images/ai-generated/democracy-symbols/election-seals.jpg',
    votingMaterials: '/src/assets/images/ai-generated/democracy-symbols/voting-materials.jpg',
    officialStamp: '/src/assets/images/ai-generated/democracy-symbols/official-stamp.jpg'
  },

  // Diversity & Inclusion
  diversity: {
    diverseVoters: '/src/assets/images/ai-generated/diversity/diverse-voters.jpg',
    communityVoting: '/src/assets/images/ai-generated/diversity/community-voting.jpg',
    accessibility: '/src/assets/images/ai-generated/diversity/accessibility-voting.jpg',
    youthVoting: '/src/assets/images/ai-generated/diversity/youth-voting.jpg'
  },

  // Technology & Blockchain
  technology: {
    blockchainVoting: '/src/assets/images/ai-generated/technology/blockchain-voting.jpg',
    secureDigital: '/src/assets/images/ai-generated/technology/secure-digital.jpg',
    biometricAuth: '/src/assets/images/ai-generated/technology/biometric-auth.jpg',
    encryption: '/src/assets/images/ai-generated/technology/encryption.jpg'
  },

  // Security & Verification
  security: {
    verificationShield: '/src/assets/images/ai-generated/security/verification-shield.jpg',
    secureProcess: '/src/assets/images/ai-generated/security/secure-process.jpg',
    identityCheck: '/src/assets/images/ai-generated/security/identity-check.jpg',
    protectedVote: '/src/assets/images/ai-generated/security/protected-vote.jpg'
  },

  // Patriotic & Civic Duty
  patriotic: {
    civicDuty: '/src/assets/images/ai-generated/patriotic/civic-duty.jpg',
    democracyFlag: '/src/assets/images/ai-generated/patriotic/democracy-flag.jpg',
    freedomVote: '/src/assets/images/ai-generated/patriotic/freedom-vote.jpg',
    constitutional: '/src/assets/images/ai-generated/patriotic/constitutional-rights.jpg'
  },

  // Background Images
  backgrounds: {
    loginHero: '/src/assets/images/ai-generated/backgrounds/login-hero.jpg',
    dashboard: '/src/assets/images/ai-generated/backgrounds/dashboard-bg.jpg',
    votingScreen: '/src/assets/images/ai-generated/backgrounds/voting-screen.jpg',
    confirmation: '/src/assets/images/ai-generated/backgrounds/confirmation-bg.jpg'
  }
};

// Helper function to get image with fallback
export const getImage = (imagePath, fallback = '/src/assets/images/voting/hero-bg.jpg') => {
  try {
    return new URL(imagePath, import.meta.url).href;
  } catch {
    return new URL(fallback, import.meta.url).href;
  }
};

// Preload critical images
export const preloadImages = (imageArray) => {
  imageArray.forEach(src => {
    const img = new Image();
    img.src = src;
  });
};

// Image optimization settings
export const IMAGE_CONFIG = {
  quality: 85,
  formats: ['webp', 'jpg'],
  sizes: {
    thumbnail: { width: 150, height: 150 },
    small: { width: 300, height: 200 },
    medium: { width: 600, height: 400 },
    large: { width: 1200, height: 800 },
    hero: { width: 1920, height: 1080 }
  }
};

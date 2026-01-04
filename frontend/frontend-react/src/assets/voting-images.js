// Voting System Images and Visual Assets
// Base64 encoded SVG images for voting themes

export const VotingImages = {
  // Main logo/brand image
  logo: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="logoGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1e40af;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#3b82f6;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Ballot Box -->
      <rect x="20" y="40" width="80" height="60" rx="8" fill="url(#logoGradient)" stroke="#1e40af" stroke-width="2"/>
      
      <!-- Ballot Slot -->
      <rect x="30" y="32" width="60" height="4" rx="2" fill="#1e40af"/>
      
      <!-- Ballot Paper -->
      <rect x="35" y="15" width="50" height="30" rx="4" fill="white" stroke="#3b82f6" stroke-width="1"/>
      
      <!-- Check marks on ballot -->
      <circle cx="45" cy="25" r="3" fill="#22c55e"/>
      <path d="M43 25 L45 27 L48 23" stroke="white" stroke-width="1.5" fill="none"/>
      
      <!-- Security shield -->
      <path d="M60 50 L70 45 L70 65 L60 70 L50 65 L50 45 Z" fill="#22c55e" opacity="0.9"/>
      <path d="M55 57 L58 60 L65 52" stroke="white" stroke-width="2" fill="none"/>
      
      <!-- Digital elements -->
      <rect x="25" y="80" width="8" height="8" fill="#3b82f6" opacity="0.6"/>
      <rect x="38" y="85" width="6" height="6" fill="#22c55e" opacity="0.6"/>
      <rect x="78" y="82" width="10" height="6" fill="#f59e0b" opacity="0.6"/>
      <rect x="92" y="88" width="5" height="5" fill="#8b5cf6" opacity="0.6"/>
    </svg>
  `)}`,

  // Biometric authentication illustration
  biometricAuth: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="biometricGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#3b82f6;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#8b5cf6;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Face outline -->
      <ellipse cx="100" cy="70" rx="40" ry="50" fill="none" stroke="url(#biometricGradient)" stroke-width="3"/>
      
      <!-- Eyes -->
      <circle cx="90" cy="60" r="4" fill="#3b82f6"/>
      <circle cx="110" cy="60" r="4" fill="#3b82f6"/>
      
      <!-- Nose -->
      <path d="M100 70 L95 80 L100 82 L105 80 Z" fill="#6b7280"/>
      
      <!-- Mouth -->
      <path d="M90 90 Q100 95 110 90" stroke="#3b82f6" stroke-width="2" fill="none"/>
      
      <!-- Scanning lines -->
      <line x1="40" y1="40" x2="160" y2="40" stroke="#22c55e" stroke-width="2" opacity="0.7">
        <animate attributeName="y1" values="20;130;20" dur="3s" repeatCount="indefinite"/>
        <animate attributeName="y2" values="20;130;20" dur="3s" repeatCount="indefinite"/>
      </line>
      
      <!-- Security indicators -->
      <circle cx="170" cy="30" r="8" fill="#22c55e">
        <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite"/>
      </circle>
      <text x="165" y="35" fill="white" font-size="12" font-weight="bold">✓</text>
      
      <!-- Fingerprint icon -->
      <g transform="translate(30, 100)">
        <circle cx="15" cy="15" r="12" fill="none" stroke="#f59e0b" stroke-width="2"/>
        <path d="M8 15 Q15 8 22 15 Q15 22 8 15" fill="none" stroke="#f59e0b" stroke-width="1"/>
        <path d="M10 15 Q15 12 20 15" fill="none" stroke="#f59e0b" stroke-width="1"/>
        <path d="M12 15 Q15 14 18 15" fill="none" stroke="#f59e0b" stroke-width="1"/>
      </g>
    </svg>
  `)}`,

  // Blockchain security illustration
  blockchain: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="blockGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#8b5cf6;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#a855f7;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Blockchain blocks -->
      <rect x="20" y="40" width="40" height="40" rx="6" fill="url(#blockGradient)" stroke="#6366f1" stroke-width="1"/>
      <rect x="80" y="40" width="40" height="40" rx="6" fill="url(#blockGradient)" stroke="#6366f1" stroke-width="1"/>
      <rect x="140" y="40" width="40" height="40" rx="6" fill="url(#blockGradient)" stroke="#6366f1" stroke-width="1"/>
      
      <!-- Connecting lines -->
      <line x1="60" y1="60" x2="80" y2="60" stroke="#22c55e" stroke-width="3"/>
      <line x1="120" y1="60" x2="140" y2="60" stroke="#22c55e" stroke-width="3"/>
      
      <!-- Block content (representing data) -->
      <rect x="25" y="45" width="30" height="4" fill="white" opacity="0.8"/>
      <rect x="25" y="52" width="25" height="4" fill="white" opacity="0.6"/>
      <rect x="25" y="59" width="28" height="4" fill="white" opacity="0.4"/>
      
      <rect x="85" y="45" width="30" height="4" fill="white" opacity="0.8"/>
      <rect x="85" y="52" width="25" height="4" fill="white" opacity="0.6"/>
      <rect x="85" y="59" width="28" height="4" fill="white" opacity="0.4"/>
      
      <rect x="145" y="45" width="30" height="4" fill="white" opacity="0.8"/>
      <rect x="145" y="52" width="25" height="4" fill="white" opacity="0.6"/>
      <rect x="145" y="59" width="28" height="4" fill="white" opacity="0.4"/>
      
      <!-- Security lock icons -->
      <circle cx="40" cy="25" r="8" fill="#22c55e"/>
      <path d="M36 25 L39 28 L44 22" stroke="white" stroke-width="2" fill="none"/>
      
      <circle cx="100" cy="25" r="8" fill="#22c55e"/>
      <path d="M96 25 L99 28 L104 22" stroke="white" stroke-width="2" fill="none"/>
      
      <circle cx="160" cy="25" r="8" fill="#22c55e"/>
      <path d="M156 25 L159 28 L164 22" stroke="white" stroke-width="2" fill="none"/>
      
      <!-- Network connections -->
      <circle cx="40" cy="95" r="3" fill="#3b82f6"/>
      <circle cx="100" cy="95" r="3" fill="#3b82f6"/>
      <circle cx="160" cy="95" r="3" fill="#3b82f6"/>
      <line x1="40" y1="95" x2="100" y2="95" stroke="#3b82f6" stroke-width="1" opacity="0.5"/>
      <line x1="100" y1="95" x2="160" y2="95" stroke="#3b82f6" stroke-width="1" opacity="0.5"/>
    </svg>
  `)}`,

  // Democratic process illustration
  democracy: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="demoGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#059669;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#22c55e;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Government building -->
      <rect x="60" y="60" width="80" height="60" fill="url(#demoGradient)" stroke="#047857" stroke-width="1"/>
      
      <!-- Columns -->
      <rect x="65" y="40" width="8" height="80" fill="white"/>
      <rect x="80" y="40" width="8" height="80" fill="white"/>
      <rect x="95" y="40" width="8" height="80" fill="white"/>
      <rect x="110" y="40" width="8" height="80" fill="white"/>
      <rect x="125" y="40" width="8" height="80" fill="white"/>
      
      <!-- Roof -->
      <polygon points="55,40 100,20 145,40" fill="#047857"/>
      
      <!-- Steps -->
      <rect x="50" y="120" width="100" height="8" fill="#065f46"/>
      <rect x="45" y="128" width="110" height="8" fill="#047857"/>
      
      <!-- Ballot boxes around the building -->
      <rect x="20" y="100" width="25" height="30" rx="4" fill="#1e40af" stroke="#1e3a8a" stroke-width="1"/>
      <rect x="155" y="100" width="25" height="30" rx="4" fill="#1e40af" stroke="#1e3a8a" stroke-width="1"/>
      
      <!-- Ballot slots -->
      <rect x="22" y="95" width="21" height="3" rx="1" fill="#1e3a8a"/>
      <rect x="157" y="95" width="21" height="3" rx="1" fill="#1e3a8a"/>
      
      <!-- People voting -->
      <circle cx="15" cy="85" r="6" fill="#f59e0b"/>
      <rect x="12" y="91" width="6" height="15" fill="#f59e0b"/>
      <rect x="10" y="106" width="4" height="8" fill="#f59e0b"/>
      <rect x="16" y="106" width="4" height="8" fill="#f59e0b"/>
      
      <circle cx="185" cy="85" r="6" fill="#ef4444"/>
      <rect x="182" y="91" width="6" height="15" fill="#ef4444"/>
      <rect x="180" y="106" width="4" height="8" fill="#ef4444"/>
      <rect x="186" y="106" width="4" height="8" fill="#ef4444"/>
      
      <!-- Stars representing excellence -->
      <polygon points="100,5 103,12 110,12 105,17 107,24 100,20 93,24 95,17 90,12 97,12" fill="#f59e0b"/>
    </svg>
  `)}`,

  // Security shield with voting elements
  securityVoting: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="securityGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#dc2626;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#ef4444;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Main shield -->
      <path d="M75 10 L130 30 L130 70 C130 100 75 140 75 140 C75 140 20 100 20 70 L20 30 Z" 
            fill="url(#securityGradient)" stroke="#b91c1c" stroke-width="2"/>
      
      <!-- Inner shield -->
      <path d="M75 25 L115 40 L115 70 C115 90 75 120 75 120 C75 120 35 90 35 70 L35 40 Z" 
            fill="white" opacity="0.9"/>
      
      <!-- Ballot box in center -->
      <rect x="60" y="60" width="30" height="25" rx="3" fill="#1e40af"/>
      <rect x="62" y="55" width="26" height="3" rx="1" fill="#1e40af"/>
      
      <!-- Checkmark in ballot box -->
      <path d="M67 70 L72 75 L83 63" stroke="white" stroke-width="3" fill="none"/>
      
      <!-- Security indicators around shield -->
      <circle cx="45" cy="45" r="4" fill="#22c55e">
        <animate attributeName="opacity" values="0.5;1;0.5" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="105" cy="45" r="4" fill="#22c55e">
        <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="45" cy="95" r="4" fill="#22c55e">
        <animate attributeName="opacity" values="0.5;1;0.5" dur="2s" repeatCount="indefinite" begin="0.5s"/>
      </circle>
      <circle cx="105" cy="95" r="4" fill="#22c55e">
        <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite" begin="0.5s"/>
      </circle>
    </svg>
  `)}`,

  // Background patterns
  geometricPattern: `data:image/svg+xml;base64,${btoa(`
    <svg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="geometric" x="0" y="0" width="60" height="60" patternUnits="userSpaceOnUse">
          <polygon points="30,5 55,25 30,45 5,25" fill="none" stroke="#3b82f6" stroke-width="1" opacity="0.1"/>
          <circle cx="30" cy="25" r="3" fill="#22c55e" opacity="0.3"/>
        </pattern>
      </defs>
      <rect width="60" height="60" fill="url(#geometric)"/>
    </svg>
  `)}`,

  // Vote confirmation checkmark
  voteConfirmed: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="confirmGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#22c55e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#16a34a;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Main circle -->
      <circle cx="50" cy="50" r="45" fill="url(#confirmGradient)" stroke="#15803d" stroke-width="2"/>
      
      <!-- Inner glow -->
      <circle cx="50" cy="50" r="35" fill="white" opacity="0.2"/>
      
      <!-- Checkmark -->
      <path d="M30 50 L42 62 L70 35" stroke="white" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <animate attributeName="stroke-dasharray" values="0,100;50,50" dur="1s" fill="freeze"/>
        <animate attributeName="stroke-dashoffset" values="100;0" dur="1s" fill="freeze"/>
      </path>
      
      <!-- Sparkle effects -->
      <circle cx="25" cy="25" r="2" fill="white" opacity="0.8">
        <animate attributeName="opacity" values="0;1;0" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="75" cy="25" r="2" fill="white" opacity="0.8">
        <animate attributeName="opacity" values="1;0;1" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="25" cy="75" r="2" fill="white" opacity="0.8">
        <animate attributeName="opacity" values="0;1;0" dur="2s" repeatCount="indefinite" begin="1s"/>
      </circle>
      <circle cx="75" cy="75" r="2" fill="white" opacity="0.8">
        <animate attributeName="opacity" values="1;0;1" dur="2s" repeatCount="indefinite" begin="1s"/>
      </circle>
    </svg>
  `)}`,

  // Digital voting illustration
  digitalVoting: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 180 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="digitalGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1e40af;stop-opacity:1" />
          <stop offset="50%" style="stop-color:#3b82f6;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#60a5fa;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Tablet/device -->
      <rect x="40" y="20" width="100" height="80" rx="8" fill="url(#digitalGradient)" stroke="#1e3a8a" stroke-width="2"/>
      
      <!-- Screen -->
      <rect x="45" y="25" width="90" height="70" rx="4" fill="white"/>
      
      <!-- Digital ballot -->
      <rect x="50" y="30" width="80" height="60" rx="3" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
      
      <!-- Candidate options -->
      <circle cx="60" cy="45" r="4" fill="#3b82f6"/>
      <rect x="70" y="42" width="40" height="6" fill="#e5e7eb"/>
      
      <circle cx="60" cy="60" r="4" fill="#e5e7eb" stroke="#3b82f6" stroke-width="2"/>
      <rect x="70" y="57" width="40" height="6" fill="#e5e7eb"/>
      
      <circle cx="60" cy="75" r="4" fill="#e5e7eb" stroke="#3b82f6" stroke-width="2"/>
      <rect x="70" y="72" width="40" height="6" fill="#e5e7eb"/>
      
      <!-- Submit button -->
      <rect x="55" y="85" width="50" height="8" rx="4" fill="#22c55e"/>
      <text x="80" y="91" text-anchor="middle" font-size="8" fill="white" font-weight="bold">SUBMIT VOTE</text>
      
      <!-- Digital effects -->
      <rect x="10" y="40" width="3" height="3" fill="#3b82f6" opacity="0.6">
        <animate attributeName="opacity" values="0.3;1;0.3" dur="3s" repeatCount="indefinite"/>
      </rect>
      <rect x="167" y="30" width="4" height="4" fill="#22c55e" opacity="0.6">
        <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite"/>
      </rect>
      <rect x="15" y="80" width="2" height="2" fill="#f59e0b" opacity="0.8">
        <animate attributeName="opacity" values="0.5;1;0.5" dur="2s" repeatCount="indefinite"/>
      </rect>
      <rect x="165" y="85" width="3" height="3" fill="#8b5cf6" opacity="0.7">
        <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite"/>
      </rect>
    </svg>
  `)}`,

  // Error/warning illustration
  securityAlert: `data:image/svg+xml;base64,${btoa(`
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="alertGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#ef4444;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#dc2626;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Warning triangle -->
      <polygon points="60,15 105,95 15,95" fill="url(#alertGradient)" stroke="#b91c1c" stroke-width="2"/>
      
      <!-- Inner triangle -->
      <polygon points="60,25 95,85 25,85" fill="white" opacity="0.9"/>
      
      <!-- Exclamation mark -->
      <rect x="57" y="45" width="6" height="25" fill="#ef4444"/>
      <circle cx="60" cy="80" r="4" fill="#ef4444"/>
      
      <!-- Pulsing effect -->
      <circle cx="60" cy="60" r="50" fill="none" stroke="#ef4444" stroke-width="2" opacity="0.3">
        <animate attributeName="r" values="50;55;50" dur="2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.3;0.1;0.3" dur="2s" repeatCount="indefinite"/>
      </circle>
    </svg>
  `)}`
};

// Utility function to get image by name
export const getVotingImage = (imageName) => {
  return VotingImages[imageName] || VotingImages.logo;
};

// Component to display voting images
export const VotingImageComponent = ({ 
  image, 
  alt = "Voting illustration", 
  className = "", 
  style = {} 
}) => {
  return (
    <img 
      src={getVotingImage(image)} 
      alt={alt} 
      className={className}
      style={style}
    />
  );
};

// Hero background patterns
export const HeroPatterns = {
  democraticWaves: `
    <svg viewBox="0 0 1200 120" xmlns="http://www.w3.org/2000/svg">
      <path d="M0,50 C150,80 350,0 500,50 C650,100 850,20 1200,50 L1200,120 L0,120 Z" 
            fill="rgba(255,255,255,0.1)"/>
      <path d="M0,70 C200,100 400,40 600,70 C800,100 1000,40 1200,70 L1200,120 L0,120 Z" 
            fill="rgba(255,255,255,0.05)"/>
    </svg>
  `,
  
  securityGrid: `
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="secGrid" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill="none" stroke="rgba(34,197,94,0.2)" stroke-width="0.5"/>
          <circle cx="10" cy="10" r="1" fill="rgba(34,197,94,0.3)"/>
        </pattern>
      </defs>
      <rect width="100" height="100" fill="url(#secGrid)"/>
    </svg>
  `
};

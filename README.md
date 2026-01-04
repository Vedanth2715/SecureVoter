# 🗳️ SecureVoter - Decentralized Secure Voting System

**A comprehensive blockchain-based voting platform with advanced biometric security and multi-layer authentication.**

![SecureVoter](https://img.shields.io/badge/SecureVoter-v1.0-blue.svg)
![Blockchain](https://img.shields.io/badge/Blockchain-Ethereum-green.svg)
![Biometrics](https://img.shields.io/badge/Security-Biometrics-red.svg)
![Status](https://img.shields.io/badge/Status-Production%20Ready-brightgreen.svg)

---

## 🌟 Key Features

### 🔒 **Multi-Layer Security**
- **Face Authentication** with liveness detection
- **Automatic OTP Generation** via SMS (1-minute window)
- **Multi-Face Detection** prevents proxy voting
- **Blockchain Immutability** - tamper-proof votes
- **JWT Token Authentication** for secure sessions

### 🗳️ **Complete Voting Workflow**
- **Admin Panel** for election management (vedanth/2715)
- **5-minute voting sessions** with automatic timeout
- **Real-time face monitoring** during voting
- **Instant blockchain recording** of votes
- **Immediate results** after session ends

### 🏗️ **Advanced Architecture**
- **React.js Frontend** with protected routes
- **Node.js/Express Backend** with MongoDB
- **Python Flask Biometric Service** with OpenCV
- **Ethereum Smart Contracts** via Truffle
- **Web3 Integration** for blockchain interaction

---

## 🚀 Quick Start

### Prerequisites
1. **Node.js** (v16+)
2. **Python** (3.8+)
3. **MongoDB** (running on localhost:27017)
4. **Ganache** (blockchain simulator on port 8545)

### One-Command Startup
```bash
./start-all.sh
```

### Manual Setup

#### 1. Backend Setup
```bash
cd backend
npm install
node server.js
# Runs on http://localhost:5001
```

#### 2. Biometric Service Setup
```bash
cd biometric-service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
# Runs on http://localhost:5002
```

#### 3. Frontend Setup
```bash
cd frontend/frontend-react
npm install
npm run dev
# Runs on http://localhost:5173
```

#### 4. Blockchain Setup
```bash
cd blockchain
npm install -g truffle
truffle compile
truffle migrate --network development
# Requires Ganache on port 8545
```

---

## 🎯 System Workflow

### 👨‍💼 **Admin Workflow**
1. **Login** with credentials (`vedanth` / `2715`)
2. **Create Elections** with 5-minute sessions
3. **Add Candidates** to elections
4. **Register Voters** with biometric data
5. **Monitor Results** in real-time

### 🧑‍🤝‍🧑 **Voter Workflow**
1. **Face Authentication** → liveness detection
2. **Automatic OTP** → sent to registered mobile
3. **Multi-Face Detection** → ensures single voter
4. **Vote Casting** → recorded on blockchain
5. **Immutable Storage** → tamper-proof results

---

## 🏛️ Project Structure

```
SecureVoter/
├── 📁 backend/                 # Node.js API Server
│   ├── 📁 controllers/         # Request handlers
│   ├── 📁 models/              # MongoDB schemas
│   ├── 📁 routes/              # API endpoints
│   ├── 📁 middleware/          # JWT authentication
│   ├── 📁 services/            # Business logic
│   ├── 📁 blockchain/          # Web3 integration
│   └── 📄 server.js           # Main server file
├── 📁 frontend/frontend-react/ # React.js Frontend
│   ├── 📁 src/components/      # Reusable components
│   ├── 📁 src/pages/          # Page components
│   ├── 📁 src/services/       # API services
│   └── 📄 src/App.jsx         # Main app component
├── 📁 biometric-service/       # Python Flask Service
│   ├── 📁 face_utils/         # Face recognition
│   └── 📄 app.py              # Biometric API
├── 📁 blockchain/              # Smart Contracts
│   ├── 📁 contracts/          # Solidity contracts
│   └── 📁 migrations/         # Deployment scripts
├── 📁 face_encodings/          # Stored biometric data
├── 📄 .env                    # Environment variables
├── 📄 start-all.sh           # One-command startup
└── 📄 README.md               # This file
```

---

## 🔧 Technology Stack

| **Layer** | **Technology** | **Purpose** |
|-----------|----------------|-------------|
| **Frontend** | React.js, Vite, Web3.js | User interface & blockchain interaction |
| **Backend** | Node.js, Express, MongoDB | API server & data management |
| **Biometrics** | Python, Flask, OpenCV, MediaPipe | Face recognition & liveness detection |
| **Blockchain** | Solidity, Truffle, Ganache | Smart contracts & vote storage |
| **Database** | MongoDB | Voter and election data |
| **Authentication** | JWT, Fast2SMS | Secure sessions & OTP |

---

## 🛡️ Security Architecture

### **Authentication Layers**
1. **Admin**: Username/Password (`vedanth`/`2715`)
2. **Voter**: Face Recognition → OTP → Session Token
3. **Session**: JWT tokens with automatic expiry
4. **Blockchain**: Voter ID hashing for privacy

### **Anti-Fraud Measures**
- **Liveness Detection**: Prevents photo/video spoofing
- **Multi-Face Monitoring**: Real-time detection during voting
- **Session Termination**: Automatic termination if multiple faces detected
- **One-Vote Enforcement**: Smart contract prevents double voting
- **Immutable Records**: Blockchain prevents vote tampering

---

## 📊 API Endpoints

### **Authentication**
- `POST /api/auth/admin-login` - Admin login
- `POST /api/auth/verify-voter` - Voter ID verification
- `POST /api/auth/send-otp` - Send OTP after face verification
- `POST /api/auth/verify-otp` - Verify OTP code

### **Biometrics**
- `POST /api/biometric/register` - Register face biometric
- `POST /api/biometric/verify` - Verify face with liveness
- `POST /api/biometric/detect-faces` - Multi-face detection

### **Voting**
- `POST /api/voting/start-session` - Start 5-minute session
- `POST /api/voting/submit-vote` - Cast vote on blockchain
- `POST /api/blockchain/cast-vote` - Direct blockchain interaction

---

## 🎮 Demo Usage

### **Admin Demo**
1. Visit `http://localhost:5173`
2. Click "Login as Admin"
3. Use credentials: `vedanth` / `2715`
4. Create elections and manage voters

### **Voter Demo**
1. Visit `http://localhost:5173`
2. Click "Login as Voter"
3. Enter registered Voter ID
4. Complete face authentication
5. Enter OTP (sent to mobile)
6. Cast vote within 5-minute session

---

## 🔍 Troubleshooting

### **Common Issues**

**Port Already in Use**
```bash
lsof -ti:5001 | xargs kill  # Kill backend
lsof -ti:5002 | xargs kill  # Kill biometric service
lsof -ti:5173 | xargs kill  # Kill frontend
```

**MongoDB Connection**
```bash
brew services start mongodb-community
# or
sudo systemctl start mongod
```

**Ganache Not Running**
1. Download Ganache from Truffle Suite
2. Create workspace with port 8545
3. Deploy contracts: `truffle migrate`

**Python Dependencies**
```bash
cd biometric-service
pip install --upgrade pip
pip install -r requirements.txt
```

---

## 📈 System Requirements

### **Minimum**
- 4GB RAM
- Node.js 16+
- Python 3.8+
- MongoDB 4.4+
- Modern browser with webcam

### **Recommended**
- 8GB RAM
- SSD storage
- Good lighting for face recognition
- Stable internet for blockchain

---

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/NewFeature`)
3. Commit changes (`git commit -m 'Add NewFeature'`)
4. Push to branch (`git push origin feature/NewFeature`)
5. Open Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 👨‍💻 Developer

**Vedanth Gowda**  
🔑 Admin Credentials: `vedanth` / `2715`  
📧 Contact: [Your Email]  
🌐 GitHub: [Your GitHub]

---

## 🎉 Acknowledgments

- Ethereum Foundation for blockchain technology
- OpenCV community for computer vision
- React team for the frontend framework
- MongoDB team for the database
- All open-source contributors

---

*Built with ❤️ for secure, transparent, and tamper-proof voting*

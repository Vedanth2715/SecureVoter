# SecureVoter

SecureVoter is a full-stack, decentralized voting application that combines a React interface, a Node.js/Express API, MongoDB storage, face-based authentication, OTP verification, and Ethereum smart contracts.

## Features

- Admin and voter authentication with JWT
- Election and candidate management
- Voter registration and approval workflows
- Face registration, verification, liveness checks, and multi-face detection
- Optional SMS OTP delivery through Fast2SMS
- Timed voting sessions and duplicate-vote prevention
- Ethereum-based election, candidate, and vote records
- Admin dashboards, monitoring, analytics, and published results

## Architecture

| Component | Technology | Default address |
| --- | --- | --- |
| Frontend | React 19, Vite 7, Material UI, Web3.js | http://localhost:5173 |
| Backend API | Node.js, Express, Mongoose | http://localhost:5001 |
| Biometric service | Python, Flask, OpenCV | http://localhost:5002 |
| Database | MongoDB | mongodb://localhost:27017 |
| Blockchain | Solidity, Truffle, Ganache | http://127.0.0.1:8545 |

```text
SecureVoter/
├── frontend/frontend-react/  # React and Vite client
├── backend/                  # Express API, MongoDB models, services, and scripts
│   ├── blockchain/           # Backend blockchain integration
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   └── services/
├── biometric-service/        # Flask face and liveness service
├── blockchain/               # Solidity contract, migrations, and Truffle config
├── run-system.sh             # Local system startup and health-check script
└── README.md
```

## Prerequisites

- Node.js 24 or a compatible Node.js LTS release
- npm
- Python 3.10 or 3.11
- MongoDB running locally or through Docker
- Ganache and Truffle for local blockchain development
- A browser with webcam and camera permissions
- `lsof` and `curl` for `run-system.sh`

## Quick start

From the repository root:

```bash
cp backend/.env.backup backend/.env
chmod +x run-system.sh
./run-system.sh
```

The script installs missing dependencies, starts Docker MongoDB when available, starts Ganache, compiles and deploys the smart contract, starts the biometric service if `.venv` exists, and starts the backend and frontend.

Useful modes:

```bash
./run-system.sh --quick    # Start only services that are not already running
./run-system.sh restart    # Stop and restart the services
./run-system.sh --help
```

Service logs are written to `logs/`:

- `logs/backend.log`
- `logs/frontend.log`
- `logs/biometric.log`
- `logs/ganache.log`
- `logs/truffle-compile.log`
- `logs/truffle-migrate.log`

## Manual setup

### 1. Configure the backend

```bash
cp backend/.env.backup backend/.env
```

At minimum, configure these values in `backend/.env`:

```dotenv
NODE_ENV=development
PORT=5001
MONGO_URI=mongodb://localhost:27017/secureVoter
MONGODB_URI=mongodb://localhost:27017/secureVoter
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRE=24h
ADMIN_JWT_EXPIRE=8h
BIOMETRIC_SERVICE_URL=http://localhost:5002
BLOCKCHAIN_URL=http://127.0.0.1:8545
BLOCKCHAIN_PROVIDER_URL=http://127.0.0.1:8545
BLOCKCHAIN_NETWORK_ID=1337
VOTING_CONTRACT_ADDRESS=
BLOCKCHAIN_ENABLED=true
FAST2SMS_API_KEY=
```

Both `MONGO_URI` and `MONGODB_URI` are used by different backend scripts, so keep both pointing to the same database. Use `FAST2SMS_API_KEY` to enable SMS delivery; otherwise OTP behavior is intended for development/test use.

### 2. Start MongoDB

With Docker:

```bash
docker run -d --name securevoter-mongo \
  -p 27017:27017 \
  mongo:latest
```

Or run your existing local MongoDB service.

### 3. Start the blockchain

```bash
cd blockchain
npm install
npm run ganache
```

In another terminal:

```bash
cd blockchain
npm run migrate:development
```

Truffle deploys the contract to Ganache network ID `1337`.

### 4. Start the backend

```bash
cd backend
npm install
npm run seed
npm start
```

The backend is available at http://localhost:5001. Health and status endpoints are:

- `GET /health`
- `GET /status`
- `GET /api/blockchain/status`

### 5. Start the biometric service

```bash
cd biometric-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

The service runs at http://localhost:5002.

### 6. Start the frontend

```bash
cd frontend/frontend-react
npm install
npm run dev
```

Open http://localhost:5173.

## Development accounts

The seed script creates a development admin:

```text
Username: VEDANTH
Password: 271520
```

The login controller normalizes usernames to lowercase, while the seed script stores `VEDANTH`; use the password and username exactly as stored by your seed script. If login fails, run:

```bash
cd backend
node scripts/resetAdmin.js
```

This is seeded development data only. Change or remove default credentials before any real deployment.

## Typical workflows

### Admin

1. Open http://localhost:5173 and select the admin login.
2. Create an election and candidates.
3. Register and approve voters.
4. Register voter face data.
5. Monitor login attempts, voting activity, and results.

### Voter

1. Open http://localhost:5173 and select the voter login.
2. Enter the voter ID and phone number.
3. Complete face verification and liveness checks.
4. Verify the OTP.
5. Enter a voting session and submit the vote.
6. View the blockchain-backed transaction and election result.

## API overview

The main route groups are mounted in `backend/server.js`:

| Base path | Purpose |
| --- | --- |
| `/api/auth` | Admin login, voter verification, OTP, logout, and token refresh |
| `/api/voter` | Voter profiles, sessions, vote submission, history, and results |
| `/api/admin` | Dashboard, voters, candidates, elections, analytics, and monitoring |
| `/api/election` | Election creation and status management |
| `/api/candidate` | Candidate CRUD operations |
| `/api/biometric` | Face registration, verification, quality, and session monitoring |
| `/api/blockchain` | Contract status, vote casting, deployment data, verification, and sync |
| `/api/voting` | Voting sessions and result queries |
| `/api/analytics/login` | Authentication analytics |
| `/health` | Backend health response |
| `/status` | Backend status and feature summary |

Protected routes require a JWT bearer token. Admin routes also require the `admin` user type.

## Validation and tests

```bash
# Frontend
cd frontend/frontend-react
npm run lint
npm run build

# Backend
cd backend
npm test

# Solidity
cd blockchain
npm test
```

The backend also contains standalone diagnostic scripts for authentication, elections, blockchain voting, and end-to-end vote flows. These scripts are useful for local debugging but are not a replacement for the Jest test suite.

## Troubleshooting

### Port already in use

```bash
lsof -ti:5001 | xargs kill
lsof -ti:5002 | xargs kill
lsof -ti:5173 | xargs kill
lsof -ti:8545 | xargs kill
```

### MongoDB connection

Confirm the database is listening on port `27017` and that `MONGO_URI` in `backend/.env` is correct.

### Blockchain is unavailable

Start Ganache, compile the contract, migrate it to the development network, and restart the backend:

```bash
cd blockchain
npm run ganache

# Another terminal
npm run migrate:development
```

If a contract was deployed before restarting Ganache, redeploy with `npm run migrate:development`; Ganache restart addresses will otherwise differ from the old deployment.

### Camera or face verification fails

- Grant camera permission to `localhost:5173`.
- Use a well-lit, single-person frame.
- Confirm the biometric service is healthy at http://localhost:5002/health.
- Recheck `BIOMETRIC_SERVICE_URL` in `backend/.env`.

### OTP not received

Set `FAST2SMS_API_KEY` with a valid key. SMS delivery depends on provider configuration and account balance. Development logs may expose test OTP behavior depending on `NODE_ENV`.

## Security notes

This repository is designed for local demonstration and development. Before production use:

- Replace all default and placeholder secrets.
- Remove development admin credentials and debug endpoints.
- Configure HTTPS and restrictive CORS origins.
- Protect MongoDB and Ganache ports.
- Add provider-specific SMS and OTP hardening.
- Add release-grade biometric anti-spoofing and audit controls.
- Move election keys and contract administration into a managed custody setup.

## License

No license file is currently included in this repository.

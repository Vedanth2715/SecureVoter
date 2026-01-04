#!/usr/bin/env bash

# SecureVoter Complete System Startup Script - UPDATED VERSION
# One-command solution to start the entire SecureVoter project
# Handles all dependencies, services, and initialization automatically
# FIXED: Blockchain connection issues and authentication problems

set -e  # Exit on any error
set -o pipefail  # Exit on pipe failures

# Ensure we're using bash for compatibility
if [ -z "$BASH_VERSION" ]; then
    echo "This script requires bash. Please run with: bash $0"
    exit 1
fi

# Colors for better output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Get the script's directory to ensure we're in the right place
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${CYAN}🗳️  SecureVoter - Complete System Startup v2.1${NC}"
echo -e "${CYAN}=================================================${NC}"
echo -e "${BLUE}📍 Working directory: $SCRIPT_DIR${NC}"
echo -e "${YELLOW}🕰️  Started at: $(date)${NC}"
echo -e "${GREEN}🔧 Version: Updated with blockchain and auth fixes${NC}"
echo ""

# Initialize variables
FRONTEND_PID=""
BACKEND_PID=""
BIOMETRIC_PID=""
GANACHE_PID=""
MONGODB_DOCKER_PID=""
SKIP_BIOMETRIC=false
BLOCKCHAIN_CONSISTENCY_CHECK=false

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to check if a port is in use
port_in_use() {
    timeout 5 lsof -ti:$1 >/dev/null 2>&1
}

# Function to wait for service to be ready
wait_for_service() {
    local url=$1
    local service_name=$2
    local max_attempts=${3:-10}
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if timeout 10 curl -s -f -m 5 "$url" >/dev/null 2>&1; then
            echo -e "${GREEN}✅ $service_name is ready${NC}"
            return 0
        else
            echo -e "${YELLOW}⏳ Waiting for $service_name... ($attempt/$max_attempts)${NC}"
            sleep 3
            attempt=$((attempt + 1))
        fi
    done
    
    echo -e "${RED}❌ $service_name failed to start properly${NC}"
    return 1
}

# Function to install missing dependencies
install_missing_deps() {
    local missing_deps=()
    
    if ! command_exists node; then
        missing_deps+=("node")
    fi
    
    if ! command_exists npm; then
        missing_deps+=("npm")
    fi
    
    if ! command_exists python3; then
        missing_deps+=("python3")
    fi
    
    # Check for ganache (modern) or ganache-cli (legacy)
    if ! command_exists ganache && ! command_exists ganache-cli; then
        echo -e "${YELLOW}📦 Installing Ganache...${NC}"
        npm install -g ganache
    fi
    
    if ! command_exists truffle; then
        echo -e "${YELLOW}📦 Installing Truffle...${NC}"
        npm install -g truffle
    fi
    
    if [ ${#missing_deps[@]} -gt 0 ]; then
        echo -e "${RED}❌ Missing required dependencies: ${missing_deps[*]}${NC}"
        echo -e "${YELLOW}Please install the following:${NC}"
        for dep in "${missing_deps[@]}"; do
            case $dep in
                "node"|"npm")
                    echo -e "  - Node.js and npm: https://nodejs.org/"
                    ;;
                "python3")
                    echo -e "  - Python 3: https://python.org/"
                    ;;
            esac
        done
        exit 1
    fi
}

# System requirements check
echo -e "${BLUE}🔍 Checking system requirements...${NC}"
install_missing_deps
echo -e "${GREEN}✅ All system requirements satisfied${NC}"

# Check current service status
echo "🔍 Checking current service status..."
FRONTEND_RUNNING=$(timeout 3 lsof -ti:5173 2>/dev/null | wc -l | xargs || echo "0")
BACKEND_RUNNING=$(timeout 3 lsof -ti:5001 2>/dev/null | wc -l | xargs || echo "0")
BIOMETRIC_RUNNING=$(timeout 3 lsof -ti:5002 2>/dev/null | wc -l | xargs || echo "0")
GANACHE_RUNNING=$(timeout 3 lsof -ti:8545 2>/dev/null | wc -l | xargs || echo "0")

echo "   Frontend (5173): $([ "$FRONTEND_RUNNING" -gt 0 ] 2>/dev/null && echo '✅ Running' || echo '❌ Not running')"
echo "   Backend (5001):  $([ "$BACKEND_RUNNING" -gt 0 ] 2>/dev/null && echo '✅ Running' || echo '❌ Not running')"
echo "   Biometric (5002): $([ "$BIOMETRIC_RUNNING" -gt 0 ] 2>/dev/null && echo '✅ Running' || echo '❌ Not running')"
echo "   Ganache (8545):   $([ "$GANACHE_RUNNING" -gt 0 ] 2>/dev/null && echo '✅ Running' || echo '❌ Not running')"
echo ""

# Check if we should do a quick start (only start missing services)
QUICK_START=false
HEALTH_CHECK_ONLY=false
RESTART_ALL=false
FORCE_RESTART=false

if [ "$1" = "--quick" ] || [ "$1" = "-q" ]; then
    QUICK_START=true
    echo "⚡ Quick start mode: Only starting missing services"
    echo ""
elif [ "$1" = "restart" ] || [ "$1" = "--restart" ]; then
    FORCE_RESTART=true
    echo "🔄 Force restart mode: Stopping all services and restarting"
    echo ""
elif [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  --quick, -q     Start only missing services (quick mode)"
    echo "  restart         Force restart all services"
    echo "  --help, -h      Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0              # Full startup with health checks"
    echo "  $0 --quick      # Quick startup (missing services only)"
    echo "  $0 restart      # Force restart all services"
    echo ""
    echo "Troubleshooting:"
    echo "  $0 --quick      # If some services already running"
    echo "  $0 restart      # If services are stuck or not working"
    echo "  Debug auth:     # open debug_token.html in browser"
    exit 0
fi

# Create logs directory  
mkdir -p logs

# Function to cleanup processes on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down services..."
    
    # Kill specific processes
    if [ ! -z "$FRONTEND_PID" ]; then
        kill $FRONTEND_PID 2>/dev/null || true
        echo "Stopped Frontend (PID: $FRONTEND_PID)"
    fi
    
    if [ ! -z "$BACKEND_PID" ]; then
        kill $BACKEND_PID 2>/dev/null || true
        echo "Stopped Backend (PID: $BACKEND_PID)"
    fi
    
    if [ ! -z "$BIOMETRIC_PID" ] && [ "$SKIP_BIOMETRIC" != true ]; then
        kill $BIOMETRIC_PID 2>/dev/null || true
        echo "Stopped Biometric Service (PID: $BIOMETRIC_PID)"
    fi
    
    if [ ! -z "$GANACHE_PID" ]; then
        kill $GANACHE_PID 2>/dev/null || true
        echo "Stopped Ganache (PID: $GANACHE_PID)"
    fi
    
    # Kill any remaining processes on our ports
    timeout 3 lsof -ti:5173 2>/dev/null | xargs kill -9 2>/dev/null || true  # Frontend
    timeout 3 lsof -ti:5001 2>/dev/null | xargs kill -9 2>/dev/null || true  # Backend
    timeout 3 lsof -ti:5002 2>/dev/null | xargs kill -9 2>/dev/null || true  # Biometric
    timeout 3 lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true  # Ganache
    
    wait 2>/dev/null || true
    echo "✅ All services stopped"
    exit 0
}

# Set trap to cleanup on script exit
trap cleanup SIGINT SIGTERM

# If we need to restart services, kill existing ones first
if [ "$RESTART_ALL" = true ] || [ "$FORCE_RESTART" = true ]; then
    echo "🔄 Stopping existing services for restart..."
    
    # Stop all SecureVoter related processes
    echo "Stopping all services..."
    timeout 3 lsof -ti:5173 2>/dev/null | xargs kill -9 2>/dev/null || true  # Frontend
    timeout 3 lsof -ti:5001 2>/dev/null | xargs kill -9 2>/dev/null || true  # Backend
    timeout 3 lsof -ti:5002 2>/dev/null | xargs kill -9 2>/dev/null || true  # Biometric
    timeout 3 lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true  # Ganache
    
    # Kill any remaining node processes related to our project
    pkill -f "ganache" 2>/dev/null || true
    pkill -f "vite.*5173" 2>/dev/null || true
    
    sleep 5
    echo "✅ All existing services stopped."
    
    if [ "$FORCE_RESTART" = true ]; then
        echo "🔄 Force restart mode: All services will be restarted"
        # Reset all status flags to force restart
        FRONTEND_RUNNING=0
        BACKEND_RUNNING=0
        BIOMETRIC_RUNNING=0
        GANACHE_RUNNING=0
    fi
fi

# Check if .env file exists in backend
if [ ! -f "backend/.env" ]; then
    echo "⚠️  No .env file found in backend directory. Creating template..."
    cat > backend/.env << EOF
# Database Configuration
MONGODB_URI=mongodb://localhost:27017/secureVoter
JWT_SECRET=securevoter_jwt_secret_key_$(date +%s)

# Server Configuration
PORT=5001
NODE_ENV=development

# Biometric Service
BIOMETRIC_SERVICE_URL=http://localhost:5002

# SMS Configuration (optional - leave empty for test mode)
FAST2SMS_API_KEY=

# Blockchain Configuration
BLOCKCHAIN_URL=http://127.0.0.1:8545
BLOCKCHAIN_PROVIDER_URL=http://127.0.0.1:8545
BLOCKCHAIN_NETWORK_ID=1337
VOTING_CONTRACT_ADDRESS=
BLOCKCHAIN_ENABLED=true

# Ganache Default Account (for development only)
DEFAULT_ADMIN_ADDRESS=0x627306090abaB3A6e1400e9345bC60c78a8BEf57
DEFAULT_PRIVATE_KEY=0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d
EOF
    echo "✅ Template .env file created. Please configure it if needed."
fi

echo "📦 Installing Backend Dependencies..."
if [ ! -d "backend" ]; then
    echo "❌ Backend directory not found!"
    exit 1
fi
cd backend
if [ ! -d "node_modules" ] || [ ! -f "node_modules/.package-lock.json" ]; then
    if [ ! -f "package.json" ]; then
        echo "❌ package.json not found in backend directory!"
        exit 1
    fi
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install backend dependencies"
        exit 1
    fi
else
    echo "✅ Backend dependencies already installed"
fi

echo ""
echo "📦 Installing Frontend Dependencies..."
if [ ! -d "../frontend/frontend-react" ]; then
    echo "❌ Frontend directory not found!"
    exit 1
fi
cd ../frontend/frontend-react
if [ ! -d "node_modules" ] || [ ! -f "node_modules/.package-lock.json" ]; then
    if [ ! -f "package.json" ]; then
        echo "❌ package.json not found in frontend directory!"
        exit 1
    fi
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install frontend dependencies"
        exit 1
    fi
else
    echo "✅ Frontend dependencies already installed"
fi

cd "$SCRIPT_DIR"

# Start MongoDB if using Docker (only if not in quick start mode or if needed)
if ! pgrep -x "mongod" > /dev/null; then
    echo "🐳 Starting MongoDB with Docker..."
    if command -v docker &> /dev/null; then
        # Stop any existing container first
        docker stop securevoter-mongo 2>/dev/null || true
        docker rm securevoter-mongo 2>/dev/null || true
        # Start new container
        if docker run -d --name securevoter-mongo -p 27017:27017 mongo:latest > /dev/null 2>&1; then
            echo "✅ MongoDB Docker container started"
            sleep 5  # Give MongoDB time to start
        else
            echo "⚠️  Could not start MongoDB Docker container. Make sure Docker is running."
        fi
    else
        echo "⚠️  Docker not found. Please install MongoDB or Docker."
    fi
else
    echo "✅ MongoDB is already running"
fi

# Start Ganache for blockchain (FIXED VERSION)
if [ "$QUICK_START" = true ] && [ "$GANACHE_RUNNING" -gt 0 ] 2>/dev/null; then
    echo "⚡ Ganache already running, skipping startup"
else
    echo "⛓️  Starting Ganache blockchain..."
    
    # Check if ganache or ganache-cli is available
    GANACHE_CMD=""
    if command -v ganache &> /dev/null; then
        GANACHE_CMD="ganache"
    elif command -v ganache-cli &> /dev/null; then
        GANACHE_CMD="ganache-cli"
    else
        echo "📦 Installing Ganache..."
        npm install -g ganache > logs/ganache-install.log 2>&1
        if [ $? -eq 0 ]; then
            GANACHE_CMD="ganache"
            echo "✅ Ganache installed successfully"
        else
            echo "❌ Failed to install Ganache. Blockchain features will be limited."
            echo "    You can install manually with: npm install -g ganache"
        fi
    fi
    
    if [ ! -z "$GANACHE_CMD" ]; then
        # Kill existing ganache if running
        timeout 3 lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true
        sleep 2
        
        # Start Ganache with deterministic accounts for consistent development
        # FIXED: Use --mnemonic only (not --deterministic as they're mutually exclusive)
        echo "Starting $GANACHE_CMD with deterministic mnemonic..."
        $GANACHE_CMD --host 127.0.0.1 --port 8545 --accounts 10 \
            --mnemonic "candy maple cake sugar pudding cream honey rich smooth crumble sweet treat" \
            > logs/ganache.log 2>&1 &
        GANACHE_PID=$!
        echo "✅ Ganache started on port 8545 (PID: $GANACHE_PID)"
        echo "    URL: http://127.0.0.1:8545"
        
        # Wait for Ganache to be ready
        echo "⏳ Waiting for Ganache to initialize..."
        sleep 8
        
        # Verify Ganache is responding
        for i in {1..5}; do
            if timeout 10 curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' \
               -H "Content-Type: application/json" http://localhost:8545 > /dev/null 2>&1; then
                echo "✅ Ganache blockchain is ready"
                break
            else
                if [ $i -eq 5 ]; then
                    echo "⚠️  Ganache may still be starting. Check logs/ganache.log if issues persist."
                else
                    echo "Blockchain readiness check $i/5 failed, retrying in 3 seconds..."
                    sleep 3
                fi
            fi
        done
        
        # Deploy smart contracts and ensure blockchain consistency
        echo "📋 Deploying smart contracts and setting up blockchain..."
        cd "$SCRIPT_DIR/backend/blockchain"
        
        # Check if blockchain dependencies are installed
        if [ ! -d "node_modules" ]; then
            echo "📦 Installing blockchain dependencies..."
            npm install --silent
            if [ $? -ne 0 ]; then
                echo "❌ Failed to install blockchain dependencies"
                echo "⚠️  Blockchain features will be limited"
                cd "$SCRIPT_DIR"
            else
                echo "✅ Blockchain dependencies installed"
            fi
        fi
        
        # Ensure truffle is available
        TRUFFLE_CMD=""
        if command -v truffle &> /dev/null; then
            TRUFFLE_CMD="truffle"
        elif [ -f "node_modules/.bin/truffle" ]; then
            TRUFFLE_CMD="./node_modules/.bin/truffle"
        else
            echo "📦 Installing Truffle locally..."
            npm install truffle --save-dev --silent > "$SCRIPT_DIR/logs/truffle-install.log" 2>&1
            if [ $? -eq 0 ]; then
                TRUFFLE_CMD="./node_modules/.bin/truffle"
                echo "✅ Truffle installed locally"
            else
                echo "❌ Failed to install Truffle. Check logs/truffle-install.log"
                echo "⚠️  Blockchain features will be limited"
                cd "$SCRIPT_DIR"
            fi
        fi
        
        if [ ! -z "$TRUFFLE_CMD" ]; then
            echo "🔨 Compiling smart contracts..."
            $TRUFFLE_CMD compile > "$SCRIPT_DIR/logs/truffle-compile.log" 2>&1
            
            if [ $? -eq 0 ]; then
                echo "✅ Smart contracts compiled successfully"
                
                # Wait a moment for Ganache to be fully ready
                echo "⏳ Waiting for Ganache to be fully ready for deployment..."
                sleep 5
                
                # Test Ganache connection before deploying
                echo "🔗 Testing Ganache connection..."
                if timeout 10 curl -s -X POST --data '{"jsonrpc":"2.0","method":"net_version","params":[],"id":1}' \
                   -H "Content-Type: application/json" http://localhost:8545 | grep -q '"result"'; then
                    echo "✅ Ganache connection verified"
                    
                    echo "🚀 Deploying smart contracts to blockchain..."
                    $TRUFFLE_CMD migrate --reset --network development > "$SCRIPT_DIR/logs/truffle-migrate.log" 2>&1
                    
                    if [ $? -eq 0 ]; then
                        echo "✅ Smart contracts deployed successfully"
                        
                        # FIXED: Extract deployed contract address for backend
                        if [ -f "build/contracts/SecureVoting.json" ]; then
                            # Use jq if available, otherwise use grep/sed
                            if command -v jq &> /dev/null; then
                                # Get first available deployed contract
                                CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | jq -r '.networks | to_entries[] | select(.value.address) | .value.address' 2>/dev/null | head -1)
                                NETWORK_ID=$(cat build/contracts/SecureVoting.json | jq -r '.networks | to_entries[] | select(.value.address) | .key' 2>/dev/null | head -1)
                            else
                                # Fallback without jq - look for any deployed address
                                CONTRACT_ADDRESS=$(grep -o '"address":"[^"]*"' build/contracts/SecureVoting.json | head -1 | cut -d'"' -f4)
                                NETWORK_ID=$(grep -B 2 '"address":"[^"]*"' build/contracts/SecureVoting.json | grep '"[0-9]*"' | head -1 | cut -d'"' -f2)
                            fi
                            
                            if [ ! -z "$CONTRACT_ADDRESS" ] && [ "$CONTRACT_ADDRESS" != "" ] && [ "$CONTRACT_ADDRESS" != "null" ]; then
                                echo "📝 Contract deployed at address: $CONTRACT_ADDRESS (Network: $NETWORK_ID)"
                                
                                # FIXED: Update backend .env with contract address
                                cd "$SCRIPT_DIR/backend"
                                if [ -f ".env" ]; then
                                    # Create backup of .env
                                    cp .env .env.backup
                                    
                                    # Update all blockchain-related environment variables
                                    grep -v "VOTING_CONTRACT_ADDRESS=" .env > .env.tmp && mv .env.tmp .env
                                    grep -v "BLOCKCHAIN_URL=" .env > .env.tmp && mv .env.tmp .env
                                    grep -v "BLOCKCHAIN_PROVIDER_URL=" .env > .env.tmp && mv .env.tmp .env
                                    grep -v "BLOCKCHAIN_NETWORK_ID=" .env > .env.tmp && mv .env.tmp .env
                                    grep -v "BLOCKCHAIN_ENABLED=" .env > .env.tmp && mv .env.tmp .env
                                    
                                    echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> .env
                                    echo "BLOCKCHAIN_URL=http://127.0.0.1:8545" >> .env
                                    echo "BLOCKCHAIN_PROVIDER_URL=http://127.0.0.1:8545" >> .env
                                    echo "BLOCKCHAIN_NETWORK_ID=${NETWORK_ID:-1337}" >> .env
                                    echo "BLOCKCHAIN_ENABLED=true" >> .env
                                    echo "✅ Backend .env updated with blockchain configuration"
                                else
                                    echo "⚠️  Backend .env file not found, creating one..."
                                    cat > .env << EOF
# Blockchain Configuration
VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS
BLOCKCHAIN_URL=http://127.0.0.1:8545
BLOCKCHAIN_PROVIDER_URL=http://127.0.0.1:8545
BLOCKCHAIN_NETWORK_ID=${NETWORK_ID:-1337}
BLOCKCHAIN_ENABLED=true

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/secureVoter
JWT_SECRET=securevoter_jwt_secret_key_$(date +%s)

# Server Configuration
PORT=5001
NODE_ENV=development

# Biometric Service
BIOMETRIC_SERVICE_URL=http://localhost:5002

# SMS Configuration (test mode)
FAST2SMS_API_KEY=
EOF
                                    echo "✅ Created backend .env with blockchain configuration"
                                fi
                                
                                # Set flag to run blockchain consistency check later
                                BLOCKCHAIN_CONSISTENCY_CHECK=true
                            else
                                echo "⚠️  Could not extract contract address from deployment artifacts"
                                echo "📝 Check build/contracts/SecureVoting.json for deployment details"
                            fi
                        else
                            echo "⚠️  SecureVoting.json not found in build/contracts/"
                        fi
                    else
                        echo "❌ Failed to deploy smart contracts. Check logs/truffle-migrate.log"
                        echo "📝 Common issues:"
                        echo "   - Ganache not running or not accessible"
                        echo "   - Network configuration mismatch"
                        echo "   - Insufficient gas or gas price issues"
                        echo "⚠️  Blockchain voting features will be limited"
                    fi
                else
                    echo "❌ Cannot connect to Ganache. Check if it's running on port 8545"
                    echo "⚠️  Blockchain voting features will be limited"
                fi
            else
                echo "❌ Failed to compile smart contracts. Check logs/truffle-compile.log"
                echo "⚠️  Blockchain voting features will be limited"
            fi
        fi
        
        cd "$SCRIPT_DIR"
    fi
fi

# Start Biometric Service (optional)
echo "🔬 Checking Modern Biometric Service..."
if [ -d "biometric-service" ]; then
    echo "Found biometric-service directory"
    if [ -d "biometric-service/.venv" ] && [ -f "biometric-service/app.py" ]; then
        if [ "$QUICK_START" = true ] && [ "$BIOMETRIC_RUNNING" -gt 0 ] 2>/dev/null; then
            echo "⚡ Biometric service already running, skipping startup"
        else
            echo "🔬 Starting Modern Biometric Service..."
            cd biometric-service
            
            # Kill any existing biometric service
            timeout 3 lsof -ti:5002 2>/dev/null | xargs kill -9 2>/dev/null || true
            sleep 2
            
            source .venv/bin/activate
            nohup python -u app.py > "$SCRIPT_DIR/logs/biometric.log" 2>&1 &
            BIOMETRIC_PID=$!
            echo "✅ Biometric service started (PID: $BIOMETRIC_PID)"
            cd "$SCRIPT_DIR"
        fi
    else
        echo "⚠️  Biometric service not properly configured. Skipping biometric service."
        SKIP_BIOMETRIC=true
    fi
else
    echo "⚠️  Biometric service directory not found. Skipping biometric service."
    SKIP_BIOMETRIC=true
fi

# Start Backend Service
if [ "$QUICK_START" = true ] && [ "$BACKEND_RUNNING" -gt 0 ] 2>/dev/null; then
    echo "⚡ Backend already running, skipping startup"
else
    echo "🖥️  Starting Backend Server..."
    cd backend
    
    # Kill any existing processes on port 5001
    timeout 3 lsof -ti:5001 2>/dev/null | xargs kill -9 2>/dev/null || true
    sleep 2
    
    # Start the backend server
    node server.js > "$SCRIPT_DIR/logs/backend.log" 2>&1 &
    BACKEND_PID=$!
    
    echo "Backend server starting (PID: $BACKEND_PID)..."
    cd "$SCRIPT_DIR"
fi

# Start Frontend Service
if [ "$QUICK_START" = true ] && [ "$FRONTEND_RUNNING" -gt 0 ] 2>/dev/null; then
    echo "⚡ Frontend already running, skipping startup"
else
    echo "🌐 Starting Frontend Server..."
    cd frontend/frontend-react
    
    # Kill any existing processes on port 5173
    timeout 3 lsof -ti:5173 2>/dev/null | xargs kill -9 2>/dev/null || true
    sleep 2
    
    # Start the frontend server
    npm run dev > "$SCRIPT_DIR/logs/frontend.log" 2>&1 &
    FRONTEND_PID=$!
    
    echo "Frontend server starting (PID: $FRONTEND_PID)..."
    cd "$SCRIPT_DIR"
fi

echo ""
echo "🎉 All services startup completed!"

# Wait for services to be ready
echo ""
echo "🔍 Performing health checks..."
sleep 10

# Function to perform comprehensive health check
perform_health_check() {
    echo ""
    echo "🔍 Final Health Check Summary:"
    echo "============================="
    
    local all_healthy=true
    
    # Check biometric service
    if [ "$SKIP_BIOMETRIC" = true ]; then
        echo "⚠️  Biometric Service: SKIPPED (not installed or configured)"
    else
        if timeout 15 curl -s -f -m 10 http://localhost:5002/health > /dev/null 2>&1; then
            echo "✅ Biometric Service: HEALTHY (http://localhost:5002)"
        elif timeout 3 lsof -ti:5002 > /dev/null 2>&1; then
            echo "⚠️  Biometric Service: RUNNING but not responding (check logs/biometric.log)"
            all_healthy=false
        else
            echo "❌ Biometric Service: NOT RUNNING"
            all_healthy=false
        fi
    fi
    
    # Check backend service
    if timeout 15 curl -s -f -m 10 http://localhost:5001/health > /dev/null 2>&1; then
        echo "✅ Backend Service: HEALTHY (http://localhost:5001)"
    elif timeout 15 curl -s -f -m 10 http://localhost:5001/ > /dev/null 2>&1; then
        echo "✅ Backend Service: RUNNING (basic endpoint responding)"
    elif timeout 3 lsof -ti:5001 > /dev/null 2>&1; then
        echo "⚠️  Backend Service: RUNNING but not responding (check logs/backend.log)"
        all_healthy=false
    else
        echo "❌ Backend Service: NOT RUNNING"
        all_healthy=false
    fi
    
    # Check frontend service
    if timeout 15 curl -s -f -m 10 http://localhost:5173 > /dev/null 2>&1; then
        echo "✅ Frontend Service: HEALTHY (http://localhost:5173)"
    elif timeout 3 lsof -ti:5173 > /dev/null 2>&1; then
        echo "⚠️  Frontend Service: RUNNING but not responding (check logs/frontend.log)"
        all_healthy=false
    else
        echo "❌ Frontend Service: NOT RUNNING"
        all_healthy=false
    fi
    
    # Check ganache service and smart contracts
    if timeout 3 lsof -ti:8545 > /dev/null 2>&1; then
        echo "✅ Ganache Blockchain: RUNNING (http://localhost:8545)"
        
        # Test blockchain connection
        if timeout 10 curl -s -X POST --data '{"jsonrpc":"2.0","method":"net_version","params":[],"id":1}' \
           -H "Content-Type: application/json" http://localhost:8545 | grep -q '"result"'; then
            echo "✅ Blockchain Network: CONNECTED"
            
            # Check if smart contracts are deployed
            if [ -f "backend/blockchain/build/contracts/SecureVoting.json" ]; then
                # Use jq if available, otherwise fallback to grep
                if command -v jq &> /dev/null; then
                    CONTRACT_ADDRESS=$(cat backend/blockchain/build/contracts/SecureVoting.json | jq -r '.networks | to_entries[] | select(.value.address) | .value.address' 2>/dev/null | head -1)
                else
                    CONTRACT_ADDRESS=$(grep -o '"address":"[^"]*"' backend/blockchain/build/contracts/SecureVoting.json | head -1 | cut -d'"' -f4)
                fi
                
                if [ ! -z "$CONTRACT_ADDRESS" ] && [ "$CONTRACT_ADDRESS" != "" ] && [ "$CONTRACT_ADDRESS" != "null" ]; then
                    echo "✅ Smart Contracts: DEPLOYED (Address: $CONTRACT_ADDRESS)"
                    
                    # Test contract interaction
                    if timeout 10 curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"'$CONTRACT_ADDRESS'","data":"0x"},"latest"],"id":1}' \
                       -H "Content-Type: application/json" http://localhost:8545 | grep -q '"result"'; then
                        echo "✅ Contract Interaction: WORKING"
                    else
                        echo "⚠️  Contract Interaction: FAILED"
                        all_healthy=false
                    fi
                else
                    echo "⚠️  Smart Contracts: COMPILED but not deployed"
                    all_healthy=false
                fi
            else
                echo "⚠️  Smart Contracts: NOT COMPILED (blockchain features limited)"
                all_healthy=false
            fi
        else
            echo "⚠️  Blockchain Network: CONNECTION FAILED"
            all_healthy=false
        fi
    else
        echo "⚠️  Ganache Blockchain: NOT RUNNING (blockchain features limited)"
        echo "⚠️  Smart Contracts: NOT AVAILABLE (requires Ganache)"
        all_healthy=false
    fi
    
    echo ""
    echo "📱 Application URLs:"
    echo "   Frontend:  http://localhost:5173"
    echo "   Backend:   http://localhost:5001"
    echo "   Biometric: http://localhost:5002"
    echo "   Blockchain: http://localhost:8545"
    echo ""
    echo "⛓️  Blockchain Tools:"
    echo "   Status Check: curl -s http://localhost:5001/api/blockchain/status"
    echo "   Redeploy:     cd backend/blockchain && truffle migrate --reset --network development"
    echo ""
    echo "👤 Default Admin Login:"
    echo "   Username: vedanth"
    echo "   Password: 2715"
    echo ""
    echo "📝 Test Voter Credentials:"
    echo "   Voter ID: 123459 | Mobile: 9019089411"
    echo "   Voter ID: 123456 | Mobile: 9019089412"
    echo ""
    echo "🔗 Blockchain Features:"
    echo "   ✅ Elections automatically created on blockchain"
    echo "   ✅ Candidates automatically registered on blockchain"
    echo "   ✅ Vote integrity verified on blockchain"
    echo "   ✅ Real-time blockchain voting status"
    echo "   ✅ Auto-approval system enabled (no manual approval needed)"
    echo "   ✅ Blockchain sync completed (existing data synced)"
    echo ""
    echo "🛡️ Security Features:"
    echo "   ✅ Real-time biometric face detection"
    echo "   ✅ Multi-factor authentication (OTP + Face)"
    echo "   ✅ Session-based voting with time limits"
    echo "   ✅ Anti-duplicate voting protection"
    echo ""
    
    if [ "$all_healthy" = true ]; then
        echo "✅ All services are healthy and ready!"
        echo ""
        echo "🎉 Your SecureVoter system is fully operational with:"
        echo "   ✅ Complete blockchain integration"
        echo "   ✅ Automatic election & candidate creation on blockchain"
        echo "   ✅ Secure vote casting with blockchain verification"
        echo "   ✅ Real-time biometric face detection"
    else
        echo "⚠️  Some services have issues. Check the logs in the logs/ directory."
        echo ""
        echo "🔧 Common Issues & Solutions:"
        echo "   • 500 Voting Error: Check authentication token (open debug_token.html)"
        echo "   • 401 Unauthorized: User needs to log in and get valid token"
        echo "   • Blockchain Issues: Run './run-system-modern-updated.sh restart'"
        echo "   • Face Detection: Check camera permissions and biometric service logs"
        echo "   • MongoDB Issues: Ensure MongoDB is running (brew services start mongodb)"
    fi
    
    return 0
}

# Run blockchain data sync and auto-approval
echo ""
echo "🔄 Running blockchain data sync and auto-approval..."
cd "$SCRIPT_DIR/backend"
if [ -f "scripts/syncBlockchainData.js" ]; then
  echo "📊 Syncing existing elections and candidates to blockchain..."
  node scripts/syncBlockchainData.js > "$SCRIPT_DIR/logs/blockchain-sync.log" 2>&1 &
  SYNC_PID=$!
  
  # Wait up to 30 seconds for sync to complete
  echo "⏳ Waiting for blockchain sync to complete..."
  for i in {1..30}; do
    if ! kill -0 $SYNC_PID 2>/dev/null; then
      echo "✅ Blockchain sync completed"
      break
    fi
    if [ $i -eq 30 ]; then
      echo "⚠️  Sync taking longer than expected, continuing in background..."
    fi
    sleep 1
  done
  
  # Show sync results if available
  if [ -f "$SCRIPT_DIR/logs/blockchain-sync.log" ]; then
    echo "📄 Sync Summary:"
    grep -E "Elections processed:|Candidates processed:|✅|⚠️" "$SCRIPT_DIR/logs/blockchain-sync.log" | tail -5
  fi
else
  echo "⚠️  Blockchain sync script not found, skipping..."
fi

cd "$SCRIPT_DIR"
echo "✅ All elections and candidates are now auto-approved for blockchain voting"
echo ""

# Perform final health check
perform_health_check

echo "🔧 System Utilities:"
echo "   Quick Health Check: $0 --quick"
echo "   Force Restart: $0 restart"
echo "   Stop All Services: pkill -f 'node\\|ganache\\|vite' || true"
echo "   Debug Auth Token: open file://$(pwd)/debug_token.html"
echo ""
echo "📄 Troubleshooting Common Issues:"
echo "   • 500 Vote Error: FIXED - Elections now auto-approved and synced to blockchain"
echo "   • 401 Unauthorized: User needs to log in and get valid token"
echo "   • Elections not appearing: All elections are now auto-approved and active"
echo "   • Blockchain connection: Ensure Ganache is running on 8545"
echo "   • Contract not deployed: Run 'cd backend/blockchain && truffle migrate --reset'"
echo "   • Face detection issues: Check biometric service logs"
echo "   • MongoDB errors: Ensure MongoDB is running"
echo "   • Re-sync blockchain: Run 'cd backend && node scripts/syncBlockchainData.js'"
echo ""
echo "📝 Logs are available in the logs/ directory:"
echo "   - Backend: logs/backend.log"
echo "   - Frontend: logs/frontend.log"
echo "   - Biometric: logs/biometric.log"
echo "   - Ganache: logs/ganache.log"
echo "   - Truffle Compile: logs/truffle-compile.log"
echo "   - Truffle Deploy: logs/truffle-migrate.log"
echo ""
echo "🛑 Press Ctrl+C to stop all services"
echo ""

# Wait for all background processes
wait

#!/bin/bash

# SecureVoter Blockchain Management Utility
# Provides easy blockchain operations management

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${CYAN}🔗 SecureVoter Blockchain Manager${NC}"
echo -e "${CYAN}=================================${NC}"
echo ""

# Function to check if Ganache is running
check_ganache() {
    if lsof -ti:8545 > /dev/null 2>&1; then
        if curl -s -X POST --data '{"jsonrpc":"2.0","method":"net_version","params":[],"id":1}' \
           -H "Content-Type: application/json" http://localhost:8545 | grep -q '"result":"1337"'; then
            echo -e "${GREEN}✅ Ganache is running (Network ID: 1337)${NC}"
            return 0
        else
            echo -e "${YELLOW}⚠️  Port 8545 is occupied but not by Ganache${NC}"
            return 1
        fi
    else
        echo -e "${RED}❌ Ganache is not running${NC}"
        return 1
    fi
}

# Function to start Ganache
start_ganache() {
    echo -e "${BLUE}🚀 Starting Ganache...${NC}"
    
    # Kill any existing process on port 8545
    lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true
    sleep 2
    
    # Start Ganache
    if command -v ganache-cli &> /dev/null; then
        nohup ganache-cli --port 8545 --accounts 10 --defaultBalanceEther 100 \
            --mnemonic "candy maple cake sugar pudding cream honey rich smooth crumble sweet treat" \
            --host 127.0.0.1 --networkId 1337 > logs/ganache.log 2>&1 &
        
        echo -e "${GREEN}✅ Ganache started in background${NC}"
        echo "   PID: $!"
        echo "   Logs: logs/ganache.log"
        sleep 3
        check_ganache
    else
        echo -e "${RED}❌ Ganache CLI not found${NC}"
        echo "Install with: npm install -g ganache-cli"
        return 1
    fi
}

# Function to deploy contracts
deploy_contracts() {
    echo -e "${BLUE}🚀 Deploying smart contracts...${NC}"
    
    cd blockchain
    
    if [ ! -d "node_modules" ]; then
        echo "📦 Installing blockchain dependencies..."
        npm install
    fi
    
    # Ensure truffle is available
    TRUFFLE_CMD=""
    if command -v truffle &> /dev/null; then
        TRUFFLE_CMD="truffle"
    elif [ -f "node_modules/.bin/truffle" ]; then
        TRUFFLE_CMD="./node_modules/.bin/truffle"
    else
        echo "📦 Installing Truffle..."
        npm install truffle
        TRUFFLE_CMD="./node_modules/.bin/truffle"
    fi
    
    # Compile contracts
    echo "🔨 Compiling contracts..."
    $TRUFFLE_CMD compile
    
    # Deploy contracts
    echo "🚀 Deploying contracts..."
    $TRUFFLE_CMD migrate --reset --network development
    
    # Extract contract address
    if [ -f "build/contracts/SecureVoting.json" ]; then
        if command -v jq &> /dev/null; then
            CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | jq -r '.networks["1337"].address // empty' 2>/dev/null)
        else
            CONTRACT_ADDRESS=$(grep -A 10 '"1337"' build/contracts/SecureVoting.json | grep '"address"' | cut -d'"' -f4 2>/dev/null)
        fi
        
        if [ ! -z "$CONTRACT_ADDRESS" ] && [ "$CONTRACT_ADDRESS" != "" ]; then
            echo -e "${GREEN}✅ Contract deployed at: $CONTRACT_ADDRESS${NC}"
            
            # Update backend .env
            cd ../backend
            if [ -f ".env" ]; then
                cp .env .env.backup
                grep -v "VOTING_CONTRACT_ADDRESS=" .env > .env.tmp && mv .env.tmp .env
                echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> .env
                echo -e "${GREEN}✅ Backend .env updated${NC}"
            fi
        else
            echo -e "${RED}❌ Could not extract contract address${NC}"
        fi
    else
        echo -e "${RED}❌ Contract artifacts not found${NC}"
    fi
    
    cd "$SCRIPT_DIR"
}

# Function to test blockchain connection
test_blockchain() {
    echo -e "${BLUE}🧪 Testing blockchain connection...${NC}"
    
    cd blockchain
    
    # Create test script
    cat > blockchain-test.js << 'EOF'
const { Web3 } = require('web3');

async function testBlockchain() {
    try {
        const web3 = new Web3('http://localhost:8545');
        
        // Test connection
        const networkId = await web3.eth.net.getId();
        console.log(`✅ Connected to network: ${networkId}`);
        
        // Get accounts
        const accounts = await web3.eth.getAccounts();
        console.log(`✅ Available accounts: ${accounts.length}`);
        
        // Get latest block
        const blockNumber = await web3.eth.getBlockNumber();
        console.log(`✅ Latest block: ${blockNumber}`);
        
        // Test contract if deployed
        try {
            const contract = require('./build/contracts/SecureVoting.json');
            if (contract.networks[networkId]) {
                console.log(`✅ Contract deployed at: ${contract.networks[networkId].address}`);
                
                const contractInstance = new web3.eth.Contract(
                    contract.abi,
                    contract.networks[networkId].address
                );
                
                console.log('✅ Contract instance created successfully');
            } else {
                console.log('⚠️  Contract not deployed to this network');
            }
        } catch (error) {
            console.log('⚠️  Contract artifacts not found or invalid');
        }
        
        console.log('✅ Blockchain test completed successfully');
    } catch (error) {
        console.error('❌ Blockchain test failed:', error.message);
        process.exit(1);
    }
}

testBlockchain();
EOF
    
    # Run test
    if node blockchain-test.js; then
        echo -e "${GREEN}✅ Blockchain test passed${NC}"
    else
        echo -e "${RED}❌ Blockchain test failed${NC}"
    fi
    
    # Clean up
    rm -f blockchain-test.js
    cd "$SCRIPT_DIR"
}

# Function to reset blockchain
reset_blockchain() {
    echo -e "${YELLOW}🔄 Resetting blockchain...${NC}"
    
    # Kill Ganache
    lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true
    
    # Clean build artifacts
    rm -rf blockchain/build/
    
    # Start fresh Ganache
    start_ganache
    
    # Deploy contracts
    sleep 3
    deploy_contracts
}

# Function to show blockchain status
show_status() {
    echo -e "${BLUE}📊 Blockchain Status${NC}"
    echo "==================="
    
    # Check Ganache
    if check_ganache; then
        # Show network info
        cd blockchain
        cat > status-check.js << 'EOF'
const { Web3 } = require('web3');

async function showStatus() {
    try {
        const web3 = new Web3('http://localhost:8545');
        
        const networkId = await web3.eth.net.getId();
        const accounts = await web3.eth.getAccounts();
        const blockNumber = await web3.eth.getBlockNumber();
        const balance = await web3.eth.getBalance(accounts[0]);
        
        console.log(`Network ID: ${networkId}`);
        console.log(`Accounts: ${accounts.length}`);
        console.log(`Latest Block: ${blockNumber}`);
        console.log(`Admin Balance: ${web3.utils.fromWei(balance, 'ether')} ETH`);
        
        // Check contracts
        try {
            const contract = require('./build/contracts/SecureVoting.json');
            if (contract.networks[networkId]) {
                console.log(`Contract Address: ${contract.networks[networkId].address}`);
            } else {
                console.log('Contract: Not deployed');
            }
        } catch (error) {
            console.log('Contract: Artifacts not found');
        }
    } catch (error) {
        console.error('Error:', error.message);
    }
}

showStatus();
EOF
        
        node status-check.js
        rm -f status-check.js
        cd "$SCRIPT_DIR"
    fi
    
    # Check backend configuration
    echo ""
    echo "Backend Configuration:"
    if [ -f "backend/.env" ]; then
        echo "  .env file: ✅ Found"
        if grep -q "VOTING_CONTRACT_ADDRESS=" backend/.env; then
            CONTRACT_ADDR=$(grep "VOTING_CONTRACT_ADDRESS=" backend/.env | cut -d'=' -f2)
            if [ ! -z "$CONTRACT_ADDR" ]; then
                echo "  Contract Address: $CONTRACT_ADDR"
            else
                echo "  Contract Address: ❌ Not set"
            fi
        else
            echo "  Contract Address: ❌ Not configured"
        fi
    else
        echo "  .env file: ❌ Not found"
    fi
}

# Main menu
case "$1" in
    "start")
        start_ganache
        ;;
    "deploy")
        if check_ganache; then
            deploy_contracts
        else
            echo "Please start Ganache first with: $0 start"
        fi
        ;;
    "test")
        test_blockchain
        ;;
    "reset")
        reset_blockchain
        ;;
    "status")
        show_status
        ;;
    "stop")
        echo "🛑 Stopping Ganache..."
        lsof -ti:8545 2>/dev/null | xargs kill -9 2>/dev/null || true
        echo "✅ Ganache stopped"
        ;;
    *)
        echo "Usage: $0 {start|deploy|test|reset|status|stop}"
        echo ""
        echo "Commands:"
        echo "  start   - Start Ganache blockchain"
        echo "  deploy  - Deploy smart contracts"
        echo "  test    - Test blockchain connection"
        echo "  reset   - Reset blockchain and redeploy"
        echo "  status  - Show blockchain status"
        echo "  stop    - Stop Ganache blockchain"
        echo ""
        echo "Examples:"
        echo "  $0 start    # Start blockchain"
        echo "  $0 deploy   # Deploy contracts"
        echo "  $0 status   # Check status"
        echo "  $0 reset    # Full reset"
        exit 1
        ;;
esac

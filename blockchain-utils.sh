#!/bin/bash

# Blockchain Utility Script for SecureVoter
# Provides easy commands for blockchain operations

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

show_help() {
    echo "🔧 SecureVoter Blockchain Utilities"
    echo "===================================="
    echo ""
    echo "Usage: $0 <command>"
    echo ""
    echo "Commands:"
    echo "  start       - Start Ganache blockchain"
    echo "  stop        - Stop Ganache blockchain"
    echo "  restart     - Restart Ganache blockchain"
    echo "  deploy      - Deploy smart contracts"
    echo "  redeploy    - Redeploy smart contracts (fresh deployment)"
    echo "  status      - Check blockchain and contract status"
    echo "  console     - Open Truffle console"
    echo "  accounts    - List Ganache accounts"
    echo "  balance     - Show account balances"
    echo "  logs        - Show Ganache logs"
    echo "  clean       - Clean blockchain build artifacts"
    echo "  help        - Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 start     # Start Ganache"
    echo "  $0 deploy    # Deploy contracts"
    echo "  $0 status    # Check status"
}

start_ganache() {
    echo "🚀 Starting Ganache blockchain..."
    
    # Check if already running
    if lsof -ti:8545 > /dev/null 2>&1; then
        echo "⚠️  Ganache is already running on port 8545"
        return 0
    fi
    
    # Create logs directory
    mkdir -p logs
    
    # Start Ganache
    ganache-cli --port 8545 --accounts 10 --defaultBalanceEther 100 \
        --mnemonic "candy maple cake sugar pudding cream honey rich smooth crumble sweet treat" \
        --host 0.0.0.0 --networkId 1337 > logs/ganache.log 2>&1 &
    
    GANACHE_PID=$!
    echo "✅ Ganache started (PID: $GANACHE_PID)"
    echo "⏳ Waiting for Ganache to initialize..."
    sleep 5
    
    # Verify it's responding
    if curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' \
       -H "Content-Type: application/json" http://localhost:8545 > /dev/null 2>&1; then
        echo "✅ Ganache is ready on http://localhost:8545"
    else
        echo "⚠️  Ganache may still be starting. Check logs/ganache.log"
    fi
}

stop_ganache() {
    echo "🛑 Stopping Ganache blockchain..."
    
    if lsof -ti:8545 > /dev/null 2>&1; then
        lsof -ti:8545 | xargs kill -9 2>/dev/null || true
        sleep 2
        echo "✅ Ganache stopped"
    else
        echo "⚠️  Ganache is not running"
    fi
}

restart_ganache() {
    echo "🔄 Restarting Ganache blockchain..."
    stop_ganache
    sleep 2
    start_ganache
}

deploy_contracts() {
    echo "🚀 Deploying smart contracts..."
    
    # Check if Ganache is running
    if ! lsof -ti:8545 > /dev/null 2>&1; then
        echo "❌ Ganache is not running. Start it first with: $0 start"
        exit 1
    fi
    
    cd blockchain
    
    # Check if truffle is available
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
    
    # Deploy contracts
    mkdir -p ../logs
    if $TRUFFLE_CMD migrate --network development > ../logs/truffle-migrate.log 2>&1; then
        echo "✅ Smart contracts deployed successfully"
        
        # Get contract address
        if [ -f "build/contracts/SecureVoting.json" ]; then
            CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | grep -o '"address":"[^"]*"' | head -1 | cut -d'"' -f4 2>/dev/null)
            if [ ! -z "$CONTRACT_ADDRESS" ]; then
                echo "📝 Contract deployed at: $CONTRACT_ADDRESS"
                
                # Update backend .env
                cd "$SCRIPT_DIR"
                if [ -f "backend/.env" ]; then
                    grep -v "VOTING_CONTRACT_ADDRESS=" backend/.env > backend/.env.tmp && mv backend/.env.tmp backend/.env
                    echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> backend/.env
                    echo "✅ Backend configuration updated"
                fi
            fi
        fi
    else
        echo "❌ Failed to deploy contracts. Check logs/truffle-migrate.log"
        exit 1
    fi
}

redeploy_contracts() {
    echo "🔄 Redeploying smart contracts (fresh deployment)..."
    
    if ! lsof -ti:8545 > /dev/null 2>&1; then
        echo "❌ Ganache is not running. Start it first with: $0 start"
        exit 1
    fi
    
    cd blockchain
    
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
    
    # Fresh deployment
    mkdir -p ../logs
    if $TRUFFLE_CMD migrate --reset --network development > ../logs/truffle-migrate.log 2>&1; then
        echo "✅ Smart contracts redeployed successfully"
        
        # Get contract address
        if [ -f "build/contracts/SecureVoting.json" ]; then
            CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | grep -o '"address":"[^"]*"' | head -1 | cut -d'"' -f4 2>/dev/null)
            if [ ! -z "$CONTRACT_ADDRESS" ]; then
                echo "📝 Contract deployed at: $CONTRACT_ADDRESS"
                
                # Update backend .env
                cd "$SCRIPT_DIR"
                if [ -f "backend/.env" ]; then
                    grep -v "VOTING_CONTRACT_ADDRESS=" backend/.env > backend/.env.tmp && mv backend/.env.tmp backend/.env
                    echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> backend/.env
                    echo "✅ Backend configuration updated"
                fi
            fi
        fi
    else
        echo "❌ Failed to redeploy contracts. Check logs/truffle-migrate.log"
        exit 1
    fi
}

check_status() {
    ./check-blockchain-status.sh
}

open_console() {
    echo "🔧 Opening Truffle console..."
    cd blockchain
    
    if command -v truffle &> /dev/null; then
        truffle console --network development
    elif [ -f "node_modules/.bin/truffle" ]; then
        ./node_modules/.bin/truffle console --network development
    else
        echo "❌ Truffle not found. Install with: npm install truffle"
        exit 1
    fi
}

list_accounts() {
    echo "👥 Ganache Accounts:"
    
    if ! lsof -ti:8545 > /dev/null 2>&1; then
        echo "❌ Ganache is not running"
        exit 1
    fi
    
    curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' \
         -H "Content-Type: application/json" http://localhost:8545 | \
         jq -r '.result[]' 2>/dev/null || {
        echo "⚠️  Could not fetch accounts. Is Ganache running?"
        exit 1
    }
}

show_balances() {
    echo "💰 Account Balances:"
    
    if ! lsof -ti:8545 > /dev/null 2>&1; then
        echo "❌ Ganache is not running"
        exit 1
    fi
    
    # Get accounts
    ACCOUNTS=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' \
               -H "Content-Type: application/json" http://localhost:8545 | \
               jq -r '.result[]' 2>/dev/null)
    
    if [ -z "$ACCOUNTS" ]; then
        echo "⚠️  Could not fetch accounts"
        exit 1
    fi
    
    # Show balance for each account
    echo "$ACCOUNTS" | while read account; do
        BALANCE_HEX=$(curl -s -X POST --data "{\"jsonrpc\":\"2.0\",\"method\":\"eth_getBalance\",\"params\":[\"$account\",\"latest\"],\"id\":1}" \
                      -H "Content-Type: application/json" http://localhost:8545 | \
                      jq -r '.result' 2>/dev/null)
        
        if [ ! -z "$BALANCE_HEX" ] && [ "$BALANCE_HEX" != "null" ]; then
            # Convert hex to decimal and then to ETH (very basic conversion)
            BALANCE_WEI=$(python3 -c "print(int('$BALANCE_HEX', 16))" 2>/dev/null || echo "0")
            BALANCE_ETH=$(python3 -c "print($BALANCE_WEI / 1e18)" 2>/dev/null || echo "0")
            echo "  $account: $BALANCE_ETH ETH"
        fi
    done
}

show_logs() {
    echo "📝 Ganache Logs:"
    if [ -f "logs/ganache.log" ]; then
        tail -50 logs/ganache.log
    else
        echo "⚠️  No Ganache logs found"
    fi
}

clean_build() {
    echo "🧹 Cleaning blockchain build artifacts..."
    if [ -d "blockchain/build" ]; then
        rm -rf blockchain/build
        echo "✅ Build artifacts cleaned"
    else
        echo "⚠️  No build artifacts to clean"
    fi
}

# Main command handler
case "$1" in
    start)
        start_ganache
        ;;
    stop)
        stop_ganache
        ;;
    restart)
        restart_ganache
        ;;
    deploy)
        deploy_contracts
        ;;
    redeploy)
        redeploy_contracts
        ;;
    status)
        check_status
        ;;
    console)
        open_console
        ;;
    accounts)
        list_accounts
        ;;
    balance|balances)
        show_balances
        ;;
    logs)
        show_logs
        ;;
    clean)
        clean_build
        ;;
    help|--help|-h|"")
        show_help
        ;;
    *)
        echo "❌ Unknown command: $1"
        echo ""
        show_help
        exit 1
        ;;
esac

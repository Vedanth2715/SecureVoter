#!/bin/bash

# Blockchain Status Check Script for SecureVoter
# This script checks the blockchain status, compiles, and deploys contracts if needed

set -e

# Get the script's directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "⛓️  SecureVoter Blockchain Status Check"
echo "======================================="

# Check if Ganache is running
echo "🔍 Checking Ganache blockchain..."
if lsof -ti:8545 > /dev/null 2>&1; then
    echo "✅ Ganache is running on port 8545"
    
    # Test if Ganache is responding
    if curl -s -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' \
       -H "Content-Type: application/json" http://localhost:8545 > /dev/null 2>&1; then
        echo "✅ Ganache is responding to RPC calls"
    else
        echo "❌ Ganache is running but not responding properly"
        exit 1
    fi
else
    echo "❌ Ganache is not running"
    echo "💡 Start Ganache first:"
    echo "   ganache-cli --port 8545 --accounts 10 --defaultBalanceEther 100 \\"
    echo "       --deterministic --mnemonic \"candy maple cake sugar pudding cream honey rich smooth crumble sweet treat\" \\"
    echo "       --host 0.0.0.0 --networkId 1337"
    exit 1
fi

# Check blockchain directory
echo ""
echo "📂 Checking blockchain directory..."
if [ -d "blockchain" ]; then
    echo "✅ Blockchain directory found"
    cd blockchain
    
    # Check if dependencies are installed
    if [ -d "node_modules" ]; then
        echo "✅ Blockchain dependencies installed"
    else
        echo "📦 Installing blockchain dependencies..."
        npm install
        if [ $? -eq 0 ]; then
            echo "✅ Dependencies installed successfully"
        else
            echo "❌ Failed to install dependencies"
            exit 1
        fi
    fi
    
    # Check if truffle is available
    echo ""
    echo "🔧 Checking Truffle..."
    TRUFFLE_CMD=""
    if command -v truffle &> /dev/null; then
        TRUFFLE_CMD="truffle"
        echo "✅ Truffle found globally"
    elif [ -f "node_modules/.bin/truffle" ]; then
        TRUFFLE_CMD="./node_modules/.bin/truffle"
        echo "✅ Truffle found locally"
    else
        echo "📦 Installing Truffle locally..."
        npm install truffle
        if [ $? -eq 0 ] && [ -f "node_modules/.bin/truffle" ]; then
            TRUFFLE_CMD="./node_modules/.bin/truffle"
            echo "✅ Truffle installed successfully"
        else
            echo "❌ Failed to install Truffle"
            exit 1
        fi
    fi
    
    # Check smart contracts
    echo ""
    echo "📋 Checking smart contracts..."
    if [ -f "contracts/SecureVoting.sol" ]; then
        echo "✅ SecureVoting.sol contract found"
        
        # Compile contracts
        echo "🔨 Compiling smart contracts..."
        if $TRUFFLE_CMD compile > ../logs/truffle-compile.log 2>&1; then
            echo "✅ Smart contracts compiled successfully"
            
            # Check if contracts are deployed
            if [ -f "build/contracts/SecureVoting.json" ]; then
                CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | grep -o '"address":"[^"]*"' | head -1 | cut -d'"' -f4 2>/dev/null)
                
                if [ ! -z "$CONTRACT_ADDRESS" ] && [ "$CONTRACT_ADDRESS" != "" ]; then
                    echo "✅ Smart contracts already deployed at: $CONTRACT_ADDRESS"
                    
                    # Verify contract on blockchain
                    echo "🔍 Verifying contract deployment..."
                    if curl -s -X POST --data "{\"jsonrpc\":\"2.0\",\"method\":\"eth_getCode\",\"params\":[\"$CONTRACT_ADDRESS\",\"latest\"],\"id\":1}" \
                       -H "Content-Type: application/json" http://localhost:8545 | grep -q '"result":"0x[^0]'; then
                        echo "✅ Contract verified on blockchain"
                    else
                        echo "⚠️  Contract not found on blockchain, redeploying..."
                        CONTRACT_ADDRESS=""
                    fi
                fi
                
                # Deploy if not deployed or verification failed
                if [ -z "$CONTRACT_ADDRESS" ] || [ "$CONTRACT_ADDRESS" = "" ]; then
                    echo "🚀 Deploying smart contracts..."
                    if $TRUFFLE_CMD migrate --reset --network development > ../logs/truffle-migrate.log 2>&1; then
                        echo "✅ Smart contracts deployed successfully"
                        
                        # Get new contract address
                        CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | grep -o '"address":"[^"]*"' | head -1 | cut -d'"' -f4 2>/dev/null)
                        if [ ! -z "$CONTRACT_ADDRESS" ]; then
                            echo "📝 New contract address: $CONTRACT_ADDRESS"
                        fi
                    else
                        echo "❌ Failed to deploy smart contracts"
                        echo "📝 Check logs/truffle-migrate.log for details"
                        exit 1
                    fi
                fi
            else
                echo "🚀 Deploying smart contracts for the first time..."
                if $TRUFFLE_CMD migrate --network development > ../logs/truffle-migrate.log 2>&1; then
                    echo "✅ Smart contracts deployed successfully"
                    
                    # Get contract address
                    CONTRACT_ADDRESS=$(cat build/contracts/SecureVoting.json | grep -o '"address":"[^"]*"' | head -1 | cut -d'"' -f4 2>/dev/null)
                    if [ ! -z "$CONTRACT_ADDRESS" ]; then
                        echo "📝 Contract address: $CONTRACT_ADDRESS"
                    fi
                else
                    echo "❌ Failed to deploy smart contracts"
                    echo "📝 Check logs/truffle-migrate.log for details"
                    exit 1
                fi
            fi
            
            # Update backend .env file
            if [ ! -z "$CONTRACT_ADDRESS" ] && [ "$CONTRACT_ADDRESS" != "" ]; then
                echo ""
                echo "🔧 Updating backend configuration..."
                cd "$SCRIPT_DIR"
                if [ -f "backend/.env" ]; then
                    # Update or add contract address
                    if grep -q "VOTING_CONTRACT_ADDRESS=" backend/.env; then
                        # Replace existing line
                        if sed -i.bak "s/VOTING_CONTRACT_ADDRESS=.*/VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS/" backend/.env; then
                            echo "✅ Backend .env updated with contract address"
                            rm -f backend/.env.bak 2>/dev/null || true
                        else
                            # Fallback method
                            grep -v "VOTING_CONTRACT_ADDRESS=" backend/.env > backend/.env.tmp && mv backend/.env.tmp backend/.env
                            echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> backend/.env
                            echo "✅ Backend .env updated with contract address (fallback)"
                        fi
                    else
                        # Add new line
                        echo "VOTING_CONTRACT_ADDRESS=$CONTRACT_ADDRESS" >> backend/.env
                        echo "✅ Backend .env updated with contract address"
                    fi
                    
                    # Ensure other blockchain settings are present
                    if ! grep -q "BLOCKCHAIN_ENABLED=" backend/.env; then
                        echo "BLOCKCHAIN_ENABLED=true" >> backend/.env
                    fi
                    if ! grep -q "BLOCKCHAIN_NETWORK_ID=" backend/.env; then
                        echo "BLOCKCHAIN_NETWORK_ID=1337" >> backend/.env
                    fi
                    
                else
                    echo "⚠️  Backend .env file not found"
                fi
            fi
        else
            echo "❌ Failed to compile smart contracts"
            echo "📝 Check logs/truffle-compile.log for details"
            exit 1
        fi
    else
        echo "❌ SecureVoting.sol contract not found"
        exit 1
    fi
else
    echo "❌ Blockchain directory not found"
    exit 1
fi

echo ""
echo "🎉 Blockchain Status Summary"
echo "==========================="
echo "✅ Ganache: Running on port 8545"
echo "✅ Smart Contracts: Compiled and deployed"
if [ ! -z "$CONTRACT_ADDRESS" ]; then
    echo "📝 Contract Address: $CONTRACT_ADDRESS"
fi
echo "✅ Backend Configuration: Updated"
echo ""
echo "🔗 Blockchain RPC: http://localhost:8545"
echo "🔗 Network ID: 1337"
echo ""
echo "✅ Blockchain is ready for SecureVoter!"

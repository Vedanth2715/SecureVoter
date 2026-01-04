#!/bin/bash

# Backend Restart Script with Comprehensive Fixes
# This script ensures the backend starts properly with all fixes applied

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🔄 Restarting SecureVoter Backend with Fixes..."
echo "============================================="

# Kill existing backend processes
echo "🛑 Stopping existing backend processes..."
pkill -f "node server.js" 2>/dev/null || true
pkill -f "nodemon server.js" 2>/dev/null || true
lsof -ti:5001 2>/dev/null | xargs kill -9 2>/dev/null || true
sleep 3

# Ensure .env is properly configured
echo "⚙️  Checking backend configuration..."
cd backend

if [ ! -f ".env" ]; then
    echo "❌ .env file not found, creating..."
    cp .env.example .env 2>/dev/null || echo "No .env.example found"
fi

# Update .env with correct blockchain URL
echo "🔗 Updating blockchain configuration..."
if [ -f ".env" ]; then
    # Remove old blockchain config and add new one
    grep -v "BLOCKCHAIN_" .env > .env.tmp 2>/dev/null || touch .env.tmp
    cat >> .env.tmp << EOF

# Blockchain Configuration (Updated)
BLOCKCHAIN_URL=http://127.0.0.1:8545
BLOCKCHAIN_PROVIDER_URL=http://127.0.0.1:8545
BLOCKCHAIN_ENABLED=true
BLOCKCHAIN_NETWORK_ID=1337
EOF
    mv .env.tmp .env
    echo "✅ Blockchain configuration updated"
fi

# Check if MongoDB is running
echo "🍃 Checking MongoDB..."
if ! pgrep -x "mongod" > /dev/null; then
    echo "⚠️  MongoDB not running locally, attempting to start with Docker..."
    if command -v docker > /dev/null; then
        docker stop securevoter-mongo 2>/dev/null || true
        docker rm securevoter-mongo 2>/dev/null || true
        docker run -d --name securevoter-mongo -p 27017:27017 mongo:latest
        sleep 5
    fi
fi

# Check if Ganache is running
echo "⛓️  Checking Ganache blockchain..."
if ! lsof -ti:8545 > /dev/null; then
    echo "⚠️  Ganache not running. Please start it manually or run ./run-system-modern.sh"
    echo "   Command: ganache-cli --port 8545 --networkId 1337"
fi

# Install dependencies if needed
echo "📦 Checking dependencies..."
if [ ! -d "node_modules" ] || [ ! -f "node_modules/.package-lock.json" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Test blockchain connection
echo "🔗 Testing blockchain connection..."
if node check-blockchain-connection.js; then
    echo "✅ Blockchain connection successful"
else
    echo "⚠️  Blockchain connection failed - continuing anyway"
fi

# Start backend with detailed logging
echo "🚀 Starting backend server..."
echo "📝 Logs will be available in: $SCRIPT_DIR/backend/backend.log"

# Start the backend
npm run dev > "$SCRIPT_DIR/backend/backend.log" 2>&1 &
BACKEND_PID=$!

echo "🆔 Backend started with PID: $BACKEND_PID"

# Wait and check if backend started successfully
echo "⏳ Waiting for backend to initialize..."
sleep 8

# Health check
for i in {1..5}; do
    if curl -s -f http://localhost:5001/health > /dev/null 2>&1; then
        echo "✅ Backend is healthy and responding!"
        echo "🌐 Backend URL: http://localhost:5001"
        echo "📊 Health Check: http://localhost:5001/health"
        
        # Show recent logs
        echo ""
        echo "📝 Recent backend logs:"
        tail -20 "$SCRIPT_DIR/backend/backend.log"
        
        echo ""
        echo "🎉 Backend restart completed successfully!"
        echo "💡 To view real-time logs: tail -f $SCRIPT_DIR/backend/backend.log"
        
        exit 0
    else
        echo "Health check attempt $i/5 failed, retrying in 5 seconds..."
        sleep 5
    fi
done

echo "❌ Backend failed to start properly"
echo "📝 Check logs for details:"
tail -50 "$SCRIPT_DIR/backend/backend.log"
exit 1

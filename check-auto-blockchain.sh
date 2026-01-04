#!/bin/bash

# Quick Check: Automatic Blockchain Integration Status
# This script verifies if automatic blockchain ID assignment is working

echo "🔗 SecureVoter Automatic Blockchain Integration Check"
echo "=================================================="

cd "$(dirname "$0")"

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if Ganache is running
echo "🔍 Checking Ganache blockchain..."
if curl -s -X POST -H "Content-Type: application/json" \
    --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
    http://localhost:7545 | grep -q "result"; then
    echo -e "⛓️  Ganache: ${GREEN}✅ Running${NC}"
else
    echo -e "⛓️  Ganache: ${RED}❌ Not running${NC}"
    echo "   Start with: ganache --port 7545"
    echo ""
fi

# Check MongoDB
echo "🔍 Checking MongoDB connection..."
cd backend
if node -e "
const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter')
.then(() => { console.log('✅ MongoDB connected'); process.exit(0); })
.catch(() => { console.log('❌ MongoDB failed'); process.exit(1); });
" 2>/dev/null; then
    echo -e "📊 MongoDB: ${GREEN}✅ Connected${NC}"
else
    echo -e "📊 MongoDB: ${RED}❌ Not connected${NC}"
fi

# Check if test script exists
echo "🔍 Checking auto-integration test script..."
if [ -f "scripts/testAutoBlockchainIntegration.js" ]; then
    echo -e "📜 Test Script: ${GREEN}✅ Available${NC}"
    
    # Run the integration test
    echo ""
    echo "🧪 Running automatic blockchain integration test..."
    echo "=================================================="
    
    if node scripts/testAutoBlockchainIntegration.js 2>/dev/null | tee /tmp/integration_test.log | grep -q "SUCCESS ✅"; then
        echo ""
        echo -e "${GREEN}🎉 AUTOMATIC BLOCKCHAIN INTEGRATION IS WORKING!${NC}"
        echo "✅ New elections automatically get blockchain IDs"
        echo "✅ New approved candidates automatically get blockchain IDs"
        echo "✅ System is ready for seamless blockchain voting"
    else
        echo ""
        echo -e "${YELLOW}⚠️  AUTOMATIC INTEGRATION NEEDS ATTENTION${NC}"
        echo "❓ Check the test output above for details"
        echo "💡 The system will still work but may need manual blockchain setup"
    fi
else
    echo -e "📜 Test Script: ${RED}❌ Not found${NC}"
    echo "💡 Run the test creation script to set up integration testing"
fi

cd ..

echo ""
echo "📋 Summary:"
echo "=========="
echo "• Ganache blockchain should be running on port 7545"
echo "• MongoDB should be accessible"  
echo "• Auto-integration ensures new elections/candidates get blockchain IDs"
echo "• This prevents voting errors due to missing blockchain references"
echo ""
echo "🔧 Troubleshooting:"
echo "=================="
echo "• Start Ganache: ganache --port 7545"
echo "• Start MongoDB: mongod (or systemctl start mongod)"
echo "• Deploy contracts: cd blockchain && truffle migrate --reset"
echo "• Full system start: ./fix-system-modern.sh"
echo ""

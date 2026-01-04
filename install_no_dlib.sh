#!/bin/bash

# Installation script for SecureVoter Modern Biometric Service
# This script sets up the biometric service without dlib dependency

echo "🔬 SecureVoter Modern Biometric Service Installer"
echo "================================================"
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 is not installed. Please install Python3 first."
    exit 1
fi

# Check if we're in the right directory
if [ ! -d "biometric-service" ]; then
    echo "❌ biometric-service directory not found. Please run this script from the project root."
    exit 1
fi

cd biometric-service

echo "🐍 Creating Python virtual environment..."
python3 -m venv .venv

if [ $? -ne 0 ]; then
    echo "❌ Failed to create virtual environment"
    exit 1
fi

echo "✅ Virtual environment created"

echo ""
echo "🔧 Activating virtual environment..."
source .venv/bin/activate

echo ""
echo "📦 Upgrading pip..."
pip install --upgrade pip

echo ""
echo "📦 Installing Python dependencies..."
pip install -r requirements-new.txt

if [ $? -ne 0 ]; then
    echo "❌ Failed to install Python dependencies"
    echo "🔧 Trying to install dependencies individually..."
    
    # Try installing core dependencies first
    pip install flask flask-cors flask-limiter numpy opencv-python
    pip install mediapipe scikit-learn Pillow requests psutil
    
    # Try installing ML libraries
    echo "📦 Installing ML libraries (this may take a while)..."
    pip install insightface onnxruntime albumentations
    
    # Try PyTorch (CPU version for compatibility)
    echo "📦 Installing PyTorch (CPU version)..."
    pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
    
    # Try FaceNet
    pip install facenet-pytorch
    
    echo "⚠️  Some dependencies may have failed to install. The service will work with core dependencies."
fi

echo ""
echo "✅ Modern Biometric Service installation completed!"
echo ""
echo "🚀 You can now run the system with:"
echo "   bash run-system-modern.sh"
echo ""
echo "📝 Note: The service uses modern face recognition without dlib"
echo "   Dependencies installed in biometric-service/.venv"

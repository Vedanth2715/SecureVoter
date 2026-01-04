#!/bin/bash

# Simple wrapper to ensure run-system-modern.sh runs with bash
# This avoids zsh compatibility issues

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🚀 Starting SecureVoter with bash for full compatibility..."
echo ""

# Run the main script with bash
exec bash "$SCRIPT_DIR/run-system-modern.sh" "$@"

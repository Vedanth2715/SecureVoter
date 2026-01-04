/**
 * Browser Console Script for Multi-Face Detection Testing
 * 
 * INSTRUCTIONS:
 * 1. Open the SecureVoter voting page
 * 2. Open browser developer console (F12)
 * 3. Copy and paste this entire script into the console
 * 4. When you have 2+ people in the camera view, run: triggerMultiFaceTest()
 */

console.log('🧪 Multi-Face Detection Test Script Loaded');
console.log('========================================');

// Global function to trigger multi-face detection
window.triggerMultiFaceTest = function() {
    console.log('🚨 MANUALLY TRIGGERING MULTI-FACE DETECTION');
    console.log('This will simulate detecting multiple faces on the next detection cycle');
    
    // Method 1: Use localStorage trigger
    localStorage.setItem('triggerMultiFace', 'true');
    
    // Method 2: Use window trigger (immediate)
    if (window.faceDetectionTriggers) {
        window.faceDetectionTriggers.multiface = true;
    } else {
        window.faceDetectionTriggers = { multiface: true, noface: false };
    }
    
    console.log('✅ Multi-face trigger activated!');
    console.log('⏱️ Detection will trigger within 2-5 seconds');
    console.log('👀 Watch for termination messages in console');
    
    return 'Multi-face detection trigger activated - watch for termination!';
};

// Function to check detection status
window.checkDetectionStatus = function() {
    if (window.faceDetectionService) {
        const status = window.faceDetectionService.getStatus();
        console.log('Current Detection Status:', status);
        return status;
    } else if (window.faceDetectionDebug) {
        const status = window.faceDetectionDebug.getStatus();
        console.log('Current Detection Status:', status);
        return status;
    } else {
        console.log('Face detection service not available');
        return null;
    }
};

// Function to reset all triggers
window.resetTriggers = function() {
    localStorage.removeItem('triggerMultiFace');
    localStorage.removeItem('triggerNoFace');
    localStorage.removeItem('testMultiFace');
    
    if (window.faceDetectionTriggers) {
        window.faceDetectionTriggers = { multiface: false, noface: false };
    }
    
    console.log('🧹 All triggers reset');
    return 'All triggers reset';
};

// Function to enable continuous testing mode
window.enableTestingMode = function() {
    localStorage.setItem('testMultiFace', 'true');
    console.log('⚡ Continuous testing mode enabled');
    console.log('Multi-face detection will automatically trigger every ~50 seconds');
    return 'Continuous testing mode enabled';
};

// Function to simulate immediate multi-face detection (if debug available)
window.simulateImmediate = function() {
    if (window.faceDetectionDebug && window.faceDetectionDebug.simulateMultipleFaces) {
        console.log('🚨 IMMEDIATE SIMULATION');
        return window.faceDetectionDebug.simulateMultipleFaces();
    } else {
        console.log('Debug mode not available, using trigger method');
        return window.triggerMultiFaceTest();
    }
};

console.log('');
console.log('📋 Available Commands:');
console.log('  triggerMultiFaceTest()    - Trigger multi-face detection on next cycle');
console.log('  checkDetectionStatus()    - Check current face detection status');
console.log('  resetTriggers()          - Reset all testing triggers');
console.log('  enableTestingMode()      - Enable automatic testing every ~50s');
console.log('  simulateImmediate()      - Immediate multi-face simulation');
console.log('');
console.log('🎯 QUICK TEST:');
console.log('  1. Make sure 2+ people are in camera view');
console.log('  2. Run: triggerMultiFaceTest()');
console.log('  3. Watch console for termination messages');
console.log('  4. Session should terminate and redirect to home page');

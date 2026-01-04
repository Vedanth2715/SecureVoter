#!/usr/bin/env node

/**
 * Direct Fix for Voting Lockout Issue
 * This script will help diagnose and fix the "temporarily blocked for 91 minutes" issue
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 Diagnosing voting lockout issue...\n');

// Check if this is being run from the browser console
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    // Browser environment - direct fix
    console.log('🌐 Running in browser environment');
    
    // Clear all voting-related localStorage items
    const keysToCheck = [
        'vote_lockout_data',
        'voting_status',
        'temp_vote_lock'
    ];
    
    console.log('🧹 Clearing localStorage items:');
    
    keysToCheck.forEach(key => {
        if (localStorage.getItem(key)) {
            console.log(`   - Removing: ${key}`);
            localStorage.removeItem(key);
        }
    });
    
    // Clear all keys that contain user-specific lockout data
    const allKeys = Object.keys(localStorage);
    const lockoutKeys = allKeys.filter(key => 
        key.includes('temp_vote_lock_') || 
        key.includes('voting_session_') ||
        key.includes('vote_lockout')
    );
    
    lockoutKeys.forEach(key => {
        console.log(`   - Removing: ${key}`);
        localStorage.removeItem(key);
    });
    
    console.log('\n✅ All lockout data cleared!');
    console.log('📝 Next steps:');
    console.log('   1. Refresh the page');
    console.log('   2. Try voting again');
    
} else {
    // Node.js environment - provide instructions
    console.log('📋 Instructions to fix the voting lockout:');
    console.log('\n1. Open your browser and go to the voting dashboard');
    console.log('2. Open Developer Tools (Press F12)');
    console.log('3. Go to the Console tab');
    console.log('4. Copy and paste the following code:\n');
    
    console.log('```javascript');
    console.log('// Clear all voting lockouts');
    console.log('const keysToRemove = [];');
    console.log('Object.keys(localStorage).forEach(key => {');
    console.log('  if (key.includes("vote_lockout") || key.includes("temp_vote_lock") || key.includes("voting_session")) {');
    console.log('    keysToRemove.push(key);');
    console.log('  }');
    console.log('});');
    console.log('keysToRemove.forEach(key => {');
    console.log('  console.log("Removing:", key);');
    console.log('  localStorage.removeItem(key);');
    console.log('});');
    console.log('console.log("✅ Cleared", keysToRemove.length, "lockout entries");');
    console.log('console.log("🔄 Now refresh the page and try voting again");');
    console.log('```\n');
    
    console.log('5. Press Enter to run the code');
    console.log('6. Refresh the page');
    console.log('7. Try voting again\n');
}

// If running as a Node.js script, also provide the direct localStorage clearing code
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        clearVotingLockouts: function() {
            if (typeof localStorage !== 'undefined') {
                const keysToRemove = [];
                Object.keys(localStorage).forEach(key => {
                    if (key.includes('vote_lockout') || key.includes('temp_vote_lock') || key.includes('voting_session')) {
                        keysToRemove.push(key);
                    }
                });
                keysToRemove.forEach(key => localStorage.removeItem(key));
                return { cleared: keysToRemove.length, keys: keysToRemove };
            }
            return { error: 'localStorage not available' };
        }
    };
}

console.log('🎯 Root Cause: The "temporarily blocked for 91 minutes" message is coming from');
console.log('   the frontend voteLockoutService.js file, specifically line 101:');
console.log('   message: `Voting is temporarily locked due to security violations. Try again in ${remainingTime} minutes.`');
console.log('\n🔧 The lockout data is stored in browser localStorage under keys like:');
console.log('   - temp_vote_lock_[userId]');
console.log('   - vote_lockout_data');
console.log('   - voting_session_[userId]_[electionId]');
console.log('\n💡 Clearing these keys will immediately resolve the issue.');

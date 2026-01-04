/**
 * Clear Vote Lockouts - Development Tool
 * Run this script in your browser's console to clear voting lockouts
 */

function clearVoteLockouts() {
    console.log('🔧 Clearing vote lockouts...\n');
    
    const keysToRemove = [];
    const allKeys = Object.keys(localStorage);
    
    // Find all lockout-related keys
    const lockoutPatterns = [
        'vote_lockout',
        'temp_vote_lock', 
        'voting_session',
        'voting_status'
    ];
    
    allKeys.forEach(key => {
        if (lockoutPatterns.some(pattern => key.includes(pattern))) {
            keysToRemove.push(key);
        }
    });
    
    // Remove the keys
    keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        console.log(`   ✅ Removed: ${key}`);
    });
    
    // Also clear any temporary lockouts in voteLockoutService
    if (window.voteLockoutService || window.VoteLockoutService) {
        try {
            const service = window.voteLockoutService || window.VoteLockoutService;
            if (service && typeof service.clearAllLockouts === 'function') {
                service.clearAllLockouts();
                console.log('   ✅ Cleared vote lockout service data');
            }
        } catch (error) {
            console.log('   ℹ️ Vote lockout service not accessible');
        }
    }
    
    // Clear session storage too
    const sessionKeysToRemove = [];
    const allSessionKeys = Object.keys(sessionStorage);
    
    allSessionKeys.forEach(key => {
        if (lockoutPatterns.some(pattern => key.includes(pattern))) {
            sessionKeysToRemove.push(key);
        }
    });
    
    sessionKeysToRemove.forEach(key => {
        sessionStorage.removeItem(key);
        console.log(`   ✅ Removed from session: ${key}`);
    });
    
    console.log(`\n🎉 Cleared ${keysToRemove.length + sessionKeysToRemove.length} lockout entries`);
    console.log('\nNext steps:');
    console.log('1. Refresh the page');
    console.log('2. Try voting again');
    
    return {
        cleared: keysToRemove.length + sessionKeysToRemove.length,
        localStorageKeys: keysToRemove,
        sessionStorageKeys: sessionKeysToRemove
    };
}

// Also provide a function to clear backend rate limits
async function clearBackendRateLimits() {
    try {
        console.log('🔄 Clearing backend rate limits...');
        
        const response = await fetch('/api/dev/clear-rate-limits', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            console.log('✅ Backend rate limits cleared successfully!');
            console.log(result);
        } else {
            console.error('❌ Failed to clear backend rate limits:', result);
        }
        
        return result;
    } catch (error) {
        console.error('❌ Error clearing backend rate limits:', error.message);
        return { success: false, error: error.message };
    }
}

// Combined function to clear everything
async function clearEverything() {
    console.log('🚀 Clearing all lockouts and rate limits...\n');
    
    // Clear frontend
    const frontendResult = clearVoteLockouts();
    
    // Clear backend
    const backendResult = await clearBackendRateLimits();
    
    console.log('\n🎉 All done! You should now be able to vote.');
    
    return {
        frontend: frontendResult,
        backend: backendResult
    };
}

// Make functions available globally
window.clearVoteLockouts = clearVoteLockouts;
window.clearBackendRateLimits = clearBackendRateLimits;
window.clearEverything = clearEverything;

console.log('🔧 Vote Lockout Clearing Tools Loaded!');
console.log('\nAvailable functions:');
console.log('- clearVoteLockouts() - Clear frontend lockouts');
console.log('- clearBackendRateLimits() - Clear backend rate limits');
console.log('- clearEverything() - Clear both frontend and backend');
console.log('\nTo fix the "91 minutes" issue, run:');
console.log('clearEverything()');

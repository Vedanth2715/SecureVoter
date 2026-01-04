// EMERGENCY FIX FOR "TEMPORARILY BLOCKED FOR 91 MINUTES" ISSUE
// Copy and paste this entire script into your browser console and press Enter

console.log('🚨 Emergency Voting Lockout Fix - Starting...\n');

// Step 1: Clear all lockout-related localStorage items
console.log('1️⃣ Clearing localStorage lockouts...');
const keysToRemove = [];
Object.keys(localStorage).forEach(key => {
  if (key.includes('vote_lockout') || 
      key.includes('temp_vote_lock') || 
      key.includes('voting_session') ||
      key.includes('voting_status')) {
    keysToRemove.push(key);
  }
});

keysToRemove.forEach(key => {
  console.log(`   ❌ Removing: ${key}`);
  localStorage.removeItem(key);
});

// Step 2: Clear sessionStorage too
console.log('2️⃣ Clearing sessionStorage lockouts...');
const sessionKeysToRemove = [];
Object.keys(sessionStorage).forEach(key => {
  if (key.includes('vote_lockout') || 
      key.includes('temp_vote_lock') || 
      key.includes('voting_session') ||
      key.includes('voting_status')) {
    sessionKeysToRemove.push(key);
  }
});

sessionKeysToRemove.forEach(key => {
  console.log(`   ❌ Removing from session: ${key}`);
  sessionStorage.removeItem(key);
});

// Step 3: Reset the vote lockout service if it exists
console.log('3️⃣ Resetting vote lockout service...');
try {
  // Try to access the service through various possible paths
  let service = null;
  if (window.voteLockoutService) {
    service = window.voteLockoutService;
  } else if (window.VoteLockoutService) {
    service = window.VoteLockoutService;
  }
  
  if (service) {
    if (typeof service.clearAllLockouts === 'function') {
      service.clearAllLockouts();
      console.log('   ✅ Vote lockout service reset');
    }
    if (typeof service.clearTempLockout === 'function') {
      service.clearTempLockout();
      console.log('   ✅ Temporary lockouts cleared');
    }
  } else {
    console.log('   ℹ️ Vote lockout service not accessible');
  }
} catch (error) {
  console.log('   ⚠️ Could not reset service:', error.message);
}

// Step 4: Clear backend rate limits
console.log('4️⃣ Attempting to clear backend rate limits...');
fetch('/api/dev/clear-rate-limits', { 
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
})
.then(response => response.json())
.then(result => {
  if (result.success) {
    console.log('   ✅ Backend rate limits cleared');
  } else {
    console.log('   ⚠️ Backend rate limits not cleared:', result.message);
  }
})
.catch(error => {
  console.log('   ℹ️ Backend rate limit clearing not available');
});

// Step 5: Force reset any in-memory lockout state
console.log('5️⃣ Force resetting lockout state...');
try {
  // Force clear React state if we can access it
  if (window.React && window.React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED) {
    console.log('   ℹ️ React detected - state will reset on next render');
  }
} catch (error) {
  // Ignore errors
}

// Final summary
const totalCleared = keysToRemove.length + sessionKeysToRemove.length;
console.log(`\n🎉 LOCKOUT FIX COMPLETE!`);
console.log(`📊 Summary:`);
console.log(`   - Cleared ${totalCleared} storage entries`);
console.log(`   - localStorage: ${keysToRemove.length} items`);
console.log(`   - sessionStorage: ${sessionKeysToRemove.length} items`);

if (keysToRemove.length > 0) {
  console.log(`\n🔍 Removed localStorage keys:`);
  keysToRemove.forEach(key => console.log(`   - ${key}`));
}

console.log(`\n✅ NEXT STEPS:`);
console.log(`   1. Refresh this page (F5 or Ctrl+R)`);
console.log(`   2. Try clicking "Vote Now" again`);
console.log(`   3. The "91 minutes" message should be gone!`);

console.log(`\n💡 If the issue persists:`);
console.log(`   - Try opening in an incognito/private window`);
console.log(`   - Clear all browser data for this site`);
console.log(`   - Contact support with this error code: VOTE_LOCKOUT_CLEARED_${Date.now()}`);

// Return summary for verification
const summary = {
  success: true,
  totalCleared,
  localStorageCleared: keysToRemove,
  sessionStorageCleared: sessionKeysToRemove,
  timestamp: new Date().toISOString(),
  nextSteps: ['Refresh page', 'Try voting again']
};

console.log(`\n📋 Fix Summary:`, summary);

// Make the summary available for inspection
window.VOTING_FIX_SUMMARY = summary;

return summary;

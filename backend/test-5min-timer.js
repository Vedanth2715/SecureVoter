/**
 * Test script to verify the 5-minute voting session timer functionality
 */

const votingSessionService = require('./services/votingSessionService');

console.log('🧪 Testing 5-minute voting session timer functionality...\n');

// Create a test session
const testSession = votingSessionService.createSession('test-user-timer', 'test-election-timer');
console.log('✅ Created test session:', {
  sessionId: testSession.sessionId.substring(0, 16) + '...',
  expiresAt: new Date(testSession.expiresAt).toLocaleTimeString(),
  expiresIn: testSession.expiresIn + ' seconds'
});

// Function to check session status
function checkSessionStatus() {
  const validation = votingSessionService.validateSession(testSession.sessionId);
  const remainingTime = votingSessionService.getRemainingTime(testSession.sessionId);
  const stats = votingSessionService.getSessionStats();
  
  console.log(`⏰ [${new Date().toLocaleTimeString()}] Session Status:`);
  console.log(`   • Valid: ${validation.valid}`);
  console.log(`   • Message: ${validation.message}`);
  if (validation.remainingTimeFormatted) {
    console.log(`   • Remaining: ${validation.remainingTimeFormatted}`);
  }
  console.log(`   • Active sessions: ${stats.activeSessions}`);
  console.log(`   • Expired sessions: ${stats.expiredSessions}`);
  console.log('');
  
  return validation.valid;
}

// Check status immediately
checkSessionStatus();

// Check status every 30 seconds for first 2 minutes
const quickChecks = setInterval(() => {
  if (!checkSessionStatus()) {
    clearInterval(quickChecks);
    console.log('❌ Session expired during quick checks');
    process.exit(0);
  }
}, 30000); // 30 seconds

// After 2 minutes, check every minute until session expires
setTimeout(() => {
  clearInterval(quickChecks);
  console.log('🔄 Switching to slower checks (every minute)...\n');
  
  const slowChecks = setInterval(() => {
    if (!checkSessionStatus()) {
      clearInterval(slowChecks);
      console.log('✅ Session properly expired after 5 minutes!');
      console.log('🎉 5-minute timer functionality is working correctly!');
      process.exit(0);
    }
  }, 60000); // 1 minute
  
  // Safety timeout to prevent infinite running
  setTimeout(() => {
    clearInterval(slowChecks);
    console.log('⚠️  Test timed out - session should have expired by now');
    console.log('🔍 Final session check...');
    checkSessionStatus();
    process.exit(1);
  }, 4 * 60000); // 4 more minutes (6 minutes total)
  
}, 2 * 60000); // 2 minutes

console.log('⏳ Test running... Session should expire in exactly 5 minutes');
console.log('📊 Monitoring session status every 30 seconds initially, then every minute');
console.log('🛑 Press Ctrl+C to stop the test early\n');

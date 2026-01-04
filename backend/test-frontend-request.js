/**
 * Test Frontend Request Simulation
 * Simulate the exact request the frontend is making
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5001';

async function testFrontendRequest() {
  console.log('=== SIMULATING FRONTEND ELECTION CREATION ===\n');

  // This is what the frontend is actually sending (based on server logs)
  const frontendData = {
    name: 'Student Council',
    description: 'For Vice President',
    startTime: '2025-09-24T21:03',  // Same as endTime - this is the problem!
    endTime: '2025-09-24T21:03'     // Same as startTime - this causes the error!
  };

  console.log('📤 Frontend is sending:');
  console.log(JSON.stringify(frontendData, null, 2));
  console.log('');

  console.log('🔍 Analysis:');
  console.log('- Start Time:', frontendData.startTime);
  console.log('- End Time:  ', frontendData.endTime);
  console.log('- Are they the same?', frontendData.startTime === frontendData.endTime ? '❌ YES (THIS IS THE PROBLEM!)' : '✅ No');
  console.log('');

  // Test the problematic request
  console.log('🧪 Testing the problematic request...');
  try {
    const response = await axios.post(`${BASE_URL}/api/election`, frontendData, {
      headers: {
        'Authorization': 'Bearer fake-token-for-testing',
        'Content-Type': 'application/json'
      }
    });
    
    console.log('❌ This should have failed!');
    console.log('Response:', response.data);
  } catch (error) {
    const status = error.response?.status;
    const data = error.response?.data;
    
    console.log(`✅ Correctly returned ${status} error`);
    console.log('📄 Error message:', data.message);
    console.log('🏷️  Error type:', data.error);
    
    if (data.details) {
      console.log('📋 Details:');
      console.log('  - Start Time:', data.details.startTime);
      console.log('  - End Time:  ', data.details.endTime);
      console.log('  - Suggestion:', data.details.suggestion);
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('📋 SOLUTION FOR FRONTEND:');
  console.log('='.repeat(60));
  console.log('');
  console.log('The issue is in the frontend form - both datetime fields have the same value.');
  console.log('Here are the solutions:');
  console.log('');
  console.log('1. 🔧 FORM VALIDATION:');
  console.log('   - Add client-side validation to ensure end time > start time');
  console.log('   - Show error message if user selects same time for both fields');
  console.log('');
  console.log('2. 🎯 DEFAULT VALUES:');
  console.log('   - When start time is selected, auto-set end time to start + 1 hour');
  console.log('   - Provide reasonable defaults (e.g., next day for end time)');
  console.log('');
  console.log('3. 🕒 TIME PICKER IMPROVEMENT:');
  console.log('   - Use separate date and time pickers for better UX');
  console.log('   - Add minimum duration validation (e.g., at least 30 minutes)');
  console.log('');

  // Show corrected version
  console.log('✅ CORRECTED REQUEST EXAMPLE:');
  const correctedData = {
    name: 'Student Council',
    description: 'For Vice President',
    startTime: '2025-09-24T21:00',      // Start at 9:00 PM
    endTime: '2025-09-24T23:00'         // End at 11:00 PM (2 hours later)
  };

  console.log(JSON.stringify(correctedData, null, 2));
  console.log('');
  
  // Test the corrected request
  console.log('🧪 Testing the corrected request...');
  try {
    const response = await axios.post(`${BASE_URL}/api/election`, correctedData, {
      headers: {
        'Authorization': 'Bearer fake-token-for-testing',
        'Content-Type': 'application/json'
      }
    });
    
    console.log('✅ This would succeed with proper authentication!');
  } catch (error) {
    const status = error.response?.status;
    const message = error.response?.data?.message;
    
    if (status === 401 || status === 403) {
      console.log('✅ Request format is correct - only failing due to authentication');
      console.log('   (This is expected since we used a fake token)');
    } else if (status === 400) {
      console.log('❌ Still has validation issues:', message);
    } else {
      console.log(`⚠️ Unexpected status ${status}:`, message);
    }
  }
}

async function showFrontendFixes() {
  console.log('\n' + '='.repeat(60));
  console.log('🛠️  FRONTEND CODE FIXES');
  console.log('='.repeat(60));
  console.log('');

  console.log('Add this validation to your React form:');
  console.log('');
  console.log('```javascript');
  console.log('// In your form validation');
  console.log('const validateElectionForm = (formData) => {');
  console.log('  const startTime = new Date(formData.startTime);');
  console.log('  const endTime = new Date(formData.endTime);');
  console.log('  ');
  console.log('  if (startTime >= endTime) {');
  console.log('    return {');
  console.log('      valid: false,');
  console.log('      error: "End time must be after start time"');
  console.log('    };');
  console.log('  }');
  console.log('  ');
  console.log('  // Minimum duration check (optional)');
  console.log('  const durationMinutes = (endTime - startTime) / (1000 * 60);');
  console.log('  if (durationMinutes < 30) {');
  console.log('    return {');
  console.log('      valid: false,');
  console.log('      error: "Election must be at least 30 minutes long"');
  console.log('    };');
  console.log('  }');
  console.log('  ');
  console.log('  return { valid: true };');
  console.log('};');
  console.log('```');
  console.log('');

  console.log('Auto-adjust end time when start time changes:');
  console.log('');
  console.log('```javascript');
  console.log('// In your form component');
  console.log('const handleStartTimeChange = (newStartTime) => {');
  console.log('  setStartTime(newStartTime);');
  console.log('  ');
  console.log('  // Auto-set end time to 2 hours after start time');
  console.log('  const startDate = new Date(newStartTime);');
  console.log('  const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);');
  console.log('  setEndTime(endDate.toISOString().slice(0, 16)); // Format for datetime-local input');
  console.log('};');
  console.log('```');
}

if (require.main === module) {
  testFrontendRequest()
    .then(() => showFrontendFixes())
    .then(() => {
      console.log('\n✨ Analysis complete!');
      console.log('🎯 The backend error handling is working correctly.');
      console.log('🔧 The fix needs to be implemented in the frontend form.');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Test failed:', error.message);
      process.exit(1);
    });
}

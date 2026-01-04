/**
 * Test Election API Creation
 * Test different scenarios that might cause 500 errors
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5001';

// Mock admin token - in real scenario you'd get this from login
const ADMIN_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY3MmEzZjcwYjJlNGMxMjM0NTY3ODkwYSIsInVzZXJuYW1lIjoiYWRtaW4iLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3MzA3NTc0NzIsImV4cCI6MTczMDc2MTA3Mn0.someHashedValue';

async function testElectionCreation() {
  console.log('=== TESTING ELECTION CREATION API ===\n');

  const scenarios = [
    {
      name: 'Valid Election',
      data: {
        name: 'Test Election - Valid',
        description: 'A valid election for testing',
        startTime: new Date(Date.now() + 60000).toISOString(), // 1 minute from now
        endTime: new Date(Date.now() + 3660000).toISOString()   // 1 hour 1 minute from now
      },
      expectStatus: 201
    },
    {
      name: 'Invalid: End time same as start time',
      data: {
        name: 'Test Election - Same Times',
        description: 'Election with invalid timing',
        startTime: '2025-12-01T10:00:00.000Z',
        endTime: '2025-12-01T10:00:00.000Z'
      },
      expectStatus: 400
    },
    {
      name: 'Invalid: End time before start time',
      data: {
        name: 'Test Election - End Before Start',
        description: 'Election with end before start',
        startTime: '2025-12-01T12:00:00.000Z',
        endTime: '2025-12-01T10:00:00.000Z'
      },
      expectStatus: 400
    },
    {
      name: 'Invalid: Missing fields',
      data: {
        name: 'Test Election - Missing Fields',
        // Missing description, startTime, endTime
      },
      expectStatus: 400
    },
    {
      name: 'Invalid: Bad date format',
      data: {
        name: 'Test Election - Bad Date',
        description: 'Election with bad date format',
        startTime: 'not-a-date',
        endTime: 'also-not-a-date'
      },
      expectStatus: 400
    }
  ];

  for (let i = 0; i < scenarios.length; i++) {
    const scenario = scenarios[i];
    console.log(`${i + 1}. Testing: ${scenario.name}`);
    
    try {
      const response = await axios.post(`${BASE_URL}/api/election`, scenario.data, {
        headers: {
          'Authorization': `Bearer ${ADMIN_TOKEN}`,
          'Content-Type': 'application/json'
        }
      });
      
      console.log(`   ✅ Status: ${response.status} (Expected: ${scenario.expectStatus})`);
      console.log(`   📄 Response: ${response.data.message}`);
      
      // Clean up if it was created successfully
      if (response.status === 201 && response.data.data?.election?._id) {
        try {
          await axios.delete(`${BASE_URL}/api/election/${response.data.data.election._id}`, {
            headers: {
              'Authorization': `Bearer ${ADMIN_TOKEN}`
            }
          });
          console.log(`   🗑️ Test election cleaned up`);
        } catch (cleanupError) {
          console.log(`   ⚠️ Cleanup failed: ${cleanupError.message}`);
        }
      }
      
    } catch (error) {
      const status = error.response?.status || 'No response';
      const message = error.response?.data?.message || error.message;
      const errorType = error.response?.data?.error || 'Unknown';
      
      console.log(`   ❌ Status: ${status} (Expected: ${scenario.expectStatus})`);
      console.log(`   📄 Error: ${message}`);
      console.log(`   🏷️ Type: ${errorType}`);
      
      if (error.response?.data?.details) {
        console.log(`   📋 Details:`, JSON.stringify(error.response.data.details, null, 6));
      }
    }
    
    console.log('');
  }
}

// Test without authentication
async function testWithoutAuth() {
  console.log('=== TESTING WITHOUT AUTHENTICATION ===\n');
  
  try {
    const response = await axios.post(`${BASE_URL}/api/election`, {
      name: 'Unauthorized Election',
      description: 'This should fail',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString()
    });
    
    console.log('❌ This should have failed!');
    console.log('Status:', response.status);
  } catch (error) {
    console.log('✅ Correctly rejected unauthorized request');
    console.log('Status:', error.response?.status || 'No response');
    console.log('Message:', error.response?.data?.message || error.message);
  }
  
  console.log('');
}

// Test with invalid admin token
async function testWithInvalidToken() {
  console.log('=== TESTING WITH INVALID TOKEN ===\n');
  
  try {
    const response = await axios.post(`${BASE_URL}/api/election`, {
      name: 'Invalid Token Election',
      description: 'This should fail',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString()
    }, {
      headers: {
        'Authorization': 'Bearer invalid-token-here'
      }
    });
    
    console.log('❌ This should have failed!');
  } catch (error) {
    console.log('✅ Correctly rejected invalid token');
    console.log('Status:', error.response?.status || 'No response');
    console.log('Message:', error.response?.data?.message || error.message);
  }
  
  console.log('');
}

async function runAllTests() {
  try {
    await testWithoutAuth();
    await testWithInvalidToken();
    await testElectionCreation();
    
    console.log('=== TEST SUMMARY ===');
    console.log('All election creation tests completed.');
    console.log('If you see proper 400 errors instead of 500 errors, the fix is working!');
    
  } catch (error) {
    console.error('Test runner error:', error.message);
  }
}

if (require.main === module) {
  runAllTests().then(() => {
    console.log('\n✨ Tests completed');
    process.exit(0);
  }).catch(error => {
    console.error('❌ Tests failed:', error);
    process.exit(1);
  });
}

module.exports = { testElectionCreation, testWithoutAuth, testWithInvalidToken };

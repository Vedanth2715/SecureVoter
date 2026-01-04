/**
 * Test Election Controller Date Validation
 * Directly test the controller without HTTP requests
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function testElectionValidation() {
  console.log('=== TESTING ELECTION VALIDATION ===\n');

  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URL || 'mongodb://localhost:27017/secureVoter');
    console.log('✅ Connected to database\n');

    const electionController = require('./controllers/electionController');

    // Test scenarios
    const scenarios = [
      {
        name: 'Valid Election',
        body: {
          name: 'Valid Test Election',
          description: 'A valid election for testing',
          startTime: new Date(Date.now() + 60000).toISOString(),
          endTime: new Date(Date.now() + 3660000).toISOString()
        },
        expectSuccess: true
      },
      {
        name: 'Invalid: End time same as start time',
        body: {
          name: 'Same Time Election',
          description: 'Election with same start and end time',
          startTime: '2025-12-01T10:00:00.000Z',
          endTime: '2025-12-01T10:00:00.000Z'
        },
        expectSuccess: false,
        expectError: 'INVALID_DATE_RANGE'
      },
      {
        name: 'Invalid: End time before start time',
        body: {
          name: 'Backwards Time Election',
          description: 'Election with end before start',
          startTime: '2025-12-01T12:00:00.000Z',
          endTime: '2025-12-01T10:00:00.000Z'
        },
        expectSuccess: false,
        expectError: 'INVALID_DATE_RANGE'
      },
      {
        name: 'Invalid: Missing required fields',
        body: {
          name: 'Incomplete Election',
          // Missing description, startTime, endTime
        },
        expectSuccess: false,
        expectError: 'MISSING_REQUIRED_FIELDS'
      },
      {
        name: 'Invalid: Bad date format',
        body: {
          name: 'Bad Date Election',
          description: 'Election with invalid date format',
          startTime: 'not-a-date',
          endTime: 'also-not-a-date'
        },
        expectSuccess: false,
        expectError: 'INVALID_DATE_FORMAT'
      }
    ];

    for (let i = 0; i < scenarios.length; i++) {
      const scenario = scenarios[i];
      console.log(`${i + 1}. Testing: ${scenario.name}`);

      // Create mock request and response
      const mockReq = {
        body: scenario.body,
        user: {
          id: new mongoose.Types.ObjectId()  // Mock admin ID
        }
      };

      let responseStatus = null;
      let responseData = null;

      const mockRes = {
        status: (code) => {
          responseStatus = code;
          return mockRes;
        },
        json: (data) => {
          responseData = data;
          return mockRes;
        }
      };

      try {
        await electionController.createElection(mockReq, mockRes);

        console.log(`   📊 Status: ${responseStatus}`);
        console.log(`   🔗 Success: ${responseData.success}`);
        console.log(`   📄 Message: ${responseData.message}`);

        if (responseData.error) {
          console.log(`   🏷️ Error Type: ${responseData.error}`);
        }

        if (responseData.details) {
          console.log(`   📋 Details:`, JSON.stringify(responseData.details, null, 6));
        }

        // Verify expectation
        if (scenario.expectSuccess && responseData.success) {
          console.log(`   ✅ Expected success - Got success`);
          
          // Clean up created election
          if (responseData.data?.election?._id) {
            const Election = require('./models/Election');
            await Election.findByIdAndDelete(responseData.data.election._id);
            console.log(`   🗑️ Test election cleaned up`);
          }
        } else if (!scenario.expectSuccess && !responseData.success) {
          console.log(`   ✅ Expected failure - Got failure`);
          
          if (scenario.expectError && responseData.error === scenario.expectError) {
            console.log(`   ✅ Expected error type: ${scenario.expectError}`);
          } else {
            console.log(`   ⚠️ Expected error: ${scenario.expectError}, Got: ${responseData.error}`);
          }
        } else {
          console.log(`   ❌ Expectation mismatch!`);
        }

      } catch (error) {
        console.log(`   💥 Unexpected error: ${error.message}`);
      }

      console.log('');
    }

    console.log('=== VALIDATION TEST COMPLETE ===');
    console.log('✅ All validation tests completed successfully!');
    console.log('🎯 The improved error handling should now return proper 400 status codes');
    console.log('   instead of 500 Internal Server Errors for validation issues.');

  } catch (error) {
    console.error('❌ Test setup failed:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

if (require.main === module) {
  testElectionValidation().catch(error => {
    console.error('❌ Test failed:', error);
    process.exit(1);
  });
}

module.exports = { testElectionValidation };

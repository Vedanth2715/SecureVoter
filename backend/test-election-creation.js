/**
 * Test Election Creation
 * Debug the date validation issue
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function testElectionCreation() {
  try {
    console.log('=== TESTING ELECTION CREATION ===\n');
    
    // Connect to MongoDB
    const dbUrl = process.env.MONGODB_URL || 'mongodb://localhost:27017/secureVoter';
    await mongoose.connect(dbUrl);
    console.log('✅ Connected to MongoDB\n');
    
    const Election = require('./models/Election');
    
    // Test with valid dates
    const now = new Date();
    const startTime = new Date(now.getTime() + 60000); // 1 minute from now
    const endTime = new Date(startTime.getTime() + 3600000); // 1 hour after start
    
    console.log('Testing with dates:');
    console.log('Start time:', startTime.toISOString());
    console.log('End time:', endTime.toISOString());
    console.log('Start < End?', startTime < endTime);
    
    // Create a test admin ID
    const testAdminId = new mongoose.Types.ObjectId();
    
    const electionData = {
      name: 'Test Election - Date Validation',
      description: 'Testing date validation',
      startTime: startTime,
      endTime: endTime,
      createdBy: testAdminId
    };
    
    console.log('\nCreating election with data:', {
      name: electionData.name,
      startTime: electionData.startTime.toISOString(),
      endTime: electionData.endTime.toISOString(),
      timeDiff: (electionData.endTime - electionData.startTime) / 1000 / 60 + ' minutes'
    });
    
    const election = new Election(electionData);
    
    // Manually trigger validation
    await election.validate();
    console.log('✅ Validation passed');
    
    // Save to database
    await election.save();
    console.log('✅ Election saved successfully');
    console.log('Election ID:', election._id);
    console.log('Blockchain ID:', election.blockchainElectionId);
    
    // Clean up
    await Election.findByIdAndDelete(election._id);
    console.log('✅ Test election cleaned up');
    
  } catch (error) {
    console.error('❌ Error testing election creation:', error.message);
    if (error.errors) {
      console.error('Validation errors:');
      Object.keys(error.errors).forEach(key => {
        console.error(`  ${key}: ${error.errors[key].message}`);
      });
    }
  } finally {
    await mongoose.disconnect();
  }
}

// Test with different date scenarios
async function testDateScenarios() {
  try {
    await mongoose.connect(process.env.MONGODB_URL || 'mongodb://localhost:27017/secureVoter');
    
    const Election = require('./models/Election');
    const testAdminId = new mongoose.Types.ObjectId();
    
    console.log('\n=== TESTING DIFFERENT DATE SCENARIOS ===\n');
    
    const scenarios = [
      {
        name: 'Valid: Start now, End in 1 hour',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000)
      },
      {
        name: 'Invalid: End same as start',
        startTime: new Date(),
        endTime: new Date()
      },
      {
        name: 'Invalid: End before start',
        startTime: new Date(),
        endTime: new Date(Date.now() - 3600000)
      },
      {
        name: 'Valid: Start tomorrow, End day after',
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 172800000)
      }
    ];
    
    for (let i = 0; i < scenarios.length; i++) {
      const scenario = scenarios[i];
      console.log(`${i + 1}. ${scenario.name}`);
      console.log(`   Start: ${scenario.startTime.toISOString()}`);
      console.log(`   End:   ${scenario.endTime.toISOString()}`);
      
      try {
        const election = new Election({
          name: `Test Election ${i + 1}`,
          description: 'Test description',
          startTime: scenario.startTime,
          endTime: scenario.endTime,
          createdBy: testAdminId
        });
        
        await election.validate();
        console.log('   ✅ Validation passed\n');
      } catch (error) {
        console.log('   ❌ Validation failed:', error.message);
        console.log('');
      }
    }
    
  } catch (error) {
    console.error('Error in date scenario testing:', error);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  testElectionCreation()
    .then(() => testDateScenarios())
    .then(() => process.exit(0))
    .catch(error => {
      console.error('Script failed:', error);
      process.exit(1);
    });
}

module.exports = { testElectionCreation, testDateScenarios };

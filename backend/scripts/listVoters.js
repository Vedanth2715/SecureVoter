require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const Voter = require('../models/Voter');

const listVoters = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('📊 Connected to MongoDB');

    const voters = await Voter.find({}, 'name idNumber phone status faceRegistered _id').limit(20);
    
    console.log('\n📋 VOTERS IN DATABASE:');
    console.log('┌──────────────────────────────────────────────────────────────────────────────────┐');
    console.log('│ Name               │ ID Number    │ Phone        │ MongoDB ID     │ Status       │');
    console.log('├──────────────────────────────────────────────────────────────────────────────────┤');
    
    voters.forEach(voter => {
      const name = voter.name.padEnd(18).substring(0, 18);
      const idNum = (voter.idNumber || 'N/A').padEnd(12).substring(0, 12);
      const phone = voter.phone.padEnd(12).substring(0, 12);
      const mongoId = voter._id.toString().substring(0, 8) + '...';
      const status = voter.status === 'approved' ? '✅ Approved' : '⚠️ Pending';
      const face = voter.faceRegistered ? '👤' : '❌';
      
      console.log(`│ ${name} │ ${idNum} │ ${phone} │ ${mongoId.padEnd(14)} │ ${status.padEnd(12)} ${face}│`);
    });
    
    console.log('└──────────────────────────────────────────────────────────────────────────────────┘');
    
    console.log('\n🔍 TESTING INSTRUCTIONS:');
    console.log('Use any of the above combinations:');
    console.log('- Voter ID: Use "ID Number" or "MongoDB ID" or "Name"');
    console.log('- Phone: Use the exact phone number listed');
    console.log('- Face verification will work for voters with 👤 symbol');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error listing voters:', error.message);
    process.exit(1);
  }
};

listVoters();

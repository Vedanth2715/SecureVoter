// Create a test election for development purposes
const mongoose = require('mongoose');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const blockchainService = require('../blockchain/blockchainService');

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/securevoter', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('📊 Connected to MongoDB'))
.catch(err => {
  console.error('❌ MongoDB connection error:', err);
  process.exit(1);
});

// Current time
const now = new Date();

// Create a test election that starts now and ends in 1 day
const createTestElection = async () => {
  try {
    console.log('🔍 Initializing blockchain service...');
    await blockchainService.initBlockchain();
    
    // Get admin user for createdBy field
    const Admin = require('../models/Admin');
    const admin = await Admin.findOne({ role: 'super_admin' });
    if (!admin) {
      throw new Error('No admin user found. Please run seedDatabase.js first.');
    }
    
    console.log('🗳️ Creating test election...');
    
    // Create election in database
    const electionData = {
      name: 'Test Election ' + now.toISOString().slice(0, 10),
      description: 'A test election created for development purposes',
      startTime: now,
      endTime: new Date(now.getTime() + 24 * 60 * 60 * 1000), // 1 day from now
      status: 'active',
      createdBy: admin._id
    };
    
    const election = await Election.create(electionData);
    console.log(`✅ Election created with ID: ${election._id}`);
    
    // Create some candidates
    const candidatesData = [
      {
        name: 'John Doe',
        position: 'President',
        election: election._id,
        party: 'Democratic Party',
        bio: 'Experienced leader with a focus on education reform',
        image: 'https://example.com/john-doe.jpg'
      },
      {
        name: 'Jane Smith',
        position: 'President',
        election: election._id,
        party: 'Republican Party',
        bio: 'Dedicated to economic growth and job creation',
        image: 'https://example.com/jane-smith.jpg'
      }
    ];
    
    const candidates = await Candidate.create(candidatesData);
    console.log(`✅ Created ${candidates.length} candidates`);
    
    // Create election on blockchain
    console.log('🔗 Creating election on blockchain...');
    const candidateIds = candidates.map(c => c._id.toString());
    
    // Convert dates to Unix timestamps (seconds)
    const startTime = Math.floor(electionData.startTime.getTime() / 1000);
    const endTime = Math.floor(electionData.endTime.getTime() / 1000);
    
    const blockchainResult = await blockchainService.createElection(
      electionData.name,
      electionData.description,
      startTime,
      endTime
    );
    
    console.log('✅ Blockchain election created:', blockchainResult);
    
    // Update election with blockchain ID
    if (blockchainResult && blockchainResult.electionId) {
      await Election.findByIdAndUpdate(
        election._id,
        { blockchainElectionId: blockchainResult.electionId.toString() }
      );
      console.log(`✅ Election updated with blockchain ID: ${blockchainResult.electionId}`);
    }
    
    console.log('\n🎉 Test election setup complete!');
    console.log(`Election ID: ${election._id}`);
    console.log(`Election Name: ${electionData.name}`);
    console.log(`Status: ${electionData.status}`);
    console.log(`Start Date: ${electionData.startDate}`);
    console.log(`End Date: ${electionData.endDate}`);
    console.log(`Candidates: ${candidates.map(c => c.name).join(', ')}`);
    
    mongoose.connection.close();
    console.log('\nTest election created successfully. You can now vote in this election.');
    
  } catch (error) {
    console.error('❌ Error creating test election:', error);
    mongoose.connection.close();
    process.exit(1);
  }
};

createTestElection();

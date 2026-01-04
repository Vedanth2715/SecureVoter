// Create a simple test election directly in MongoDB
const mongoose = require('mongoose');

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

const createSimpleElection = async () => {
  try {
    const now = new Date();
    
    // Create a fake admin ID for the required field
    const fakeAdminId = new mongoose.Types.ObjectId();
    
    // Insert election directly
    const electionData = {
      name: 'Test Election 2025',
      description: 'A test election for development purposes',
      startTime: now,
      endTime: new Date(now.getTime() + 24 * 60 * 60 * 1000), // 1 day from now
      status: 'active',
      active: true,
      createdBy: fakeAdminId,
      totalVotes: 0,
      totalEligibleVoters: 1,
      resultsAnnounced: false
    };
    
    const electionResult = await mongoose.connection.db.collection('elections').insertOne(electionData);
    console.log(`✅ Election created with ID: ${electionResult.insertedId}`);
    
    // Create some candidates
    const candidatesData = [
      {
        name: 'John Doe',
        position: 'President',
        election: electionResult.insertedId,
        party: 'Democratic Party',
        bio: 'Experienced leader with a focus on education reform',
        votes: 0,
        createdAt: now,
        updatedAt: now
      },
      {
        name: 'Jane Smith',
        position: 'President', 
        election: electionResult.insertedId,
        party: 'Republican Party',
        bio: 'Dedicated to economic growth and job creation',
        votes: 0,
        createdAt: now,
        updatedAt: now
      }
    ];
    
    const candidateResults = await mongoose.connection.db.collection('candidates').insertMany(candidatesData);
    console.log(`✅ Created ${candidateResults.insertedCount} candidates`);
    
    console.log('\n🎉 Test election setup complete!');
    console.log(`Election ID: ${electionResult.insertedId}`);
    console.log(`Election Name: ${electionData.name}`);
    console.log(`Status: ${electionData.status}`);
    console.log(`Start Time: ${electionData.startTime}`);
    console.log(`End Time: ${electionData.endTime}`);
    console.log(`Candidates: ${candidatesData.map(c => c.name).join(', ')}`);
    console.log(`\nCandidate IDs:`);
    Object.keys(candidateResults.insertedIds).forEach(key => {
      console.log(`- ${candidatesData[key].name}: ${candidateResults.insertedIds[key]}`);
    });
    
    mongoose.connection.close();
    console.log('\n✅ Test election created successfully. You can now vote in this election.');
    
  } catch (error) {
    console.error('❌ Error creating test election:', error);
    mongoose.connection.close();
    process.exit(1);
  }
};

createSimpleElection();

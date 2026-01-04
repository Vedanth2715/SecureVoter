const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/secureVoter');

mongoose.connection.once('open', async () => {
  const Election = require('./models/Election');
  const Candidate = require('./models/Candidate');
  
  try {
    console.log('Creating test election...');
    
    // Create a test election
    const election = new Election({
      name: 'Test Election 2024',
      description: 'A test election for voting system demo',
      startTime: new Date(Date.now() - 24 * 60 * 60 * 1000), // Started yesterday
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000),   // Ends tomorrow
      status: 'active',
      blockchainElectionId: '1', // Simple blockchain ID for testing
      createdBy: new mongoose.Types.ObjectId() // Dummy admin ID
    });
    
    await election.save();
    console.log('Election created:', election._id);
    
    // Create test candidates
    const candidate1 = new Candidate({
      name: 'John Smith',
      fullName: 'John Michael Smith',
      dateOfBirth: new Date('1980-01-01'),
      gender: 'male',
      email: 'john.smith@example.com',
      phone: '+1234567890',
      address: '123 Main St, City',
      electionRole: 'president',
      candidateNumber: '001',
      symbol: 'star',
      party: {
        name: 'Test Party',
        symbol: 'star',
        color: '#0066cc'
      },
      election: election._id,
      blockchainCandidateId: '1', // Simple blockchain ID for testing
      status: 'approved',
      createdBy: new mongoose.Types.ObjectId() // Dummy admin ID
    });
    
    await candidate1.save();
    console.log('Candidate 1 created:', candidate1._id);
    
    const candidate2 = new Candidate({
      name: 'Jane Doe',
      fullName: 'Jane Elizabeth Doe',
      dateOfBirth: new Date('1985-01-01'),
      gender: 'female',
      email: 'jane.doe@example.com',
      phone: '+1234567891',
      address: '456 Oak St, City',
      electionRole: 'vice_president',
      candidateNumber: '002',
      symbol: 'circle',
      party: {
        name: 'Demo Party',
        symbol: 'circle',
        color: '#cc0066'
      },
      election: election._id,
      blockchainCandidateId: '2', // Simple blockchain ID for testing
      status: 'approved',
      createdBy: new mongoose.Types.ObjectId() // Dummy admin ID
    });
    
    await candidate2.save();
    console.log('Candidate 2 created:', candidate2._id);
    
    console.log('\n=== TEST DATA CREATED ===');
    console.log('Election ID:', election._id);
    console.log('Candidate 1 ID:', candidate1._id);
    console.log('Candidate 2 ID:', candidate2._id);
    console.log('\nYou can now use these IDs for testing votes.');
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    process.exit();
  }
});

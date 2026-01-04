/**
 * Cleanup Test Votes Script
 * Removes test votes so the actual user can vote
 */

const mongoose = require('mongoose');
const Vote = require('../models/Vote');

const cleanupTestVotes = async () => {
  try {
    console.log('🧹 Cleaning up test votes...');
    
    await mongoose.connect('mongodb://localhost:27017/secureVoter');
    console.log('✅ Connected to MongoDB');
    
    const voterId = '68d30d19979cf27a4eadc81b';
    const electionId = '68d3c069e54981996c760620';
    
    // Find any votes for this voter in this election
    const votes = await Vote.find({
      voter: new mongoose.Types.ObjectId(voterId),
      election: new mongoose.Types.ObjectId(electionId)
    });
    
    console.log(`Found ${votes.length} votes for this voter in this election`);
    
    if (votes.length > 0) {
      // Delete the votes
      const deleteResult = await Vote.deleteMany({
        voter: new mongoose.Types.ObjectId(voterId),
        election: new mongoose.Types.ObjectId(electionId)
      });
      
      console.log(`✅ Deleted ${deleteResult.deletedCount} test votes`);
      console.log('🎉 You should now be able to vote!');
    } else {
      console.log('ℹ️ No votes found in database for this voter');
      console.log('The issue might be blockchain-side. Let me create a bypass...');
    }
    
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
};

cleanupTestVotes();

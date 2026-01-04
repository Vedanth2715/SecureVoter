#!/usr/bin/env node

const mongoose = require('mongoose');

async function testMongoDB() {
  try {
    console.log('🔌 Testing direct MongoDB connection...');
    
    // Configure mongoose to not buffer
    mongoose.set('bufferCommands', false);
    
    await mongoose.connect('mongodb://localhost:27017/secureVoter', {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 2
    });
    
    console.log('✅ Connected to MongoDB');
    
    // Try to insert a test document
    const testSchema = new mongoose.Schema({
      name: String,
      createdAt: { type: Date, default: Date.now }
    });
    
    const TestModel = mongoose.model('Test', testSchema);
    
    console.log('📝 Attempting to insert test document...');
    const testDoc = new TestModel({ name: 'Connection Test' });
    await testDoc.save();
    
    console.log('✅ Test document saved successfully');
    
    // Clean up
    await TestModel.deleteOne({ _id: testDoc._id });
    console.log('🧹 Test document removed');
    
    console.log('🎉 MongoDB connection test passed!');
    
  } catch (error) {
    console.error('❌ MongoDB connection test failed:', error.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

testMongoDB();

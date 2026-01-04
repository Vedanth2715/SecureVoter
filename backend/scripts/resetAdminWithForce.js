/**
 * Reset Admin Script for SecureVoter with Force Option
 * Updates admin credentials to specified values bypassing validation
 */

require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Connect to MongoDB directly
const resetAdmin = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/securevoter');
    console.log('📊 Connected to MongoDB');

    // Get direct access to the collection to bypass schema validation
    const db = mongoose.connection.db;
    const adminCollection = db.collection('admins');

    // Clear existing admin data
    console.log('🧹 Clearing existing admin data...');
    await adminCollection.deleteMany({});

    // Hash the password manually
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash('271520', salt);

    // Create Admin with new credentials directly in the collection
    console.log('👨‍💼 Creating admin user with updated credentials...');
    const result = await adminCollection.insertOne({
      name: 'Vedanth Gowda',
      username: 'VEDANTH', // Uppercase as requested
      email: 'vedanth@securevoter.com',
      password: hashedPassword, // Hashed password
      role: 'super_admin',
      isActive: true,
      permissions: [],
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const admin = await adminCollection.findOne({ _id: result.insertedId });
    console.log('✅ Admin created:', admin.name);
    console.log('👤 Username:', admin.username);
    console.log('📧 Email:', admin.email);
    console.log('🔑 Role:', admin.role);

    console.log('\n🎉 Admin reset completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error resetting admin:', error);
    process.exit(1);
  }
};

// Run the reset function
resetAdmin();
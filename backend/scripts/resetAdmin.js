/**
 * Reset Admin Script for SecureVoter
 * Updates admin credentials to specified values
 * Last updated: 2023-11-15
 */

require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');

const resetAdmin = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/securevoter');
    console.log('📊 Connected to MongoDB');

    // Clear existing admin data
    console.log('🧹 Clearing existing admin data...');
    await Admin.deleteMany({});

    // Create Admin with new credentials
    console.log('👨‍💼 Creating admin user with updated credentials...');
    const admin = new Admin({
      name: 'Vedanth Gowda',
      username: 'vedanth', // Lowercase to match model schema
      email: 'vedanth@securevoter.com',
      password: '271520', // New password as requested
      role: 'super_admin'
    });
    const savedAdmin = await admin.save();
    console.log('✅ Admin created:', savedAdmin.name);
    console.log('👤 Username:', savedAdmin.username);
    console.log('📧 Email:', savedAdmin.email);
    console.log('🔑 Role:', savedAdmin.role);

    console.log('\n🎉 Admin reset completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error resetting admin:', error);
    process.exit(1);
  }
};

// Run the reset function
resetAdmin();
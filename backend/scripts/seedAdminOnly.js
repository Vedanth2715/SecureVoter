/**
 * Admin-only Database Seeding Script for SecureVoter
 * Creates only the admin user for testing login
 */

require('dotenv').config({ path: '.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');

const seedAdminOnly = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/securevoter');
    console.log('📊 Connected to MongoDB');

    // Clear existing admin data
    console.log('🧹 Clearing existing admin data...');
    await Admin.deleteMany({});

    // Create Admin
    console.log('👨‍💼 Creating admin user...');
    const admin = new Admin({
      name: 'Vedanth Gowda',
      username: 'VEDANTH',
      email: 'vedanth@securevoter.com',
      password: '271520', // Will be hashed automatically
      role: 'super_admin'
    });
    const savedAdmin = await admin.save();
    console.log('✅ Admin created:', savedAdmin.name);
    console.log('📧 Admin email:', savedAdmin.email);
    console.log('🔑 Admin role:', savedAdmin.role);

    console.log('\n🎉 Admin seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

// Run the seeding function
seedAdminOnly();
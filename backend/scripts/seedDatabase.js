/**
 * Database Seeding Script for SecureVoter
 * Creates demo data for testing the system
 */

require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Voter = require('../models/Voter');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');

const seedDatabase = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log('📊 Connected to MongoDB');

    // Clear existing data
    console.log('🧹 Clearing existing data...');
    await Admin.deleteMany({});
    await Voter.deleteMany({});
    await Election.deleteMany({});
    await Candidate.deleteMany({});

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

    // Create Demo Voters
    console.log('👥 Creating demo voters...');
    const demoVoters = [
      {
        name: 'John Doe',
        email: 'john.doe@example.com',
        phone: '9876543210',
        address: '123 Main Street, Bangalore, Karnataka, India',
        dateOfBirth: new Date('1990-01-15'),
        idNumber: 'AADHAAR123456789012',
        idType: 'aadhaar',
        gender: 'male',
        occupation: 'Software Engineer',
        status: 'approved',
        approvedBy: savedAdmin._id,
        approvedAt: new Date(),
        createdBy: savedAdmin._id
      },
      {
        name: 'Jane Smith',
        email: 'jane.smith@example.com',
        phone: '9876543211',
        address: '456 Park Avenue, Mumbai, Maharashtra, India',
        dateOfBirth: new Date('1985-05-22'),
        idNumber: 'AADHAAR234567890123',
        idType: 'aadhaar',
        gender: 'female',
        occupation: 'Teacher',
        status: 'approved',
        approvedBy: savedAdmin._id,
        approvedAt: new Date(),
        createdBy: savedAdmin._id
      },
      {
        name: 'Mike Johnson',
        email: 'mike.johnson@example.com',
        phone: '9876543212',
        address: '789 Garden Road, Chennai, Tamil Nadu, India',
        dateOfBirth: new Date('1988-09-10'),
        idNumber: 'AADHAAR345678901234',
        idType: 'aadhaar',
        gender: 'male',
        occupation: 'Doctor',
        status: 'approved',
        approvedBy: savedAdmin._id,
        approvedAt: new Date(),
        createdBy: savedAdmin._id
      },
      {
        name: 'Sarah Wilson',
        email: 'sarah.wilson@example.com',
        phone: '9876543213',
        address: '101 Lake View, Delhi, India',
        dateOfBirth: new Date('1992-12-05'),
        idNumber: 'AADHAAR456789012345',
        idType: 'aadhaar',
        gender: 'female',
        occupation: 'Artist',
        status: 'pending'
      },
      {
        name: 'Test Voter',
        email: 'test@securevoter.com',
        phone: '9999999999',
        address: '999 Test Lane, Bangalore, Karnataka, India',
        dateOfBirth: new Date('1995-06-15'),
        idNumber: 'AADHAAR999999999999',
        idType: 'aadhaar',
        gender: 'male',
        occupation: 'Tester',
        status: 'approved',
        faceRegistered: true, // Set to true for easy testing
        faceRegistrationDate: new Date(),
        approvedBy: savedAdmin._id,
        approvedAt: new Date(),
        createdBy: savedAdmin._id
      }
    ];

    const savedVoters = await Voter.insertMany(demoVoters);
    console.log(`✅ Created ${savedVoters.length} demo voters`);

    console.log('ℹ️ Skipping elections and candidates for voter login testing...');

    // Display summary
    console.log('\n🎉 Database seeded successfully!');
    console.log('\n📋 DEMO DATA SUMMARY:');
    console.log('┌─────────────────────────────────────────┐');
    console.log('│               ADMIN LOGIN               │');
    console.log('├─────────────────────────────────────────┤');
    console.log('│ Username: VEDANTH                        │');
    console.log('│ Password: 271520                        │');
    console.log('└─────────────────────────────────────────┘');
    
    console.log('\n📋 DEMO VOTERS FOR TESTING (Use Voter ID + Phone for login):');
    console.log('┌──────────────────────────────────────────────────────────────────────────┐');
    savedVoters.forEach((voter, index) => {
      if (voter.status === 'approved') {
        const faceStatus = voter.faceRegistered ? '✅ Face Ready' : '⚠️ No Face';
        console.log(`│ ${(index + 1).toString().padEnd(2)} ${voter.name.padEnd(15)} │ ID: ${voter._id.toString().substring(0, 8)}... │`);
        console.log(`│    Phone: ${voter.phone.padEnd(12)} │ ${faceStatus.padEnd(12)} │`);
        console.log('├──────────────────────────────────────────────────────────────────────────┤');
      }
    });
    console.log('└──────────────────────────────────────────────────────────────────────────┘');
    
    console.log('\n🚀 VOTER LOGIN TEST INSTRUCTIONS:');
    console.log('1. Use the Voter ID (MongoDB _id) and Phone number above');
    console.log('2. The "Test Voter" has face registration enabled for easy testing');
    console.log('3. Access the voter login at: http://localhost:5173/voter-login');
    console.log('4. Face verification will work for voters with "Face Ready" status');
    console.log('5. OTP will be sent to the registered phone number');
    
    console.log('\n🔍 SAMPLE LOGIN CREDENTIALS:');
    const testVoter = savedVoters.find(v => v.name === 'Test Voter');
    if (testVoter) {
      console.log(`Voter ID: ${testVoter._id}`);
      console.log(`Phone: ${testVoter.phone}`);
      console.log(`Status: ✅ Approved with Face Registration`);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

// Run if called directly
if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;

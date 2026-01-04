/**
 * Enhanced Database Seeding Script
 * Creates comprehensive demo data for SecureVoter system
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: '../../.env' });

// Import models
const Admin = require('../models/Admin');
const Voter = require('../models/Voter');
const Candidate = require('../models/Candidate');
const Election = require('../models/Election');

// Demo data
const demoVoters = [
  {
    name: 'John Smith',
    email: 'john.smith@example.com',
    phone: '+919876543210',
    address: '123 Main St, Anytown, USA',
    dateOfBirth: '1985-05-15',
    idNumber: 'ID12345678',
    idType: 'aadhaar',
    gender: 'male',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'Sarah Johnson',
    email: 'sarah.johnson@example.com',
    phone: '+919876543211',
    address: '456 Oak Ave, Somewhere, USA',
    dateOfBirth: '1990-08-22',
    idNumber: 'ID23456789',
    idType: 'aadhaar',
    gender: 'female',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'Michael Brown',
    email: 'michael.brown@example.com',
    phone: '+919876543212',
    address: '789 Pine St, Nowhere, USA',
    dateOfBirth: '1982-03-10',
    idNumber: 'ID34567890',
    idType: 'aadhaar',
    gender: 'male',
    status: 'approved',
    faceRegistered: false
  },
  {
    name: 'Emily Davis',
    email: 'emily.davis@example.com',
    phone: '+919876543213',
    address: '101 Maple Dr, Elsewhere, USA',
    dateOfBirth: '1995-11-28',
    idNumber: 'ID45678901',
    idType: 'aadhaar',
    gender: 'female',
    status: 'pending',
    faceRegistered: false
  },
  {
    name: 'David Wilson',
    email: 'david.wilson@example.com',
    phone: '+919876543214',
    address: '202 Cedar Ln, Anyplace, USA',
    dateOfBirth: '1978-07-04',
    idNumber: 'ID56789012',
    idType: 'aadhaar',
    gender: 'male',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'Lisa Anderson',
    email: 'lisa.anderson@example.com',
    phone: '+919876543215',
    address: '303 Birch Rd, Someplace, USA',
    dateOfBirth: '1988-12-15',
    idNumber: 'ID67890123',
    idType: 'aadhaar',
    gender: 'female',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'James Taylor',
    email: 'james.taylor@example.com',
    phone: '+919876543216',
    address: '404 Elm St, Otherplace, USA',
    dateOfBirth: '1975-09-30',
    idNumber: 'ID78901234',
    idType: 'aadhaar',
    gender: 'male',
    status: 'approved',
    faceRegistered: false
  },
  {
    name: 'Jennifer Martinez',
    email: 'jennifer.martinez@example.com',
    phone: '+919876543217',
    address: '505 Walnut Ave, Somewhere, USA',
    dateOfBirth: '1992-02-14',
    idNumber: 'ID89012345',
    idType: 'aadhaar',
    gender: 'female',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'Robert Garcia',
    email: 'robert.garcia@example.com',
    phone: '+919876543218',
    address: '606 Spruce Dr, Anywhere, USA',
    dateOfBirth: '1980-06-20',
    idNumber: 'ID90123456',
    idType: 'aadhaar',
    gender: 'male',
    status: 'approved',
    faceRegistered: true
  },
  {
    name: 'Maria Rodriguez',
    email: 'maria.rodriguez@example.com',
    phone: '+919876543219',
    address: '707 Fir Ln, Nowhere, USA',
    dateOfBirth: '1987-04-05',
    idNumber: 'ID01234567',
    idType: 'aadhaar',
    gender: 'female',
    status: 'approved',
    faceRegistered: false
  }
];

// We'll create candidates after elections are created since they need election IDs
let demoCandidates = [];


const demoElections = [
  {
    name: 'City Council Election 2024',
    description: 'Annual city council election to select community representatives.',
    startTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
    endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Next week
    active: true
  },
  {
    name: 'Student Government Election',
    description: 'Student body election for university representatives.',
    startTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // In 3 days
    endTime: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // In 10 days
    active: true
  }
];

async function connectDatabase() {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/secureVoter';
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error);
    process.exit(1);
  }
}

async function clearExistingData() {
  try {
    await Promise.all([
      Admin.deleteMany({}),
      Voter.deleteMany({}),
      Candidate.deleteMany({}),
      Election.deleteMany({})
    ]);
    console.log('✅ Cleared existing data');
  } catch (error) {
    console.error('❌ Error clearing data:', error);
    throw error;
  }
}

async function seedAdmins() {
  try {
    const admin = new Admin({
      name: 'Vedanth Gowda',
      username: 'vedanth',
      password: '271520',
      email: 'vedanth@securevoter.com',
      role: 'super_admin',
      permissions: [
        'manage_elections',
        'manage_voters',
        'view_results',
        'system_admin',
        'blockchain_admin'
      ],
      isActive: true,
      createdAt: new Date()
    });
    
    await admin.save();
    console.log('✅ Admin user created: vedanth/271520');
    return admin;
  } catch (error) {
    console.error('❌ Error seeding admins:', error);
    throw error;
  }
}

async function seedVoters() {
  try {
    const voters = [];
    
    for (const voterData of demoVoters) {
      const voter = new Voter({
        ...voterData,
        approvedAt: voterData.status === 'approved' ? new Date() : null,
        approvedBy: null, // Will be set after admin is created
        faceRegistrationDate: voterData.faceRegistered ? new Date() : null,
        createdAt: new Date()
      });
      
      voters.push(voter);
    }
    
    const savedVoters = await Voter.insertMany(voters);
    console.log(`✅ Created ${savedVoters.length} demo voters`);
    
    // Log voter IDs for testing
    console.log('\n📋 Demo Voter IDs for testing:');
    savedVoters.forEach((voter, index) => {
      console.log(`${index + 1}. ${voter.name}: ${voter._id}`);
    });
    
    return savedVoters;
  } catch (error) {
    console.error('❌ Error seeding voters:', error);
    throw error;
  }
}

async function seedCandidates(elections) {
  try {
    const candidates = [];
    
    // Create candidates for each election
    const candidateData = [
      {
        fullName: 'Alexandra Thompson',
        name: 'Alexandra Thompson',
        party: {
          name: 'Progressive Party',
          symbol: 'tree',
          color: '#4CAF50'
        },
        bio: 'Environmental advocate with 10 years of public service experience.',
        platform: ['Clean Energy', 'Education Reform', 'Healthcare Access'],
        photoUrl: 'https://example.com/photos/alexandra.jpg',
        gender: 'female',
        dateOfBirth: new Date('1980-05-15'),
        email: 'alexandra@example.com',
        phone: '+919876543220',
        address: '123 Green St, Anytown, USA',
        candidateNumber: 'C001',
        symbol: 'leaf',
        electionRole: 'president'
      },
      {
        fullName: 'Marcus Chen',
        name: 'Marcus Chen',
        party: {
          name: 'Innovation Alliance',
          symbol: 'lightbulb',
          color: '#2196F3'
        },
        bio: 'Tech entrepreneur focused on digital infrastructure and innovation.',
        platform: ['Digital Infrastructure', 'Economic Growth', 'Innovation Hub'],
        photoUrl: 'https://example.com/photos/marcus.jpg',
        gender: 'male',
        dateOfBirth: new Date('1985-08-22'),
        email: 'marcus@example.com',
        phone: '+919876543221',
        address: '456 Tech Ave, Silicon Valley, USA',
        candidateNumber: 'C002',
        symbol: 'computer',
        electionRole: 'president'
      },
      {
        fullName: 'Rebecca Williams',
        name: 'Rebecca Williams',
        party: {
          name: 'Community First',
          symbol: 'heart',
          color: '#E91E63'
        },
        bio: 'Local community leader with focus on social justice and equality.',
        platform: ['Social Justice', 'Community Development', 'Equal Rights'],
        photoUrl: 'https://example.com/photos/rebecca.jpg',
        gender: 'female',
        dateOfBirth: new Date('1978-11-30'),
        email: 'rebecca@example.com',
        phone: '+919876543222',
        address: '789 Community Rd, Hometown, USA',
        candidateNumber: 'C003',
        symbol: 'hands',
        electionRole: 'vice_president'
      },
      {
        fullName: 'Thomas Anderson',
        name: 'Thomas Anderson',
        party: {
          name: 'Economic Reform Party',
          symbol: 'chart',
          color: '#FF9800'
        },
        bio: 'Economist and policy expert with focus on fiscal responsibility.',
        platform: ['Economic Reform', 'Budget Transparency', 'Tax Reform'],
        photoUrl: 'https://example.com/photos/thomas.jpg',
        gender: 'male',
        dateOfBirth: new Date('1975-03-18'),
        email: 'thomas@example.com',
        phone: '+919876543223',
        address: '101 Finance St, Moneyville, USA',
        candidateNumber: 'C004',
        symbol: 'dollar',
        electionRole: 'vice_president'
      }
    ];
    
    // Assign candidates to elections
    for (let i = 0; i < candidateData.length; i++) {
      const electionIndex = Math.floor(i / 2); // 2 candidates per election
      if (electionIndex < elections.length) {
        const candidate = new Candidate({
          ...candidateData[i],
          election: elections[electionIndex]._id,
          createdBy: admin._id,
          isActive: true,
          voteCount: Math.floor(Math.random() * 50), // Random vote count for demo
          createdAt: new Date()
        });
        
        candidates.push(candidate);
      }
    }
    
    const savedCandidates = await Candidate.insertMany(candidates);
    console.log(`✅ Created ${savedCandidates.length} demo candidates`);
    return savedCandidates;
  } catch (error) {
    console.error('❌ Error seeding candidates:', error);
    throw error;
  }
}

async function seedElections(candidates, admin) {
  try {
    const elections = [];
    
    for (let i = 0; i < demoElections.length; i++) {
      const electionData = demoElections[i];
      
      const election = new Election({
        ...electionData,
        candidates: [], // Will be updated later
        createdBy: admin._id,
        createdAt: new Date()
      });
      
      elections.push(election);
    }
    
    const savedElections = await Election.insertMany(elections);
    console.log(`✅ Created ${savedElections.length} demo elections`);
    return savedElections;
  } catch (error) {
    console.error('❌ Error seeding elections:', error);
    throw error;
  }
}

async function createIndexes() {
  try {
    // Create database indexes for better performance
    await Promise.all([
      Voter.createIndexes(),
      Candidate.createIndexes(),
      Election.createIndexes(),
      Admin.createIndexes()
    ]);
    console.log('✅ Database indexes created');
  } catch (error) {
    console.error('❌ Error creating indexes:', error);
    throw error;
  }
}

async function main() {
  console.log('🌱 Starting Enhanced Database Seeding...');
  console.log('==========================================');
  
  try {
    // Connect to database
    await connectDatabase();
    
    // Clear existing data
    await clearExistingData();
    
    // Seed data in order
    const admin = await seedAdmins();
    const voters = await seedVoters();
    const elections = await seedElections([], admin);
    const candidates = await seedCandidates(elections);
    
    // Update elections with candidates
    for (let i = 0; i < elections.length; i++) {
      const electionCandidates = candidates.filter(c => c.election.toString() === elections[i]._id.toString());
      await Election.findByIdAndUpdate(elections[i]._id, {
        candidates: electionCandidates.map(c => c._id)
      });
    }
    
    // Update voter approval references
    await Voter.updateMany(
      { status: 'approved' },
      { approvedBy: admin._id }
    );
    
    // Create indexes
    await createIndexes();
    
    console.log('\n🎉 Database seeding completed successfully!');
    console.log('==========================================');
    console.log('\n📊 Summary:');
    console.log(`👤 Admin Users: 1`);
    console.log(`👥 Voters: ${voters.length}`);
    console.log(`🗳️  Candidates: ${candidates.length}`);
    console.log(`📋 Elections: ${elections.length}`);
    
    console.log('\n🔑 Login Credentials:');
    console.log('Admin: vedanth / 271520');
    
    console.log('\n🧪 Test Data:');
    console.log('• Use any of the voter IDs listed above for voter login testing');
    console.log('• All approved voters can be used for face recognition testing');
    console.log('• Elections are set to start tomorrow');
    
    console.log('\n✅ Ready to start the SecureVoter application!');
    
  } catch (error) {
    console.error('\n💥 Seeding failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔒 Database connection closed');
  }
}

// Handle script termination
process.on('SIGINT', async () => {
  console.log('\n🛑 Seeding interrupted');
  await mongoose.connection.close();
  process.exit(0);
});

// Run the seeding script
if (require.main === module) {
  main();
}

module.exports = {
  demoVoters,
  demoCandidates,
  demoElections,
  main
};

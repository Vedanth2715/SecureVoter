const mongoose = require('mongoose');

async function migrateElectionsToBlockchain() {
    try {
        // Connect to database with timeout
        await mongoose.connect('mongodb://localhost:27017/secureVoter', {
            serverSelectionTimeoutMS: 5000,
            connectTimeoutMS: 5000
        });
        console.log('✅ Connected to MongoDB');
        
        // Import models
        const Election = require('./backend/models/Election');
        const Candidate = require('./backend/models/Candidate');
        
        // Find the active Student Council election
        const activeElection = await Election.findOne({ 
            name: { $regex: /student council/i },
            status: 'active' 
        });
        
        if (!activeElection) {
            console.log('❌ No active Student Council election found');
            process.exit(1);
        }
        
        console.log(`📋 Found active election: ${activeElection.name}`);
        console.log(`   Current blockchain ID: ${activeElection.blockchainElectionId}`);
        console.log(`   Status: ${activeElection.status}`);
        
        // Get candidates
        const candidates = await Candidate.find({ election: activeElection._id });
        console.log(`   Candidates: ${candidates.length} found`);
        candidates.forEach((candidate, index) => {
            console.log(`     ${index + 1}. ${candidate.name} (Blockchain ID: ${candidate.blockchainCandidateId || 'NOT SET'})`);
        });
        
        // Make a simple API call to create election on blockchain
        const axios = require('axios');
        const startTime = Math.floor(activeElection.startTime.getTime() / 1000);
        const endTime = Math.floor(activeElection.endTime.getTime() / 1000);
        
        // Use the backend's API to create election on blockchain
        try {
            const response = await axios.post('http://localhost:5001/api/admin/elections', {
                name: activeElection.name,
                description: activeElection.description || 'Migrated election',
                startTime: activeElection.startTime.toISOString(),
                endTime: activeElection.endTime.toISOString(),
                enableBlockchain: true
            }, {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer admin_token' // This will need proper auth
                }
            });
            
            console.log('API Response:', response.data);
        } catch (apiError) {
            console.log('⚠️ API approach failed, trying direct blockchain integration...');
            
            // Direct blockchain integration
            const { Web3 } = require('web3');
            const web3 = new Web3('http://127.0.0.1:8545');
            const contract = require('./backend/blockchain/build/contracts/SecureVoting.json');
            const networkId = await web3.eth.net.getId();
            const accounts = await web3.eth.getAccounts();
            
            const contractInstance = new web3.eth.Contract(
                contract.abi,
                contract.networks[networkId].address
            );
            
            console.log('🚀 Creating election directly on blockchain...');
            const receipt = await contractInstance.methods
                .createElection(
                    activeElection.name,
                    activeElection.description || 'Migrated election',
                    startTime,
                    endTime
                )
                .send({ from: accounts[0], gas: 300000 });
            
            const electionId = receipt.events.ElectionCreated.returnValues.electionId;
            console.log(`✅ Election created on blockchain with ID: ${electionId}`);
            
            // Update database
            activeElection.blockchainElectionId = electionId;
            await activeElection.save();
            console.log('✅ Database updated with new blockchain ID');
            
            // Create candidates on blockchain
            for (let i = 0; i < candidates.length; i++) {
                const candidate = candidates[i];
                console.log(`🔹 Creating candidate ${i + 1}: ${candidate.name}`);
                
                const candidateReceipt = await contractInstance.methods
                    .addCandidate(
                        electionId,
                        candidate.name,
                        candidate.campaignDescription || candidate.party || 'Candidate',
                        '0x0000000000000000000000000000000000000000000000000000000000000000'
                    )
                    .send({ from: accounts[0], gas: 300000 });
                
                const candidateId = candidateReceipt.events.CandidateAdded.returnValues.candidateId;
                candidate.blockchainCandidateId = candidateId;
                await candidate.save();
                
                console.log(`✅ Candidate created with blockchain ID: ${candidateId}`);
            }
        }
        
        console.log('\n🎉 Election migration completed!');
        
        // Final verification
        const updatedElection = await Election.findById(activeElection._id);
        const updatedCandidates = await Candidate.find({ election: activeElection._id });
        
        console.log('\n📊 Final verification:');
        console.log(`Election: ${updatedElection.name}`);
        console.log(`Blockchain ID: ${updatedElection.blockchainElectionId}`);
        console.log('Candidates:');
        updatedCandidates.forEach((candidate, index) => {
            console.log(`  ${index + 1}. ${candidate.name} (Blockchain ID: ${candidate.blockchainCandidateId})`);
        });
        
        await mongoose.disconnect();
        process.exit(0);
        
    } catch (error) {
        console.error('❌ Migration failed:', error.message);
        await mongoose.disconnect();
        process.exit(1);
    }
}

migrateElectionsToBlockchain();

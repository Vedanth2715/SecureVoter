const mongoose = require('mongoose');
const blockchainService = require('./backend/blockchain/blockchainService');

async function fixElectionBlockchainIntegration() {
    try {
        console.log('🔧 Starting election blockchain integration fix...');
        
        // Connect to database
        await mongoose.connect('mongodb://localhost:27017/secureVoter');
        console.log('✅ Connected to MongoDB');
        
        // Initialize blockchain
        await blockchainService.initBlockchain();
        console.log('✅ Connected to blockchain');
        
        // Import models
        const Election = require('./backend/models/Election');
        const Candidate = require('./backend/models/Candidate');
        
        // Find active elections
        const activeElections = await Election.find({ 
            status: 'active' 
        }).populate('candidates');
        
        console.log(`📋 Found ${activeElections.length} active elections`);
        
        for (const election of activeElections) {
            console.log(`\n🔍 Processing election: ${election.name}`);
            console.log(`   Current blockchain ID: ${election.blockchainElectionId}`);
            
            // Check if election exists on current blockchain
            try {
                const { Web3 } = require('web3');
                const web3 = new Web3('http://127.0.0.1:8545');
                const contract = require('./backend/blockchain/build/contracts/SecureVoting.json');
                const networkId = await web3.eth.net.getId();
                const contractInstance = new web3.eth.Contract(
                    contract.abi,
                    contract.networks[networkId].address
                );
                
                let blockchainElection = null;
                try {
                    blockchainElection = await contractInstance.methods.elections(election.blockchainElectionId).call();
                } catch (err) {
                    console.log('   ❌ Election not found on blockchain');
                }
                
                if (!blockchainElection || !blockchainElection.name || blockchainElection.name === '') {
                    console.log('   🚀 Creating election on blockchain...');
                    
                    // Convert dates to timestamps
                    const startTime = Math.floor(election.startTime.getTime() / 1000);
                    const endTime = Math.floor(election.endTime.getTime() / 1000);
                    
                    // Create election on blockchain
                    const result = await blockchainService.createElection(
                        election.name,
                        election.description || 'Election created via migration',
                        startTime,
                        endTime
                    );
                    
                    if (result.success) {
                        console.log(`   ✅ Election created on blockchain with ID: ${result.electionId}`);
                        
                        // Update database with new blockchain ID
                        election.blockchainElectionId = result.electionId;
                        await election.save();
                        console.log('   ✅ Database updated with new blockchain ID');
                        
                        // Now create candidates on blockchain
                        const candidates = await Candidate.find({ election: election._id });
                        console.log(`   👥 Found ${candidates.length} candidates to migrate`);
                        
                        for (const candidate of candidates) {
                            console.log(`     🔹 Creating candidate: ${candidate.name}`);
                            
                            const candidateResult = await blockchainService.addCandidate(
                                result.electionId,
                                candidate.name,
                                candidate.campaignDescription || candidate.party || 'Candidate',
                                '0x0000000000000000000000000000000000000000000000000000000000000000' // Empty photo hash
                            );
                            
                            if (candidateResult.success) {
                                candidate.blockchainCandidateId = candidateResult.candidateId;
                                await candidate.save();
                                console.log(`     ✅ Candidate created with blockchain ID: ${candidateResult.candidateId}`);
                            } else {
                                console.log(`     ❌ Failed to create candidate on blockchain`);
                            }
                        }
                    } else {
                        console.log('   ❌ Failed to create election on blockchain');
                    }
                } else {
                    console.log('   ✅ Election already exists on blockchain');
                }
                
            } catch (blockchainError) {
                console.error(`   ❌ Blockchain error for ${election.name}:`, blockchainError.message);
            }
        }
        
        console.log('\n🎉 Election blockchain integration fix completed!');
        
        // Verify results
        console.log('\n📊 Verification - Current state:');
        const updatedElections = await Election.find({ status: 'active' });
        for (const election of updatedElections) {
            console.log(`- ${election.name}: Blockchain ID ${election.blockchainElectionId}`);
        }
        
        process.exit(0);
        
    } catch (error) {
        console.error('❌ Fix failed:', error);
        process.exit(1);
    }
}

// Run the fix
fixElectionBlockchainIntegration();

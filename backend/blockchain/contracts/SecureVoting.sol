// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

/**
 * @title SecureVoting
 * @dev Smart contract for secure voting on blockchain
 */
contract SecureVoting {
    // Election structure
    struct Election {
        uint256 id;
        string name;
        string description;
        uint256 startTime;
        uint256 endTime;
        bool active;
        address admin;
    }
    
    // Candidate structure
    struct Candidate {
        uint256 id;
        uint256 electionId;
        string name;
        string details;
        string photoHash; // IPFS hash of candidate photo
    }
    
    // Vote structure
    struct Vote {
        bytes32 voterId; // Hashed voter ID for privacy
        uint256 candidateId;
        uint256 electionId;
        uint256 timestamp;
    }
    
    // Mappings
    mapping(uint256 => Election) public elections;
    mapping(uint256 => Candidate) public candidates;
    mapping(uint256 => uint256[]) public electionCandidates; // electionId => candidateIds
    mapping(bytes32 => mapping(uint256 => bool)) public hasVoted; // voterId => electionId => voted
    mapping(uint256 => uint256) public candidateVotes; // candidateId => vote count
    mapping(uint256 => uint256) public electionTotalVotes; // electionId => total vote count
    
    // Events
    event ElectionCreated(uint256 indexed electionId, string name, address admin);
    event CandidateAdded(uint256 indexed candidateId, uint256 indexed electionId, string name);
    event VoteCast(bytes32 indexed voterId, uint256 indexed candidateId, uint256 indexed electionId, uint256 timestamp);
    event ElectionStatusChanged(uint256 indexed electionId, bool active);
    
    // Counters
    uint256 private electionCounter = 0;
    uint256 private candidateCounter = 0;
    
    // Modifiers
    modifier onlyElectionAdmin(uint256 _electionId) {
        require(elections[_electionId].admin == msg.sender, "Not authorized");
        _;
    }
    
    modifier electionExists(uint256 _electionId) {
        require(_electionId <= electionCounter && _electionId > 0, "Election does not exist");
        _;
    }
    
    modifier electionActive(uint256 _electionId) {
        require(elections[_electionId].active, "Election is not active");
        require(block.timestamp >= elections[_electionId].startTime, "Election has not started");
        require(block.timestamp <= elections[_electionId].endTime, "Election has ended");
        _;
    }
    
    /**
     * @dev Create a new election
     * @param _name Election name
     * @param _description Election description
     * @param _startTime Start timestamp
     * @param _endTime End timestamp
     */
    function createElection(
        string memory _name,
        string memory _description,
        uint256 _startTime,
        uint256 _endTime
    ) public returns (uint256) {
        require(_startTime < _endTime, "Invalid time range");
        
        electionCounter++;
        uint256 electionId = electionCounter;
        
        elections[electionId] = Election({
            id: electionId,
            name: _name,
            description: _description,
            startTime: _startTime,
            endTime: _endTime,
            active: true,
            admin: msg.sender
        });
        
        emit ElectionCreated(electionId, _name, msg.sender);
        
        return electionId;
    }
    
    /**
     * @dev Add a candidate to an election
     * @param _electionId Election ID
     * @param _name Candidate name
     * @param _details Candidate details
     * @param _photoHash IPFS hash of candidate photo
     */
    function addCandidate(
        uint256 _electionId,
        string memory _name,
        string memory _details,
        string memory _photoHash
    ) public onlyElectionAdmin(_electionId) electionExists(_electionId) returns (uint256) {
        candidateCounter++;
        uint256 candidateId = candidateCounter;
        
        candidates[candidateId] = Candidate({
            id: candidateId,
            electionId: _electionId,
            name: _name,
            details: _details,
            photoHash: _photoHash
        });
        
        electionCandidates[_electionId].push(candidateId);
        
        emit CandidateAdded(candidateId, _electionId, _name);
        
        return candidateId;
    }
    
    /**
     * @dev Cast a vote in an election
     * @param _hashedVoterId Hashed voter ID for privacy
     * @param _candidateId Candidate ID
     * @param _electionId Election ID
     */
    function castVote(
        bytes32 _hashedVoterId,
        uint256 _candidateId,
        uint256 _electionId
    ) public electionExists(_electionId) electionActive(_electionId) {
        // Check if voter has already voted in this election
        require(!hasVoted[_hashedVoterId][_electionId], "Already voted in this election");
        
        // Check if candidate exists in this election
        bool candidateExists = false;
        uint256[] memory candidateIds = electionCandidates[_electionId];
        for (uint256 i = 0; i < candidateIds.length; i++) {
            if (candidateIds[i] == _candidateId) {
                candidateExists = true;
                break;
            }
        }
        require(candidateExists, "Candidate does not exist in this election");
        
        // Mark as voted
        hasVoted[_hashedVoterId][_electionId] = true;
        
        // Increment vote counts
        candidateVotes[_candidateId]++;
        electionTotalVotes[_electionId]++;
        
        // Emit vote event
        emit VoteCast(_hashedVoterId, _candidateId, _electionId, block.timestamp);
    }
    
    /**
     * @dev Set election active status
     * @param _electionId Election ID
     * @param _active Active status
     */
    function setElectionStatus(
        uint256 _electionId,
        bool _active
    ) public onlyElectionAdmin(_electionId) electionExists(_electionId) {
        elections[_electionId].active = _active;
        emit ElectionStatusChanged(_electionId, _active);
    }
    
    /**
     * @dev Get candidates for an election
     * @param _electionId Election ID
     */
    function getCandidates(uint256 _electionId) public view electionExists(_electionId) returns (uint256[] memory) {
        return electionCandidates[_electionId];
    }
    
    /**
     * @dev Check if voter has voted in an election
     * @param _hashedVoterId Hashed voter ID
     * @param _electionId Election ID
     */
    function hasVotedInElection(bytes32 _hashedVoterId, uint256 _electionId) public view returns (bool) {
        return hasVoted[_hashedVoterId][_electionId];
    }
    
    /**
     * @dev Get vote count for a candidate
     * @param _candidateId Candidate ID
     */
    function getCandidateVoteCount(uint256 _candidateId) public view returns (uint256) {
        return candidateVotes[_candidateId];
    }
    
    /**
     * @dev Get total vote count for an election
     * @param _electionId Election ID
     */
    function getElectionTotalVotes(uint256 _electionId) public view returns (uint256) {
        return electionTotalVotes[_electionId];
    }
    
    /**
     * @dev Get election results with vote counts
     * @param _electionId Election ID
     */
    function getElectionResults(uint256 _electionId) public view electionExists(_electionId) returns (
        uint256[] memory candidateIds,
        uint256[] memory voteCounts,
        uint256 totalVotes
    ) {
        uint256[] memory electionCandidateIds = electionCandidates[_electionId];
        uint256[] memory electionVoteCounts = new uint256[](electionCandidateIds.length);
        
        for (uint256 i = 0; i < electionCandidateIds.length; i++) {
            electionVoteCounts[i] = candidateVotes[electionCandidateIds[i]];
        }
        
        return (electionCandidateIds, electionVoteCounts, electionTotalVotes[_electionId]);
    }
}

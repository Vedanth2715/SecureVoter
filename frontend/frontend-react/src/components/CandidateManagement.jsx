import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { VotingIcons } from '../assets/voting-icons';
import IconComponent from '../components/IconComponent';
import '../styles/modern-voting-theme.css';
import './CandidateManagement.css';
import API_CONFIG from '../services/apiConfig';

const CandidateManagement = ({ selectedElection, onClose }) => {
  const [currentView, setCurrentView] = useState('list'); // list, add, edit
  const [candidates, setCandidates] = useState([]);
  const [elections, setElections] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Form state for candidate registration
  const [candidateForm, setCandidateForm] = useState({
    name: '',
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    address: '',
    election: selectedElection || '',
    electionRole: '',
    candidateNumber: '',
    symbol: '',
    party: {
      name: '',
      symbol: '',
      color: '#1e40af'
    },
    campaignSlogan: '',
    campaignDescription: '',
    education: [],
    experience: []
  });
  
  const [candidatePhoto, setCandidatePhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const fileInputRef = useRef(null);
  const [editingCandidate, setEditingCandidate] = useState(null);
  
  // Election roles/positions
  const electionRoles = [
    { value: 'president', label: 'President' },
    { value: 'vice_president', label: 'Vice President' },
    { value: 'governor', label: 'Governor' },
    { value: 'senator', label: 'Senator' },
    { value: 'representative', label: 'Representative' },
    { value: 'mayor', label: 'Mayor' },
    { value: 'council_member', label: 'Council Member' },
    { value: 'commissioner', label: 'Commissioner' },
    { value: 'treasurer', label: 'Treasurer' },
    { value: 'secretary', label: 'Secretary' },
    { value: 'other', label: 'Other' }
  ];
  
  // Common political parties
  const commonParties = [
    { name: 'Democratic Party', symbol: '🐴', color: '#1e40af' },
    { name: 'Republican Party', symbol: '🐘', color: '#dc2626' },
    { name: 'Independent', symbol: '⭐', color: '#059669' },
    { name: 'Green Party', symbol: '🌱', color: '#16a34a' },
    { name: 'Libertarian Party', symbol: '🗽', color: '#ca8a04' },
    { name: 'Other', symbol: '🎯', color: '#6b7280' }
  ];
  
  useEffect(() => {
    fetchElections();
    fetchCandidates();
  }, []);
  
  // Fetch all elections
  const fetchElections = async () => {
    try {
      const response = await axios.get(`${API_CONFIG.BASE_URL}/api/admin/elections`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        ...API_CONFIG.AXIOS_CONFIG
      });
      
      if (response.data.success) {
        setElections(response.data.elections);
      }
    } catch (error) {
      console.error('Error fetching elections:', error);
    }
  };
  
  // Fetch candidates
  const fetchCandidates = async () => {
    try {
      setIsLoading(true);
      const endpoint = selectedElection 
        ? `/api/admin/candidates/election/${selectedElection}`
        : '/api/admin/candidates';
        
      const response = await axios.get(`${API_CONFIG.BASE_URL}${endpoint}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        ...API_CONFIG.AXIOS_CONFIG
      });
      
      if (response.data.success) {
        setCandidates(response.data.candidates);
      }
    } catch (error) {
      console.error('Error fetching candidates:', error);
      setError('Failed to load candidates');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name.startsWith('party.')) {
      const partyField = name.split('.')[1];
      setCandidateForm(prev => ({
        ...prev,
        party: { ...prev.party, [partyField]: value }
      }));
    } else {
      setCandidateForm(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };
  
  // Handle party selection from dropdown
  const handlePartySelect = (party) => {
    setCandidateForm(prev => ({
      ...prev,
      party: { ...party }
    }));
  };
  
  // Handle photo upload
  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file');
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      setError('Photo must be smaller than 5MB');
      return;
    }
    
    setCandidatePhoto(file);
    
    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setPhotoPreview(e.target.result);
    };
    reader.readAsDataURL(file);
  };
  
  // Validate form
  const validateForm = () => {
    const required = ['name', 'fullName', 'email', 'phone', 'election', 'electionRole', 'candidateNumber'];
    const missing = required.filter(field => !candidateForm[field]);
    
    if (missing.length > 0) {
      setError(`Please fill in: ${missing.join(', ')}`);
      return false;
    }
    
    if (!candidateForm.party.name) {
      setError('Please select or enter a political party');
      return false;
    }
    
    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(candidateForm.email)) {
      setError('Please enter a valid email address');
      return false;
    }
    
    // Phone validation
    const phoneRegex = /^[+]?[0-9\s\-\(\)]{10,}$/;
    if (!phoneRegex.test(candidateForm.phone)) {
      setError('Please enter a valid phone number');
      return false;
    }
    
    return true;
  };
  
  // Submit candidate registration
  const submitCandidate = async () => {
    if (!validateForm()) return;
    
    try {
      setIsLoading(true);
      setError('');
      
      const formData = new FormData();
      
      // Add all candidate data
      Object.keys(candidateForm).forEach(key => {
        if (key === 'party') {
          formData.append('party', JSON.stringify(candidateForm.party));
        } else if (typeof candidateForm[key] === 'object') {
          formData.append(key, JSON.stringify(candidateForm[key]));
        } else {
          formData.append(key, candidateForm[key]);
        }
      });
      
      // Add photo if uploaded
      if (candidatePhoto) {
        formData.append('photo', candidatePhoto);
      }
      
      const endpoint = editingCandidate 
        ? `/api/admin/candidates/${editingCandidate._id}`
        : '/api/admin/candidates';
      
      const method = editingCandidate ? 'PUT' : 'POST';
      
      const response = await axios({
        method,
        url: endpoint,
        data: formData,
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.data.success) {
        setSuccess(editingCandidate ? 'Candidate updated successfully!' : 'Candidate registered successfully!');
        resetForm();
        fetchCandidates();
        setCurrentView('list');
      } else {
        setError(response.data.message || 'Failed to save candidate');
      }
    } catch (error) {
      console.error('Error saving candidate:', error);
      setError(error.response?.data?.message || 'Failed to save candidate');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Reset form
  const resetForm = () => {
    setCandidateForm({
      name: '', fullName: '', email: '', phone: '', dateOfBirth: '', gender: '', address: '',
      election: selectedElection || '', electionRole: '', candidateNumber: '', symbol: '',
      party: { name: '', symbol: '', color: '#1e40af' },
      campaignSlogan: '', campaignDescription: '', education: [], experience: []
    });
    setCandidatePhoto(null);
    setPhotoPreview(null);
    setEditingCandidate(null);
    setError('');
    setSuccess('');
  };
  
  // Edit candidate
  const editCandidate = (candidate) => {
    setCandidateForm({
      ...candidate,
      election: candidate.election._id || candidate.election
    });
    setPhotoPreview(candidate.photoUrl);
    setEditingCandidate(candidate);
    setCurrentView('add');
  };
  
  // Delete candidate
  const deleteCandidate = async (candidateId) => {
    if (!window.confirm('Are you sure you want to delete this candidate?')) return;
    
    try {
      setIsLoading(true);
      const response = await axios.delete(`/api/admin/candidates/${candidateId}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      
      if (response.data.success) {
        setSuccess('Candidate deleted successfully');
        fetchCandidates();
      } else {
        setError('Failed to delete candidate');
      }
    } catch (error) {
      console.error('Error deleting candidate:', error);
      setError('Failed to delete candidate');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Render candidate list
  const renderCandidateList = () => (
    <div className="candidate-list-container">
      <div className="list-header">
        <div className="flex justify-between items-center mb-xl">
          <div>
            <h2 className="font-display text-2xl">Registered Candidates</h2>
            <p className="text-gray-600">Manage candidates for all elections</p>
          </div>
          <button 
            onClick={() => { resetForm(); setCurrentView('add'); }}
            className="btn-modern btn-primary btn-md"
          >
            <span className="flex items-center gap-sm">
              <IconComponent icon="profile" size="20" />
              Add Candidate
            </span>
          </button>
        </div>
      </div>
      
      {isLoading ? (
        <div className="loading-overlay">
          <div className="spinner-modern"></div>
        </div>
      ) : candidates.length === 0 ? (
        <div className="card-modern text-center p-xl">
          <IconComponent icon="ballot" size="64" className="mb-lg text-gray-400" />
          <h3 className="text-xl mb-sm">No Candidates Registered</h3>
          <p className="text-gray-600 mb-lg">Start by adding candidates to elections</p>
          <button 
            onClick={() => { resetForm(); setCurrentView('add'); }}
            className="btn-modern btn-primary btn-lg"
          >
            Add First Candidate
          </button>
        </div>
      ) : (
        <div className="candidates-grid">
          {candidates.map((candidate) => (
            <div key={candidate._id} className="candidate-card-modern">
              <div className="candidate-header">
                <div className="candidate-photo">
                  {candidate.photoUrl ? (
                    <img src={candidate.photoUrl} alt={candidate.name} />
                  ) : (
                    <div className="photo-placeholder">
                      <IconComponent icon="profile" size="32" />
                    </div>
                  )}
                </div>
                <div className="candidate-basic-info">
                  <h3>{candidate.name}</h3>
                  <p className="candidate-role">{candidate.electionRole.replace('_', ' ')}</p>
                  <div className="party-info">
                    <span className="party-symbol">{candidate.party.symbol}</span>
                    <span className="party-name">{candidate.party.name}</span>
                  </div>
                </div>
                <div className="candidate-status">
                  <span className={`status-indicator status-${candidate.status === 'approved' ? 'success' : candidate.status === 'rejected' ? 'error' : 'info'}`}>
                    <IconComponent icon={candidate.status === 'approved' ? 'check' : candidate.status === 'rejected' ? 'error' : 'info'} size="16" />
                    <span>{candidate.status}</span>
                  </span>
                </div>
              </div>
              
              <div className="candidate-details">
                <div className="detail-row">
                  <span className="label">Election:</span>
                  <span>{candidate.election?.name || 'N/A'}</span>
                </div>
                <div className="detail-row">
                  <span className="label">Number:</span>
                  <span>{candidate.candidateNumber}</span>
                </div>
                <div className="detail-row">
                  <span className="label">Email:</span>
                  <span>{candidate.email}</span>
                </div>
                {candidate.campaignSlogan && (
                  <div className="campaign-slogan">
                    <em>"{candidate.campaignSlogan}"</em>
                  </div>
                )}
              </div>
              
              <div className="candidate-actions">
                <button 
                  onClick={() => editCandidate(candidate)}
                  className="btn-modern btn-outline btn-sm"
                >
                  <IconComponent icon="profile" size="16" />
                  Edit
                </button>
                <button 
                  onClick={() => deleteCandidate(candidate._id)}
                  className="btn-modern btn-outline btn-sm text-red-600"
                >
                  <IconComponent icon="error" size="16" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
  
  // Render add/edit form
  const renderCandidateForm = () => (
    <div className="candidate-form-container">
      <div className="form-header mb-xl">
        <button 
          onClick={() => setCurrentView('list')}
          className="btn-modern btn-outline btn-sm mb-md"
        >
          ← Back to List
        </button>
        <h2 className="font-display text-2xl">
          {editingCandidate ? 'Edit Candidate' : 'Register New Candidate'}
        </h2>
        <p className="text-gray-600">Fill in the candidate information and upload photo</p>
      </div>
      
      <div className="form-modern">
        {/* Photo Upload Section */}
        <div className="form-section mb-xl">
          <h3 className="text-lg font-semibold mb-md">📸 Candidate Photo</h3>
          <div className="photo-upload-area">
            {photoPreview ? (
              <div className="photo-preview">
                <img src={photoPreview} alt="Candidate" />
                <button 
                  onClick={() => { setPhotoPreview(null); setCandidatePhoto(null); }}
                  className="remove-photo-btn"
                >
                  ×
                </button>
              </div>
            ) : (
              <div className="upload-placeholder" onClick={() => fileInputRef.current?.click()}>
                <IconComponent icon="profile" size="48" className="mb-md text-gray-400" />
                <p>Click to upload candidate photo</p>
                <small>JPG, PNG or WebP (Max 5MB)</small>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              style={{ display: 'none' }}
            />
          </div>
        </div>
        
        {/* Basic Information */}
        <div className="form-section mb-xl">
          <h3 className="text-lg font-semibold mb-md">👤 Basic Information</h3>
          <div className="form-grid">
            <div className="form-group-modern">
              <label className="form-label-modern">Display Name *</label>
              <input
                type="text"
                name="name"
                value={candidateForm.name}
                onChange={handleInputChange}
                placeholder="e.g., John Smith"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Full Legal Name *</label>
              <input
                type="text"
                name="fullName"
                value={candidateForm.fullName}
                onChange={handleInputChange}
                placeholder="e.g., John Michael Smith"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Email Address *</label>
              <input
                type="email"
                name="email"
                value={candidateForm.email}
                onChange={handleInputChange}
                placeholder="candidate@example.com"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Phone Number *</label>
              <input
                type="tel"
                name="phone"
                value={candidateForm.phone}
                onChange={handleInputChange}
                placeholder="+1 (555) 123-4567"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Date of Birth</label>
              <input
                type="date"
                name="dateOfBirth"
                value={candidateForm.dateOfBirth}
                onChange={handleInputChange}
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Gender</label>
              <select
                name="gender"
                value={candidateForm.gender}
                onChange={handleInputChange}
                className="form-input-modern"
              >
                <option value="">Select Gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          
          <div className="form-group-modern">
            <label className="form-label-modern">Address</label>
            <textarea
              name="address"
              value={candidateForm.address}
              onChange={handleInputChange}
              placeholder="Full address"
              className="form-input-modern"
              rows="3"
            />
          </div>
        </div>
        
        {/* Election Information */}
        <div className="form-section mb-xl">
          <h3 className="text-lg font-semibold mb-md">🗳️ Election Information</h3>
          <div className="form-grid">
            <div className="form-group-modern">
              <label className="form-label-modern">Election *</label>
              <select
                name="election"
                value={candidateForm.election}
                onChange={handleInputChange}
                className="form-input-modern"
              >
                <option value="">Select Election</option>
                {elections.map(election => (
                  <option key={election._id} value={election._id}>
                    {election.name}
                  </option>
                ))}
              </select>
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Position/Role *</label>
              <select
                name="electionRole"
                value={candidateForm.electionRole}
                onChange={handleInputChange}
                className="form-input-modern"
              >
                <option value="">Select Position</option>
                {electionRoles.map(role => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Candidate Number *</label>
              <input
                type="text"
                name="candidateNumber"
                value={candidateForm.candidateNumber}
                onChange={handleInputChange}
                placeholder="e.g., 001, A1, etc."
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Election Symbol</label>
              <input
                type="text"
                name="symbol"
                value={candidateForm.symbol}
                onChange={handleInputChange}
                placeholder="e.g., 🗳️, ⭐, etc."
                className="form-input-modern"
              />
            </div>
          </div>
        </div>
        
        {/* Party Information */}
        <div className="form-section mb-xl">
          <h3 className="text-lg font-semibold mb-md">🏛️ Political Party</h3>
          <div className="party-selection mb-md">
            <label className="form-label-modern">Quick Select Common Party</label>
            <div className="party-options">
              {commonParties.map(party => (
                <button
                  key={party.name}
                  type="button"
                  onClick={() => handlePartySelect(party)}
                  className={`party-option ${candidateForm.party.name === party.name ? 'selected' : ''}`}
                  style={{ borderColor: party.color }}
                >
                  <span className="party-symbol">{party.symbol}</span>
                  <span className="party-name">{party.name}</span>
                </button>
              ))}
            </div>
          </div>
          
          <div className="form-grid">
            <div className="form-group-modern">
              <label className="form-label-modern">Party Name *</label>
              <input
                type="text"
                name="party.name"
                value={candidateForm.party.name}
                onChange={handleInputChange}
                placeholder="Party Name"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Party Symbol</label>
              <input
                type="text"
                name="party.symbol"
                value={candidateForm.party.symbol}
                onChange={handleInputChange}
                placeholder="🎯"
                className="form-input-modern"
              />
            </div>
            
            <div className="form-group-modern">
              <label className="form-label-modern">Party Color</label>
              <div className="color-input-container">
                <input
                  type="color"
                  name="party.color"
                  value={candidateForm.party.color}
                  onChange={handleInputChange}
                  className="color-input"
                />
                <input
                  type="text"
                  name="party.color"
                  value={candidateForm.party.color}
                  onChange={handleInputChange}
                  placeholder="#1e40af"
                  className="form-input-modern"
                />
              </div>
            </div>
          </div>
        </div>
        
        {/* Campaign Information */}
        <div className="form-section mb-xl">
          <h3 className="text-lg font-semibold mb-md">📢 Campaign Information</h3>
          <div className="form-group-modern">
            <label className="form-label-modern">Campaign Slogan</label>
            <input
              type="text"
              name="campaignSlogan"
              value={candidateForm.campaignSlogan}
              onChange={handleInputChange}
              placeholder="Your campaign slogan"
              className="form-input-modern"
              maxLength="200"
            />
          </div>
          
          <div className="form-group-modern">
            <label className="form-label-modern">Campaign Description</label>
            <textarea
              name="campaignDescription"
              value={candidateForm.campaignDescription}
              onChange={handleInputChange}
              placeholder="Brief description of campaign goals and platform"
              className="form-input-modern"
              rows="4"
              maxLength="2000"
            />
          </div>
        </div>
        
        {/* Actions */}
        <div className="form-actions">
          <button 
            onClick={() => setCurrentView('list')}
            className="btn-modern btn-outline btn-lg"
          >
            Cancel
          </button>
          <button 
            onClick={submitCandidate}
            disabled={isLoading}
            className="btn-modern btn-primary btn-lg"
          >
            {isLoading ? (
              <span className="flex items-center gap-sm">
                <div className="spinner-modern"></div>
                {editingCandidate ? 'Updating...' : 'Registering...'}
              </span>
            ) : (
              <span className="flex items-center gap-sm">
                <IconComponent icon="check" size="20" />
                {editingCandidate ? 'Update Candidate' : 'Register Candidate'}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
  
  return (
    <div className="candidate-management-container">
      <div className="management-header">
        <div className="flex justify-between items-center mb-lg">
          <div>
            <h1 className="font-display text-3xl">Candidate Management</h1>
            <p className="text-gray-600">Manage candidates for all elections</p>
          </div>
          {onClose && (
            <button onClick={onClose} className="btn-modern btn-outline btn-sm">
              ✕ Close
            </button>
          )}
        </div>
        
        {/* Navigation Tabs */}
        <div className="tabs-navigation">
          <button 
            onClick={() => setCurrentView('list')}
            className={`tab-button ${currentView === 'list' ? 'active' : ''}`}
          >
            <IconComponent icon="ballot" size="16" />
            Candidates List
          </button>
          <button 
            onClick={() => { resetForm(); setCurrentView('add'); }}
            className={`tab-button ${currentView === 'add' ? 'active' : ''}`}
          >
            <IconComponent icon="profile" size="16" />
            {editingCandidate ? 'Edit Candidate' : 'Add Candidate'}
          </button>
        </div>
      </div>
      
      {/* Status Messages */}
      {error && (
        <div className="alert-modern alert-error">
          <IconComponent icon="error" size="20" />
          <span>{error}</span>
        </div>
      )}
      
      {success && (
        <div className="alert-modern alert-success">
          <IconComponent icon="check" size="20" />
          <span>{success}</span>
        </div>
      )}
      
      {/* Main Content */}
      <div className="management-content">
        {currentView === 'list' && renderCandidateList()}
        {currentView === 'add' && renderCandidateForm()}
      </div>
    </div>
  );
};

export default CandidateManagement;

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import { toast } from 'react-toastify';
import './AdminManageCandidates.css';

const AdminManageCandidates = () => {
  const [candidates, setCandidates] = useState([]);
  const [elections, setElections] = useState([]);
  const [allElections, setAllElections] = useState([]); // Store all elections for reference
  const [electionStats, setElectionStats] = useState({ total: 0, active: 0 });
  const [loading, setLoading] = useState(false);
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
  const [showForm, setShowForm] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState(null);
  const [formData, setFormData] = useState({
    // Required by backend
    name: '',
    fullName: '',
    dateOfBirth: '',
    gender: 'male',
    email: '',
    phone: '',
    address: '',
    electionRole: '',
    candidateNumber: '',
    symbol: '',
    electionId: '',
    party: {
      name: '',
      symbol: '',
      color: '#ffffff'
    }
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  // Fetch elections and candidates
  useEffect(() => {
    fetchElections();
    fetchCandidates();
  }, []);

  const fetchElections = async () => {
    try {
      const response = await axios.get(API_CONFIG.getUrl('/api/election'), 
        API_CONFIG.getAuthConfig()
      );
      
      console.log('📊 Elections API response:', response.data);
      
      const allElections = response.data.elections || response.data;
      
      // Filter to only show elections that are currently active or can accept candidates
      const availableElections = allElections.filter(election => {
        const now = new Date();
        const startTime = new Date(election.startTime);
        const endTime = new Date(election.endTime);
        
        console.log('🔍 DETAILED Election analysis:', {
          name: election.name,
          status: election.status,
          computedStatus: election.computedStatus,
          isCurrentlyActive: election.isCurrentlyActive,
          hasEnded: election.hasEnded,
          startTime: election.startTime,
          endTime: election.endTime,
          now: now.toISOString(),
          startParsed: startTime.toISOString(),
          endParsed: endTime.toISOString(),
          currentlyActive: (startTime <= now && endTime >= now),
          hasStarted: startTime <= now,
          hasActuallyEnded: endTime < now
        });
        
        // Show elections that are currently active, scheduled to start, or even those marked as active (less restrictive)
        const manuallyActive = (startTime <= now && endTime >= now);
        const shouldInclude = election.isCurrentlyActive || 
                             election.computedStatus === 'active' || 
                             election.computedStatus === 'scheduled' ||
                             (election.status === 'active' && !election.hasEnded) || // fallback for older data but exclude ended ones
                             manuallyActive || // Manual time-based check
                             election.status === 'active'; // Even more permissive - show any active status
        
        console.log('🔍 Election included:', shouldInclude, '(manuallyActive:', manuallyActive, ')');
        return shouldInclude;
      });
      
      // Set election statistics
      setElectionStats({
        total: allElections.length,
        active: response.data.activeCount || allElections.filter(e => e.isCurrentlyActive).length,
        available: availableElections.length
      });
      
      console.log('📊 Available elections for candidates:', {
        total: allElections.length,
        available: availableElections.length,
        activeCount: response.data.activeCount
      });
      
      setAllElections(allElections);
      setElections(availableElections);
    } catch (error) {
      console.error('Error fetching elections:', error);
      toast.error('Failed to fetch elections');
    }
  };

  const fetchCandidates = async () => {
    setLoading(true);
    try {
      const response = await axios.get(API_CONFIG.getUrl('/api/admin/candidates'), 
        API_CONFIG.getAuthConfig()
      );
      setCandidates(response.data.data);
    } catch (error) {
      console.error('Error fetching candidates:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name.startsWith('party.')) {
      const partyField = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        party: {
          ...prev.party,
          [partyField]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      console.log('📷 Photo file selected:', {
        name: file.name,
        size: file.size,
        type: file.type
      });
      
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        toast.error('Invalid file type. Please select a JPEG, PNG, or WebP image.');
        return;
      }
      
      // Validate file size (5MB limit)
      const maxSize = 5 * 1024 * 1024; // 5MB
      if (file.size > maxSize) {
        toast.error('File size too large. Please select an image smaller than 5MB.');
        return;
      }
      
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
      console.log('📷 Photo preview URL created');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Client-side validation to match backend requirements
      const requiredFields = [
        'name', 'fullName', 'dateOfBirth', 'gender', 'email', 'phone',
        'address', 'electionRole', 'candidateNumber', 'symbol', 'electionId'
      ];
      const missing = requiredFields.filter((f) => !formData[f] || String(formData[f]).trim() === '');

      const partyMissing = [];
      if (!formData.party || !formData.party.name) partyMissing.push('party.name');
      if (!formData.party || !formData.party.symbol) partyMissing.push('party.symbol');
      if (!formData.party || !formData.party.color) partyMissing.push('party.color');

      if (missing.length || partyMissing.length) {
        toast.error(`Please fill required fields: ${[...missing, ...partyMissing].join(', ')}`);
        setLoading(false);
        return;
      }

      // Basic email/phone checks
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        toast.error('Please enter a valid email');
        setLoading(false);
        return;
      }
      const phoneRegex = /^\+?[0-9]{7,15}$/;
      if (!phoneRegex.test(formData.phone)) {
        toast.error('Please enter a valid phone number');
        setLoading(false);
        return;
      }
      
      // Validate party color format
      const hexColorRegex = /^#[0-9A-F]{6}$/i;
      if (formData.party?.color && !hexColorRegex.test(formData.party.color)) {
        toast.error('Party color must be a valid hex color (e.g., #FF0000)');
        setLoading(false);
        return;
      }
      
      // Validate date format
      if (formData.dateOfBirth) {
        const date = new Date(formData.dateOfBirth);
        if (isNaN(date.getTime())) {
          toast.error('Please enter a valid date of birth');
          setLoading(false);
          return;
        }
      }

      // Clean up data for backend submission
      const submitData = {
        ...formData,
        electionId: formData.electionId, // Backend expects 'electionId' field
        // Ensure party object has all required fields
        party: {
          name: formData.party?.name || '',
          symbol: formData.party?.symbol || '',
          color: formData.party?.color || '#000000'
        },
        // Ensure all fields are properly formatted
        name: formData.name?.trim() || '',
        fullName: formData.fullName?.trim() || '',
        email: formData.email?.toLowerCase().trim() || '',
        phone: formData.phone?.trim() || '',
        address: formData.address?.trim() || '',
        symbol: formData.symbol?.trim() || '',
        candidateNumber: formData.candidateNumber?.trim() || ''
      };
      
      console.log('📝 Submitting candidate form...', {
        editingCandidate: !!editingCandidate,
        hasPhoto: !!photoFile,
        originalFormData: formData,
        convertedSubmitData: submitData
      });
      
      // Detailed validation of submit data
      console.log('🔍 Submit data validation:', {
        hasAllRequiredFields: {
          name: !!submitData.name,
          fullName: !!submitData.fullName,
          dateOfBirth: !!submitData.dateOfBirth,
          gender: !!submitData.gender,
          email: !!submitData.email,
          phone: !!submitData.phone,
          address: !!submitData.address,
          electionRole: !!submitData.electionRole,
          candidateNumber: !!submitData.candidateNumber,
          symbol: !!submitData.symbol,
          electionId: !!submitData.electionId
        },
        partyData: submitData.party,
        electionId: submitData.electionId
      });

      if (editingCandidate) {
        // Update candidate (JSON)
        console.log('📝 Updating candidate:', editingCandidate._id);
        await axios.put(
          API_CONFIG.getUrl(`/api/admin/candidates/${editingCandidate._id}`),
          submitData,
          {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`,
              'Content-Type': 'application/json'
            }
          }
        );

        // Optional photo upload after update
        if (photoFile) {
          console.log('📷 Uploading candidate photo...');
          const photoForm = new FormData();
          photoForm.append('photo', photoFile);
          
          const uploadResponse = await axios.post(
            API_CONFIG.getUrl(`/api/admin/candidates/${editingCandidate._id}/photo`),
            photoForm,
            {
              headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
                // Don't set Content-Type for FormData - let browser set it
              }
            }
          );
          console.log('📷 Photo upload response:', uploadResponse.data);
        }
      } else {
        // Create candidate (JSON)
        console.log('📝 Creating new candidate...');
        const createRes = await axios.post(
          API_CONFIG.getUrl('/api/admin/candidates/register'),
          submitData,
          {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`,
              'Content-Type': 'application/json'
            }
          }
        );

        console.log('📝 Candidate creation response:', createRes.data);
        const newId = createRes.data?.data?.candidateId;
        
        if (photoFile && newId) {
          console.log('📷 Uploading photo for new candidate:', newId);
          const photoForm = new FormData();
          photoForm.append('photo', photoFile);
          
          const uploadResponse = await axios.post(
            API_CONFIG.getUrl(`/api/admin/candidates/${newId}/photo`),
            photoForm,
            {
              headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
                // Don't set Content-Type for FormData - let browser set it
              }
            }
          );
          console.log('📷 Photo upload response:', uploadResponse.data);
        } else if (photoFile && !newId) {
          console.warn('📷 Photo file provided but no candidate ID received');
          toast.warn('Candidate created but photo upload failed - candidate ID not received');
        }
      }

      toast.success(`✅ Candidate ${editingCandidate ? 'updated' : 'created'} successfully!`);
      resetForm();
      setShowForm(false);
      fetchCandidates();
    } catch (error) {
      console.error('❌ Error submitting candidate:', error);
      console.error('❌ Error response data:', error.response?.data);
      console.error('❌ Error status:', error.response?.status);
      
      let errorMessage = `Failed to ${editingCandidate ? 'update' : 'create'} candidate`;
      
      if (error.response?.data?.message) {
        errorMessage += `: ${error.response.data.message}`;
      } else if (error.response?.data?.errors) {
        errorMessage += `: ${error.response.data.errors.join(', ')}`;
      } else if (error.message) {
        errorMessage += `: ${error.message}`;
      }
      
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (candidate) => {
    setEditingCandidate(candidate);
    setFormData({
      name: candidate.name,
      fullName: candidate.fullName || candidate.name,
      dateOfBirth: candidate.formattedDateOfBirth || (candidate.dateOfBirth ? candidate.dateOfBirth.split('T')[0] : ''),
      gender: candidate.gender || 'male',
      email: candidate.email || '',
      phone: candidate.phone || '',
      address: candidate.address || '',
      electionRole: candidate.electionRole,
      candidateNumber: candidate.candidateNumber,
      symbol: candidate.symbol || '',
      electionId: candidate.electionId || 
                  (typeof candidate.election === 'object' && candidate.election ? candidate.election._id : candidate.election) || '',
      party: candidate.party || { name: '', symbol: '', color: '#000000' }
    });
    
    if (candidate.photoUrl) {
      setPhotoPreview(`${API_CONFIG.BASE_URL}${candidate.photoUrl}`);
      console.log('📷 Setting photo preview for editing:', candidate.photoUrl);
    }
    
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this candidate?')) {
      try {
        await axios.delete(API_CONFIG.getUrl(`/api/admin/candidates/${id}`), {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }, API_CONFIG.AXIOS_CONFIG);
        toast.success('Candidate deleted successfully');
        fetchCandidates();
      } catch (error) {
        console.error('Error deleting candidate:', error);
        toast.error('Error deleting candidate');
      }
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      fullName: '',
      dateOfBirth: '',
      gender: 'male',
      email: '',
      phone: '',
      address: '',
      electionRole: '',
      candidateNumber: '',
      symbol: '',
      electionId: '',
      party: {
        name: '',
        symbol: '',
        color: '#ffffff'
      }
    });
    setPhotoFile(null);
    setPhotoPreview(null);
    setEditingCandidate(null);
  };

  return (
    <div className="admin-candidates-container">
      <div className="header">
        <div className="header-info">
          <h1>Manage Candidates</h1>
          <div className="election-stats">
            <span className="stat-item">
              🗓️ {electionStats.total} Total Elections
            </span>
            <span className="stat-item active">
              🟢 {electionStats.active} Currently Active
            </span>
            <span className="stat-item available">
              📝 {electionStats.available} Available for Candidates
            </span>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          Add New Candidate
        </button>
      </div>

      {showForm && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>{editingCandidate ? 'Edit Candidate' : 'Add New Candidate'}</h2>
            <form onSubmit={handleSubmit} className="candidate-form">
              <div className="form-grid">
                <div className="form-group">
                  <label>Candidate Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Date of Birth *</label>
                  <input
                    type="date"
                    name="dateOfBirth"
                    value={formData.dateOfBirth}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Gender *</label>
                  <select
                    name="gender"
                    value={formData.gender}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Phone *</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Address *</label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Candidate Number *</label>
                  <input
                    type="text"
                    name="candidateNumber"
                    value={formData.candidateNumber}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Party Name *</label>
                  <input
                    type="text"
                    name="party.name"
                    value={formData.party.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Party Symbol *</label>
                  <input
                    type="text"
                    name="party.symbol"
                    value={formData.party.symbol}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Ballot Symbol *</label>
                  <input
                    type="text"
                    name="symbol"
                    value={formData.symbol}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Party Color *</label>
                  <input
                    type="color"
                    name="party.color"
                    value={formData.party.color}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Election * {elections.length > 0 && <span className="election-count">({elections.length} available)</span>}</label>
                  <select
                    name="electionId"
                    value={formData.electionId}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="">Select Election</option>
                    {elections.length > 0 ? (
                      elections.map(election => {
                        const statusIcon = election.isCurrentlyActive ? '🟢' : 
                                         election.computedStatus === 'scheduled' ? '🟡' : '⚪';
                        const statusText = election.computedStatus || election.status;
                        return (
                          <option key={election._id} value={election._id}>
                            {statusIcon} {election.name} ({statusText})
                          </option>
                        );
                      })
                    ) : (
                      <option value="" disabled>No active elections available</option>
                    )}
                  </select>
                  {elections.length === 0 && (
                    <div className="election-warning">
                      ⚠️ No active elections found. Please create an active election first.
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label>Election Role *</label>
                  <select
                    name="electionRole"
                    value={formData.electionRole}
                    onChange={handleInputChange}
                    required
                  >
                    {electionRoles.map(role => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Photo</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                  />
                  {photoPreview && (
                    <img src={photoPreview} alt="Preview" className="photo-preview" />
                  )}
                </div>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn btn-primary">
                  {editingCandidate ? 'Update' : 'Register'} Candidate
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="candidates-list">
        {loading ? (
          <div className="loading">Loading candidates...</div>
        ) : (
          <table className="candidates-table">
                <thead>
                  <tr>
                    <th>Photo</th>
                    <th>Name</th>
                    <th>Candidate #</th>
                    <th>Party</th>
                    <th>Role</th>
                    <th>Election</th>
                    <th>Actions</th>
                  </tr>
                </thead>
            <tbody>
              {candidates.length > 0 ? (
                candidates.map(candidate => {
                  // Handle populated election object from backend
                  let election = null;
                  if (candidate.election) {
                    if (typeof candidate.election === 'object' && candidate.election._id) {
                      // Election is populated as an object
                      election = candidate.election;
                    } else {
                      // Election is just an ID, find it in elections array
                      election = elections.find(e => e._id === candidate.election);
                    }
                  } else if (candidate.electionId) {
                    // Fallback to electionId field
                    election = elections.find(e => e._id === candidate.electionId);
                  }
                  
                  return (
                    <tr key={candidate._id}>
                      <td>
                        {candidate.photoUrl ? (
                          <img
                            src={`${API_CONFIG.BASE_URL}${candidate.photoUrl}`}
                            alt={candidate.name}
                            className="candidate-photo-small"
                            onError={(e) => {
                              console.warn('Failed to load candidate photo:', candidate.photoUrl);
                              e.target.src = '/placeholder-avatar.png';
                              e.target.onerror = null;
                            }}
                          />
                        ) : (
                          <div className="candidate-photo-placeholder">
                            📷 No Photo
                          </div>
                        )}
                      </td>
                      <td>{candidate.name}</td>
                      <td>{candidate.candidateNumber}</td>
                      <td>
                        <div className="party-info">
                          <span
                            className="party-color"
                            style={{ backgroundColor: candidate.party?.color || '#cccccc' }}
                          ></span>
                          {candidate.party?.name || candidate.party || 'Independent'}
                        </div>
                      </td>
                      <td>{candidate.electionRole ? candidate.electionRole.replace('_', ' ').toUpperCase() : (candidate.position || 'N/A')}</td>
                      <td>{election ? election.name : 'Unknown'}</td>
                       <td>
                        <button
                          className="btn-small btn-secondary"
                          onClick={() => handleEdit(candidate)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn-small btn-danger"
                          onClick={() => handleDelete(candidate._id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                   <td colSpan="7" className="no-candidates">
                     No candidates registered yet.
                   </td>
                 </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AdminManageCandidates;

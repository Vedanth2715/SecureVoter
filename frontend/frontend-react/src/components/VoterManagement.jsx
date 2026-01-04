import React, { useState, useEffect } from 'react';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import './VoterManagement.css';

const VoterManagement = () => {
  const [voters, setVoters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    fetchVoters();
  }, []);

  const fetchVoters = async () => {
    try {
      setLoading(true);
      setError('');
      
      const response = await axios.get(
        API_CONFIG.getUrl('/api/admin/voters'),
        API_CONFIG.getAdminAuthConfig()
      );
      
      if (response.data.success) {
        setVoters(response.data.data || response.data.voters || []);
      } else {
        setError('Failed to fetch voters');
      }
    } catch (err) {
      console.error('Error fetching voters:', err);
      setError(err.response?.data?.message || 'Failed to load voters');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteVoter = async (voterId, voterName) => {
    try {
      setDeleteLoading(true);
      
      const response = await axios.delete(
        API_CONFIG.getUrl(`/api/admin/voters/${voterId}`),
        API_CONFIG.getAdminAuthConfig()
      );
      
      if (response.data.success) {
        // Remove voter from state
        setVoters(prev => prev.filter(voter => voter._id !== voterId));
        setShowDeleteConfirm(null);
        // Show success message or toast
        console.log(`Voter ${voterName} deleted successfully`);
      } else {
        setError('Failed to delete voter');
      }
    } catch (err) {
      console.error('Error deleting voter:', err);
      setError(err.response?.data?.message || 'Failed to delete voter');
    } finally {
      setDeleteLoading(false);
    }
  };

  const confirmDelete = (voter) => {
    setShowDeleteConfirm(voter);
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(null);
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      pending: { className: 'status-pending', text: 'Pending' },
      approved: { className: 'status-approved', text: 'Approved' },
      rejected: { className: 'status-rejected', text: 'Rejected' }
    };
    
    const statusInfo = statusMap[status] || { className: 'status-unknown', text: status };
    
    return (
      <span className={`status-badge ${statusInfo.className}`}>
        {statusInfo.text}
      </span>
    );
  };

  const filteredVoters = voters.filter(voter => {
    const matchesSearch = searchTerm === '' || 
      voter.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      voter.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      voter.phone.includes(searchTerm) ||
      voter.idNumber.includes(searchTerm);
    
    const matchesStatus = statusFilter === 'all' || voter.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="voter-management">
        <div className="loading">Loading voters...</div>
      </div>
    );
  }

  return (
    <div className="voter-management">
      <div className="voter-management-header">
        <h2>👥 Registered Voters</h2>
        <button onClick={fetchVoters} className="refresh-btn">
          🔄 Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Filters */}
      <div className="filters-section">
        <div className="search-section">
          <input
            type="text"
            placeholder="Search by name, email, phone, or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>
        
        <div className="filter-section">
          <label>Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="status-filter"
          >
            <option value="all">All Voters</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Voters Table */}
      <div className="voters-table-container">
        <table className="voters-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>ID Number</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Status</th>
              <th>Face Registered</th>
              <th>Registration Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredVoters.length === 0 ? (
              <tr>
                <td colSpan="8" className="no-voters">
                  {searchTerm || statusFilter !== 'all' ? 'No voters match the current filters' : 'No voters registered yet'}
                </td>
              </tr>
            ) : (
              filteredVoters.map(voter => (
                <tr key={voter._id}>
                  <td className="voter-name">
                    <strong>{voter.name}</strong>
                  </td>
                  <td className="voter-id">
                    <span className="id-badge">{voter.idNumber}</span>
                    <small className="id-type">{voter.idType}</small>
                  </td>
                  <td className="voter-email">{voter.email}</td>
                  <td className="voter-phone">{voter.phone}</td>
                  <td className="voter-status">
                    {getStatusBadge(voter.status)}
                  </td>
                  <td className="face-status">
                    {voter.faceRegistered ? (
                      <span className="face-registered">✅ Yes</span>
                    ) : (
                      <span className="face-not-registered">❌ No</span>
                    )}
                  </td>
                  <td className="registration-date">
                    {new Date(voter.registrationDate || voter.createdAt).toLocaleDateString()}
                  </td>
                  <td className="voter-actions">
                    <div className="action-buttons">
                      <button
                        onClick={() => confirmDelete(voter)}
                        className="delete-btn"
                        title={`Delete ${voter.name}`}
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="modal-overlay">
          <div className="delete-confirmation-modal">
            <h3>⚠️ Confirm Voter Deletion</h3>
            <div className="confirmation-content">
              <p>Are you sure you want to delete this voter?</p>
              
              <div className="voter-details">
                <strong>Name:</strong> {showDeleteConfirm.name}<br />
                <strong>ID:</strong> {showDeleteConfirm.idNumber}<br />
                <strong>Email:</strong> {showDeleteConfirm.email}<br />
                <strong>Phone:</strong> {showDeleteConfirm.phone}
              </div>
              
              <div className="warning-text">
                <strong>Warning:</strong> This action cannot be undone. All biometric data 
                and voter records will be permanently removed from the system.
              </div>
            </div>
            
            <div className="modal-actions">
              <button
                onClick={cancelDelete}
                className="cancel-btn"
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteVoter(showDeleteConfirm._id, showDeleteConfirm.name)}
                className="confirm-delete-btn"
                disabled={deleteLoading}
              >
                {deleteLoading ? 'Deleting...' : 'Delete Voter'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Summary Statistics */}
      <div className="voter-summary">
        <div className="summary-stats">
          <div className="stat-item">
            <span className="stat-label">Total Voters:</span>
            <span className="stat-value">{voters.length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Approved:</span>
            <span className="stat-value approved">{voters.filter(v => v.status === 'approved').length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Pending:</span>
            <span className="stat-value pending">{voters.filter(v => v.status === 'pending').length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Face Registered:</span>
            <span className="stat-value">{voters.filter(v => v.faceRegistered).length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VoterManagement;

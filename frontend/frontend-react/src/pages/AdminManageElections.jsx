// src/pages/AdminManageElections.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from 'react-router-dom';
import axios from "axios";
import { toast } from 'react-toastify';
import API_CONFIG from '../services/apiConfig';
import './AdminManageElections.css';

export default function AdminManageElections() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  // Candidate selection removed as per requirement
  const [elections, setElections] = useState([]);
  const [ongoingElections, setOngoingElections] = useState([]);
  const [upcomingElections, setUpcomingElections] = useState([]);
  const [completedElections, setCompletedElections] = useState([]);
  const [draftElections, setDraftElections] = useState([]);
  const [archivedElections, setArchivedElections] = useState([]);
  const [editingElectionId, setEditingElectionId] = useState(null);

  const handleCreateElection = async () => {
    if (!title || !description || !startTime || !endTime) {
      toast.error("Please enter all required fields");
      return;
    }

    try {
      if (editingElectionId) {
        // Update existing election
        console.log('Updating election:', editingElectionId);
        await axios.put(API_CONFIG.getUrl(`/api/election/${editingElectionId}`), {
          name: title,
          description,
          startTime,
          endTime
        }, API_CONFIG.getAuthConfig());
        toast.success("Election updated successfully!");
        setEditingElectionId(null);
      } else {
        // Create new election
        await axios.post(API_CONFIG.getUrl('/api/election'), {
          name: title,
          description,
          startTime,
          endTime
        }, API_CONFIG.getAuthConfig());
        toast.success("Election created successfully!");
      }
      
      // Clear form
      setTitle("");
      setDescription("");
      setStartTime("");
      setEndTime("");
      fetchElections();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || `Error ${editingElectionId ? 'updating' : 'creating'} election`);
    }
  };

  const fetchElections = async () => {
    try {
      const res = await axios.get(API_CONFIG.getUrl('/api/election'), API_CONFIG.getAuthConfig());
      const items = res.data?.elections || [];
      
      console.log('🗳️ Elections API response:', res.data);
      console.log('🗳️ Elections found:', items.length);
      
      setElections(items);
      
      // Categorize elections as draft, ongoing, upcoming, completed, or archived
      const now = new Date();
      const ongoing = [];
      const upcoming = [];
      const completed = [];
      const draft = [];
      const archived = [];
      
      items.forEach(election => {
        const startDate = new Date(election.startTime);
        const endDate = new Date(election.endTime);
        
        console.log('🔍 Election analysis:', {
          name: election.name,
          status: election.status,
          computedStatus: election.computedStatus,
          isCurrentlyActive: election.isCurrentlyActive,
          isPaused: election.isPaused,
          startTime: election.startTime,
          endTime: election.endTime,
          startParsed: startDate,
          endParsed: endDate,
          now: now,
          hasStarted: startDate <= now,
          hasEnded: endDate < now
        });
        
        // First check if it's archived
        if (election.status === 'archived') {
          archived.push(election);
        } else if (election.status === 'draft') {
          draft.push(election);
        } else if (endDate < now) {
          // Election has ended
          completed.push(election);
        } else if (startDate <= now && endDate >= now && election.status === 'active') {
          // Election is currently active
          ongoing.push(election);
        } else if (startDate > now && election.status === 'active') {
          // Election hasn't started yet but is active
          upcoming.push(election);
        }
      });
      
      console.log('🗺️ Election categories:', {
        draft: draft.length,
        ongoing: ongoing.length,
        upcoming: upcoming.length,
        completed: completed.length,
        archived: archived.length
      });
      
      setDraftElections(draft);
      setOngoingElections(ongoing);
      setUpcomingElections(upcoming);
      setCompletedElections(completed);
      setArchivedElections(archived);
    } catch (error) {
      console.error('❌ Error fetching elections:', error);
    }
  };

  useEffect(() => {
    fetchElections();
  }, []);
  
  const handlePauseElection = async (electionId, electionName) => {
    try {
      const response = await axios.post(
        API_CONFIG.getUrl(`/api/election/${electionId}/pause-toggle`),
        {},
        API_CONFIG.getAuthConfig()
      );
      
      if (response.data.success) {
        toast.success(`Election "${electionName}" has been ${response.data.isPaused ? 'paused' : 'resumed'}.`);
        fetchElections(); // Refresh the list
      } else {
        toast.error('Failed to toggle election status.');
      }
    } catch (error) {
      console.error('Error toggling election pause:', error);
      toast.error(error.response?.data?.message || 'Error toggling election status.');
    }
  };
  
  const handleViewResults = async (electionId, electionName) => {
    try {
      console.log(`📊 Navigating to results for: ${electionName} (ID: ${electionId})`);
      
      // Navigate to the admin results page with election ID as query parameter
      navigate(`/admin/results?electionId=${electionId}`);
    } catch (error) {
      console.error('❌ Error navigating to results:', error);
      toast.error('Error navigating to results page.');
    }
  };
  
  const handleEditElection = async (electionId, electionName) => {
    try {
      // Find the election to edit
      const electionToEdit = elections.find(e => e._id === electionId);
      if (!electionToEdit) {
        toast.error('Election not found');
        return;
      }
      
      // Pre-fill the form with existing data
      setTitle(electionToEdit.name);
      setDescription(electionToEdit.description);
      
      // Convert dates to datetime-local format
      const startDateTime = new Date(electionToEdit.startTime);
      const endDateTime = new Date(electionToEdit.endTime);
      
      setStartTime(startDateTime.toISOString().slice(0, 16));
      setEndTime(endDateTime.toISOString().slice(0, 16));
      
      // Store the editing election ID for update instead of create
      setEditingElectionId(electionId);
      
      // Scroll to form
      document.querySelector('.elections-form').scrollIntoView({ behavior: 'smooth' });
      
      // Remove verbose alert - user can see form is pre-filled
    } catch (error) {
      console.error('Error setting up edit:', error);
      toast.error('Error setting up edit form.');
    }
  };
  
  const handleDeleteElection = async (electionId, electionName) => {
    if (window.confirm(`Are you sure you want to delete the election "${electionName}"?`)) {
      try {
        const response = await axios.delete(
          API_CONFIG.getUrl(`/api/election/${electionId}`),
          API_CONFIG.getAuthConfig()
        );
        
        if (response.data.success) {
          toast.success(`Election "${electionName}" has been deleted.`);
          fetchElections(); // Refresh the list
        } else {
          toast.error('Failed to delete election.');
        }
      } catch (error) {
        console.error('Error deleting election:', error);
        toast.error(error.response?.data?.message || 'Error deleting election.');
      }
    }
  };
  
  const handleArchiveElection = async (electionId, electionName) => {
    if (window.confirm(`Are you sure you want to archive the election "${electionName}"? This will move it to archived status and hide it from active lists.`)) {
      try {
        console.log('📦 Archiving election:', { electionId, electionName });
        
        const response = await axios.put(
          API_CONFIG.getUrl(`/api/election/${electionId}`),
          { status: 'archived' },
          API_CONFIG.getAuthConfig()
        );
        
        if (response.data.success) {
          toast.success(`Election "${electionName}" has been archived.`);
          fetchElections(); // Refresh the list
        } else {
          toast.error('Failed to archive election.');
        }
      } catch (error) {
        console.error('❌ Error archiving election:', error);
        toast.error(error.response?.data?.message || 'Error archiving election.');
      }
    }
  };
  
  const handleActivateElection = async (electionId, electionName) => {
    console.log('🔄 Attempting to activate election:', { electionId, electionName });
    
    if (window.confirm(`Are you sure you want to activate the election "${electionName}"? This will make it available for candidates and voters.`)) {
      try {
        console.log('🚀 Sending activation request...', {
          url: API_CONFIG.getUrl(`/api/election/${electionId}`),
          data: { status: 'active' }
        });
        
        const response = await axios.put(
          API_CONFIG.getUrl(`/api/election/${electionId}`),
          { status: 'active' },
          API_CONFIG.getAuthConfig()
        );
        
        console.log('✅ Activation response:', response.data);
        
        if (response.data.success) {
          toast.success(`Election "${electionName}" has been activated!`);
          fetchElections(); // Refresh the list
        } else {
          toast.error('Failed to activate election.');
          console.error('❌ Activation failed:', response.data);
        }
      } catch (error) {
        console.error('❌ Error activating election:', error);
        console.error('❌ Error response:', error.response?.data);
        toast.error(error.response?.data?.message || 'Error activating election.');
      }
    } else {
      console.log('🚫 User cancelled activation');
    }
  };

  return (
    <div className="admin-elections-container">
      <div className="admin-elections-header">
        <h1>Manage Elections</h1>
      </div>
      
      <div className="elections-form">
        <div className="form-group">
          <label htmlFor="election-title">Election Title</label>
          <input
            id="election-title"
            type="text"
            placeholder="Enter election title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="form-input"
          />
        </div>

        <div className="form-group">
          <label htmlFor="election-description">Description</label>
          <input
            id="election-description"
            type="text"
            placeholder="Enter description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="form-input"
          />
        </div>
        
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="election-start">Start Date/Time</label>
            <input
              id="election-start"
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="form-input"
            />
          </div>
          <div className="form-group">
            <label htmlFor="election-end">End Date/Time</label>
            <input
              id="election-end"
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="form-input"
            />
          </div>
        </div>

        {/* Candidate selection removed */}
        
        <div className="form-buttons">
          <button onClick={handleCreateElection} className="create-button">
            {editingElectionId ? 'Update Election' : 'Create Election'}
          </button>
          {editingElectionId && (
            <button 
              onClick={() => {
                setEditingElectionId(null);
                setTitle("");
                setDescription("");
                setStartTime("");
                setEndTime("");
              }} 
              className="cancel-button"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </div>

      <div className="elections-list-section">
        <h2>Draft Elections</h2>
        {draftElections.length > 0 ? (
          <ul className="elections-list draft">
            {draftElections.map((election, index) => (
              <li key={election._id || index} className="election-item draft">
                <div>
                  <div className="election-title">{election.name}</div>
                  <div className="election-candidates">{election.description}</div>
                  <div className="election-dates">
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </div>
                  <div className="election-status">Status: <span className="status-draft">Draft</span></div>
                </div>
                <div className="election-actions">
                  <button 
                    className="activate-button"
                    onClick={() => handleActivateElection(election._id, election.name)}
                  >
                    Activate
                  </button>
                  <button 
                    className="edit-button"
                    onClick={() => handleEditElection(election._id, election.name)}
                  >
                    Edit
                  </button>
                  <button 
                    className="delete-button"
                    onClick={() => handleDeleteElection(election._id, election.name)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-elections">No draft elections</p>
        )}

        <h2>Ongoing Elections</h2>
        {ongoingElections.length > 0 ? (
          <ul className="elections-list ongoing">
            {ongoingElections.map((election, index) => (
              <li key={election._id || index} className="election-item ongoing">
                <div>
                  <div className="election-title">{election.name}</div>
                  <div className="election-candidates">{election.description}</div>
                  <div className="election-dates">
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </div>
                  <div className="election-status">Status: <span className="status-active">Active</span></div>
                </div>
                <div className="election-actions">
                  <button 
                    className="pause-button"
                    onClick={() => handlePauseElection(election._id, election.name)}
                    title={election.isPaused ? 'Resume Election' : 'Pause Election'}
                  >
                    {election.isPaused ? '▶️ Resume' : '⏸️ Pause'}
                  </button>
                  <button 
                    className="view-button"
                    onClick={() => handleViewResults(election._id, election.name)}
                    title="View Election Results"
                  >
                    📈 Results
                  </button>
                  <button 
                    className="delete-button"
                    onClick={() => handleDeleteElection(election._id, election.name)}
                    title="Delete Election"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-elections">No ongoing elections</p>
        )}

        <h2>Upcoming Elections</h2>
        {upcomingElections.length > 0 ? (
          <ul className="elections-list upcoming">
            {upcomingElections.map((election, index) => (
              <li key={election._id || index} className="election-item upcoming">
                <div>
                  <div className="election-title">{election.name}</div>
                  <div className="election-candidates">{election.description}</div>
                  <div className="election-dates">
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </div>
                  <div className="election-status">Status: <span className="status-upcoming">Upcoming</span></div>
                </div>
                <div className="election-actions">
                  <button 
                    className="edit-button"
                    onClick={() => handleEditElection(election._id, election.name)}
                    title="Edit Election Details"
                  >
                    ✏️ Edit
                  </button>
                  <button 
                    className="delete-button"
                    onClick={() => handleDeleteElection(election._id, election.name)}
                    title="Delete Election"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-elections">No upcoming elections</p>
        )}

        <h2>Completed Elections</h2>
        {completedElections.length > 0 ? (
          <ul className="elections-list completed">
            {completedElections.map((election, index) => (
              <li key={election._id || index} className="election-item completed">
                <div>
                  <div className="election-title">{election.name}</div>
                  <div className="election-candidates">{election.description}</div>
                  <div className="election-dates">
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </div>
                  <div className="election-status">Status: <span className="status-completed">Completed</span></div>
                </div>
                <div className="election-actions">
                  <button 
                    className="view-button"
                    onClick={() => handleViewResults(election._id, election.name)}
                    title="View Election Results"
                  >
                    📈 View Results
                  </button>
                  <button 
                    className="archive-button"
                    onClick={() => handleArchiveElection(election._id, election.name)}
                    title="Archive Election"
                  >
                    📦 Archive
                  </button>
                  <button 
                    className="delete-button"
                    onClick={() => handleDeleteElection(election._id, election.name)}
                    title="Delete Election Permanently"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-elections">No completed elections</p>
        )}

        <h2>Archived Elections</h2>
        {archivedElections.length > 0 ? (
          <ul className="elections-list archived">
            {archivedElections.map((election, index) => (
              <li key={election._id || index} className="election-item archived">
                <div>
                  <div className="election-title">{election.name}</div>
                  <div className="election-candidates">{election.description}</div>
                  <div className="election-dates">
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </div>
                  <div className="election-status">Status: <span className="status-archived">Archived</span></div>
                </div>
                <div className="election-actions">
                  <button 
                    className="view-button"
                    onClick={() => handleViewResults(election._id, election.name)}
                    title="View Election Results"
                  >
                    📈 View Results
                  </button>
                  <button 
                    className="delete-button"
                    onClick={() => handleDeleteElection(election._id, election.name)}
                    title="Delete Election Permanently"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-elections">No archived elections</p>
        )}
      </div>
    </div>
  );
}

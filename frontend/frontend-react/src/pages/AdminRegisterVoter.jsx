import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import API_CONFIG from '../services/apiConfig';
import AdminFaceCapture from '../components/AdminFaceCapture';
import './AdminRegisterVoter.css';
import './AdminRegisterVoterEnhanced.css';

const AdminRegisterVoter = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    idNumber: '',
    phone: '',
    email: '',
    address: '',
    dateOfBirth: '',
    gender: 'male',
    idType: 'aadhaar'
  });
  
  // Face registration state
  const [faceCaptured, setFaceCaptured] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [faceRegistered, setFaceRegistered] = useState(false);
  const [createdVoterId, setCreatedVoterId] = useState(null);
  
  // UI state
  const [currentStep, setCurrentStep] = useState(1); // 1: Info, 2: Face, 3: Review
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Face quality state (for display purposes)
  const [faceQuality, setFaceQuality] = useState(null);
  
  // Face capture component state
  const [faceCaptureState, setFaceCaptureState] = useState({
    cameraActive: false,
    cameraReady: false,
    faceDetected: false,
    loading: false,
    error: false
  });
  const [captureRetryCount, setCaptureRetryCount] = useState(0);
  const [lastCaptureAttempt, setLastCaptureAttempt] = useState(null);
  
  // Registered voters state
  const [registeredVoters, setRegisteredVoters] = useState([]);
  const [votersLoading, setVotersLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showVotersList, setShowVotersList] = useState(false);
  
  // Enhanced service monitoring
  const [serviceStatus, setServiceStatus] = useState({
    backend: 'unknown',
    biometric: 'unknown',
    lastChecked: null
  });
  
  // Comprehensive service health check
  const checkServices = useCallback(async (showErrors = false) => {
    const status = { backend: 'unknown', biometric: 'unknown', lastChecked: new Date() };
    
    try {
      // Check backend health
      const healthCheck = await axios.get(API_CONFIG.getUrl('/health'), { timeout: 8000 });
      status.backend = healthCheck.data ? 'healthy' : 'unhealthy';
      console.log('✅ Backend service status:', healthCheck.data);
      
      // Check biometric service
      try {
        const biometricCheck = await axios.get(
          API_CONFIG.getBiometricUrl('SERVICE_STATUS'), 
          { ...API_CONFIG.getAdminAuthConfig(), timeout: 5000 }
        );
        status.biometric = biometricCheck.data.success ? 'healthy' : 'unhealthy';
        console.log('✅ Biometric service status:', biometricCheck.data);
      } catch (biometricError) {
        status.biometric = 'unhealthy';
        console.warn('⚠️ Service check failed:', biometricError.message);
        
        if (showErrors && (biometricError.code === 'ECONNABORTED' || biometricError.code === 'ERR_NETWORK')) {
          setError('Biometric service is not responding. Face capture may not work properly. Please contact your system administrator.');
        }
      }
      
    } catch (error) {
      status.backend = 'unhealthy';
      console.warn('⚠️ Service check failed:', error.message);
      
      if (showErrors && error.code === 'ERR_NETWORK') {
        setError('Cannot connect to backend services. Please check your internet connection and try again.');
      }
    }
    
    setServiceStatus(status);
    return status;
  }, []);
  
  useEffect(() => {
    checkServices(false);
    
    // Set up periodic service monitoring
    const serviceMonitor = setInterval(() => {
      checkServices(false);
    }, 60000); // Check every minute
    
    return () => {
      clearInterval(serviceMonitor);
    };
  }, [checkServices]);

  // Fetch registered voters
  const fetchRegisteredVoters = async () => {
    try {
      setVotersLoading(true);
      const response = await axios.get(
        API_CONFIG.getUrl('/api/admin/voters'),
        API_CONFIG.getAdminAuthConfig()
      );
      if (response.data.success) {
        setRegisteredVoters(response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching voters:', error);
      setError('Failed to fetch registered voters');
    } finally {
      setVotersLoading(false);
    }
  };

  // Delete voter
  const deleteVoter = async (voterId) => {
    if (!window.confirm('Are you sure you want to delete this voter?')) {
      return;
    }
    
    try {
      const response = await axios.delete(
        API_CONFIG.getUrl(`/api/admin/voters/${voterId}`),
        API_CONFIG.getAdminAuthConfig()
      );
      if (response.data.success) {
        setSuccess('Voter deleted successfully');
        fetchRegisteredVoters(); // Refresh the list
      }
    } catch (error) {
      console.error('Error deleting voter:', error);
      setError('Failed to delete voter');
    }
  };

  // Filter voters based on search term
  const filteredVoters = registeredVoters.filter(voter => 
    voter.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    voter.idNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    voter.phone?.includes(searchTerm)
  );
  
  // Enhanced error handling for common issues
  const handleApiError = (error, context) => {
    console.error(`${context} error:`, error);
    if (error.response?.status === 400 && error.response?.data?.message?.includes('decode image')) {
      setError('Image format error. Please try a different image or refresh the camera.');
    } else if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      setError(`${context} timed out. Please check your connection and try again.`);
    } else if (error.response?.status === 500) {
      setError(`${context} service error. Please try again in a moment.`);
    } else {
      setError(error.response?.data?.message || error.message || `${context} failed`);
    }
  };

  // Camera functions removed - now using FaceCapture component

  // Old camera implementation removed - now using FaceCapture component

  // Old detectFace and capturePhoto functions removed - now using FaceCapture component


  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const validateForm = () => {
    const required = ['name', 'phone', 'idNumber', 'email', 'address', 'dateOfBirth', 'gender'];
    const missing = required.filter(field => !formData[field]);
    
    if (missing.length > 0) {
      setError(`Please fill in all required fields: ${missing.join(', ')}`);
      return false;
    }
    
    // Phone validation
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    if (!phoneRegex.test(formData.phone)) {
      setError('Please enter a valid phone number.');
      return false;
    }
    
    // Email validation
    const emailRegex = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Please enter a valid email address.');
      return false;
    }
    
    if (!capturedImage) {
      setError('Please capture a face image before submitting.');
      return false;
    }
    
    return true;
  };

  // New integrated registration method
  const submitVoterRegistration = async () => {
    if (!validateForm()) return;
    if (!capturedImage) {
      setError('Please capture a face image first.');
      return;
    }
    
    try {
      setIsLoading(true);
      setError('');
      setSuccess('');
      
      console.log('📝 Starting integrated voter registration with face...');
      
      const registrationData = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        address: formData.address,
        dateOfBirth: formData.dateOfBirth,
        idNumber: formData.idNumber,
        idType: formData.idType,
        gender: formData.gender,
        occupation: formData.occupation || '',
        emergencyContact: formData.emergencyContact || '',
        emergencyPhone: formData.emergencyPhone || '',
        imageData: capturedImage,
        qualityValidated: faceQuality?.score >= 0.6  // Pass quality validation status
      };
      
      const response = await axios.post(
        API_CONFIG.getUrl('/api/admin/voters/register-with-face'),
        registrationData,
        {
          ...API_CONFIG.getAdminAuthConfig(),
          timeout: 20000  // Reduced from 45s to 20s
        }
      );
      
      if (response.data.success) {
        const voterData = response.data.data;
        setCreatedVoterId(voterData.voterId);
        setFaceRegistered(voterData.faceRegistered);
        
        if (voterData.faceRegistered) {
          setSuccess(`✅ Voter registration completed successfully! 
            \n\ud83d� Voter ID: ${voterData.voterId}
            \n\ud83d� Face biometrics: Registered and encrypted
            \n\ud83d� Registration Date: ${new Date().toLocaleDateString()}`);
        } else {
          setSuccess(`⚠️ Voter created but face registration needs attention.
            \nVoter ID: ${voterData.voterId}
            \nIssue: ${voterData.biometricError || 'Unknown biometric error'}
            \nPlease register face manually.`);
        }
        
        // Auto-reset form after success
        setTimeout(() => {
          setFormData({
            name: '',
            idNumber: '',
            phone: '',
            email: '',
            address: '',
            dateOfBirth: '',
            gender: 'male',
            idType: 'aadhaar',
            occupation: '',
            emergencyContact: '',
            emergencyPhone: ''
          });
          setCapturedImage(null);
          setFaceCaptured(false);
          setFaceRegistered(false);
          setCreatedVoterId(null);
          setCurrentStep(1);
          setSuccess('');
          setFaceQuality(null);
        }, 4000);
        
      } else {
        setError(response.data.message || 'Registration failed');
      }
      
    } catch (error) {
      console.error('❌ Integrated registration error:', error);
      
      if (error.code === 'ECONNABORTED') {
        setError('Registration timed out. The system may be busy processing face registration. Please wait a moment and try again.');
      } else if (error.code === 'ERR_NETWORK') {
        setError('Network error during registration. Please check your connection and try again.');
      } else if (error.response?.status === 400) {
        setError(error.response.data.message || 'Invalid registration data');
      } else if (error.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else if (error.response?.status >= 500) {
        setError('Server error during registration. The biometric service may be busy. Please try again in a moment.');
      } else {
        setError(error.response?.data?.message || error.message || 'Registration failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const nextStep = () => {
    if (currentStep === 1) {
      // Validate basic info before moving to face registration
      const errors = [];
      
      // Required field validation
      const required = ['name', 'phone', 'idNumber', 'email', 'address', 'dateOfBirth', 'gender'];
      const missing = required.filter(field => !formData[field] || formData[field].trim() === '');
      
      if (missing.length > 0) {
        errors.push(`Please fill in: ${missing.join(', ')}`);
      }
      
      // Name validation
      if (formData.name && formData.name.trim().length < 2) {
        errors.push('Name must be at least 2 characters long.');
      }
      
      // Phone validation
      if (formData.phone) {
        const phoneRegex = /^\+?[1-9]\d{1,14}$/;
        if (!phoneRegex.test(formData.phone.replace(/\s/g, ''))) {
          errors.push('Please enter a valid phone number.');
        }
      }
      
      // Email validation
      if (formData.email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email)) {
          errors.push('Please enter a valid email address.');
        }
      }
      
      // ID Number validation
      if (formData.idNumber && formData.idNumber.trim().length < 5) {
        errors.push('ID Number must be at least 5 characters long.');
      }
      
      // Date of Birth validation
      if (formData.dateOfBirth) {
        const birthDate = new Date(formData.dateOfBirth);
        const today = new Date();
        const age = today.getFullYear() - birthDate.getFullYear();
        
        if (age < 18) {
          errors.push('Voter must be at least 18 years old.');
        } else if (age > 120) {
          errors.push('Please enter a valid date of birth.');
        }
      }
      
      // Address validation
      if (formData.address && formData.address.trim().length < 10) {
        errors.push('Please enter a complete address (at least 10 characters).');
      }
      
      if (errors.length > 0) {
        setError(errors.join(' '));
        return;
      }
      
      setError('');
      // Now simply move to face capture step - registration happens in final step
      setCurrentStep(2);
    } else if (currentStep === 2 && faceCaptured) {
      setCurrentStep(3);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      setError('');
    }
  };

  const uploadFromFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Enhanced file validation
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5MB
    
    if (!allowedTypes.includes(file.type)) {
      setError('Please select a valid image file (JPEG, PNG, or WebP).');
      return;
    }
    
    if (file.size > maxSize) {
      setError('File size must be less than 5MB. Please select a smaller image.');
      return;
    }
    
    try {
      setIsLoading(true);
      setError('');
      
      const reader = new FileReader();
      reader.onload = (e) => {
        const imageData = e.target.result;
        
        // Validate image dimensions
        const img = new Image();
        img.onload = () => {
          if (img.width < 200 || img.height < 200) {
            setError('Image resolution is too low. Please select an image with at least 200x200 pixels.');
            setIsLoading(false);
            return;
          }
          
          setCapturedImage(imageData);
          setFaceCaptured(true);
          setSuccess('Image uploaded successfully! You can now register the face.');
          setIsLoading(false);
          
          // Update face quality for uploaded image
          setFaceQuality({ score: 0.7, message: 'Image uploaded successfully' });
        };
        
        img.onerror = () => {
          setError('Failed to load image. Please try a different file.');
          setIsLoading(false);
        };
        
        img.src = imageData;
      };
      
      reader.onerror = () => {
        setError('Failed to read file. Please try again.');
        setIsLoading(false);
      };
      
      reader.readAsDataURL(file);
      
    } catch (error) {
      setError('Failed to process image. Please try again.');
      setIsLoading(false);
      console.error('File upload error:', error);
    }
  };

  // Enhanced face capture state handler
  const handleFaceCaptureStateChange = useCallback((state) => {
    setFaceCaptureState(state);
    
    // Update UI based on camera state
    if (state.cameraReady && !state.error) {
      setError('');
    }
    
    console.log('📊 Face capture state updated:', state);
  }, []);
  
  // Enhanced face capture handler with comprehensive validation and error handling
  const handleFaceCapture = useCallback((captureResult) => {
    console.log('📸 Face captured via AdminFaceCapture component:', captureResult);
    
    try {
      // Validate capture result
      if (!captureResult || !captureResult.imageData) {
        throw new Error('Invalid capture result - no image data received');
      }
      
      if (captureResult.imageData.length < 1000) {
        throw new Error('Captured image data is too small - likely corrupted');
      }
      
      // Update state
      setCapturedImage(captureResult.imageData);
      setFaceCaptured(true);
      setLastCaptureAttempt(new Date().toISOString());
      setCaptureRetryCount(0);
      
      // Clear any previous errors
      setError('');
      
      // Process quality information with enhanced feedback
      if (captureResult.quality && typeof captureResult.quality.score === 'number') {
        setFaceQuality(captureResult.quality);
        
        const qualityScore = Math.round(captureResult.quality.score * 100);
        
        if (captureResult.quality.score >= 0.85) {
          setSuccess(`🌟 Excellent photo quality captured! Score: ${qualityScore}% - Perfect for biometric registration!`);
        } else if (captureResult.quality.score >= 0.7) {
          setSuccess(`✅ Good photo quality captured! Score: ${qualityScore}% - Ready for registration. You may retake for even better quality.`);
        } else if (captureResult.quality.score >= 0.5) {
          setSuccess(`⚠️ Acceptable photo captured. Score: ${qualityScore}% - Consider retaking for better quality or proceed with registration.`);
        } else {
          setSuccess(`⚡ Photo captured. Score: ${qualityScore}% - Low quality detected. Recommend retaking for better results.`);
        }
      } else {
        // Fallback for when quality analysis is not available
        setFaceQuality({ score: captureResult.faceDetected ? 0.7 : 0.4, message: 'Quality analysis unavailable' });
        setSuccess(`📸 Photo captured successfully! ${captureResult.faceDetected ? 'Face detected in image.' : 'No face detection confirmation.'} You can now register the face.`);
      }
      
      // Log capture details for debugging
      console.log('📸 Face capture completed successfully:', {
        imageSize: captureResult.imageData?.length || 0,
        quality: captureResult.quality,
        faceDetected: captureResult.faceDetected,
        timestamp: captureResult.timestamp,
        dimensions: captureResult.dimensions,
        captureMethod: captureResult.captureMethod
      });
      
    } catch (error) {
      console.error('Face capture handling error:', error);
      setError(`Face capture failed: ${error.message}. Please try again.`);
      
      // Increment retry count
      setCaptureRetryCount(prev => prev + 1);
      
      // Reset captured state on error
      setCapturedImage(null);
      setFaceCaptured(false);
    }
  }, []);
  
  // Face capture error handler
  const handleFaceCaptureError = useCallback((error) => {
    console.error('📸 Face capture error:', error);
    
    let userFriendlyError = 'Face capture encountered an error. ';
    
    if (typeof error === 'string') {
      if (error.includes('Camera')) {
        userFriendlyError += 'Camera access issue. Please check your camera permissions and ensure no other applications are using the camera.';
      } else if (error.includes('Network') || error.includes('timeout')) {
        userFriendlyError += 'Network connectivity issue. Please check your internet connection and try again.';
      } else if (error.includes('Authentication') || error.includes('403') || error.includes('401')) {
        userFriendlyError += 'Authentication error. Please refresh the page and try again.';
      } else {
        userFriendlyError += error;
      }
    } else {
      userFriendlyError += 'Please try refreshing the camera or the page.';
    }
    
    setError(userFriendlyError);
    setCaptureRetryCount(prev => prev + 1);
  }, []);
  
  // Face registration is now integrated into final submission

  return (
    <div className="admin-register-container">
      {/* Header */}
      <div className="register-header">
        <button onClick={() => navigate('/admin-dashboard')} className="back-button">
          ← Back to Dashboard
        </button>
        <h1>👤 Register New Voter</h1>
        <div className="step-indicator">
          <span className={currentStep >= 1 ? 'active' : ''}>1. Basic Information</span>
          <span className={currentStep >= 2 ? 'active' : ''}>2. Face Capture</span>
          <span className={currentStep >= 3 ? 'active' : ''}>3. Review & Submit</span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="progress-container">
        <div className="progress-bar">
          <div 
            className="progress-fill"
            style={{ width: `${(currentStep / 3) * 100}%` }}
          ></div>
        </div>
      </div>

      {/* Service Status Indicator (Development/Debug) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="service-status-panel">
          <div className="service-status-header">
            <h4>🔍 System Status</h4>
            <span className="last-checked">
              Last checked: {serviceStatus.lastChecked ? serviceStatus.lastChecked.toLocaleTimeString() : 'Never'}
            </span>
          </div>
          <div className="service-status-grid">
            <div className={`service-item ${serviceStatus.backend}`}>
              <span className="service-icon">{serviceStatus.backend === 'healthy' ? '✅' : serviceStatus.backend === 'unhealthy' ? '❌' : '⏳'}</span>
              <span>Backend API</span>
            </div>
            <div className={`service-item ${serviceStatus.biometric}`}>
              <span className="service-icon">{serviceStatus.biometric === 'healthy' ? '✅' : serviceStatus.biometric === 'unhealthy' ? '❌' : '⏳'}</span>
              <span>Biometric Service</span>
            </div>
          </div>
          <button 
            onClick={() => checkServices(true)}
            className="refresh-services-button"
            disabled={isLoading}
          >
            🔄 Refresh Status
          </button>
        </div>
      )}

      {/* Error/Success Messages with Enhanced Recovery */}
      {error && (
        <div className="error-message enhanced-error">
          <div className="error-content">
            <span className="error-text">{error}</span>
            <div className="error-actions">
              {error.includes('Network') && (
                <button onClick={() => checkServices(true)} className="recovery-button">
                  🔄 Check Connection
                </button>
              )}
              {error.includes('Authentication') && (
                <button onClick={() => window.location.reload()} className="recovery-button">
                  🔄 Refresh Page
                </button>
              )}
              <button onClick={() => setError('')} className="dismiss-button">
                ✖ Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
      {success && <div className="success-message">{success}</div>}

      {/* Step 1: Voter Information */}
      {currentStep === 1 && (
        <div className="form-section">
          <h2>📋 Basic Voter Information</h2>
          
          <div className="form-grid">
            <div className="form-group">
              <label>Voter Name *</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder="Enter voter's full name"
                required
              />
            </div>

            <div className="form-group">
              <label>ID Type *</label>
              <select
                name="idType"
                value={formData.idType}
                onChange={handleInputChange}
                required
              >
                <option value="aadhaar">Aadhaar Card</option>
                <option value="voter_id">Voter ID</option>
              </select>
            </div>

            <div className="form-group">
              <label>Voter ID / Aadhaar ID *</label>
              <input
                type="text"
                name="idNumber"
                value={formData.idNumber}
                onChange={handleInputChange}
                placeholder="Enter ID number"
                required
              />
            </div>

            <div className="form-group">
              <label>Mobile Number *</label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleInputChange}
                placeholder="+91XXXXXXXXXX"
                required
              />
            </div>
            
            <div className="form-group">
              <label>Email Address *</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                placeholder="Enter email address"
                required
              />
            </div>
            
            <div className="form-group">
              <label>Residential Address *</label>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleInputChange}
                placeholder="Enter full address"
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
          </div>

          <div className="form-actions">
            <button onClick={nextStep} className="next-button">
              Next: Face Registration →
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Face Registration */}
      {currentStep === 2 && (
        <div className="face-section">
          <h2>📷 Face Registration</h2>
          <p>Capture a clear photo of the voter's face for biometric verification using our advanced face detection system.</p>

          <div className="face-registration-container">
            {/* Enhanced Admin Face Capture Component */}
            <div className="face-capture-wrapper">
              <AdminFaceCapture
                onCapture={handleFaceCapture}
                onError={handleFaceCaptureError}
                onStateChange={handleFaceCaptureStateChange}
                disabled={isLoading || faceRegistered}
                className="admin-face-capture-enhanced"
              />
              
              {/* Face Capture Status Display */}
              {faceCaptureState.cameraActive && (
                <div className="capture-status-panel">
                  <div className="status-grid">
                    <div className={`status-item ${faceCaptureState.cameraReady ? 'ready' : 'not-ready'}`}>
                      <span className="status-icon">{faceCaptureState.cameraReady ? '✅' : '⏳'}</span>
                      <span>Camera: {faceCaptureState.cameraReady ? 'Ready' : 'Loading...'}</span>
                    </div>
                    <div className={`status-item ${faceCaptureState.faceDetected ? 'detected' : 'not-detected'}`}>
                      <span className="status-icon">{faceCaptureState.faceDetected ? '🎯' : '🔍'}</span>
                      <span>Face: {faceCaptureState.faceDetected ? 'Detected' : 'Searching...'}</span>
                    </div>
                    <div className={`status-item ${faceCaptured ? 'captured' : 'not-captured'}`}>
                      <span className="status-icon">{faceCaptured ? '📸' : '⏸️'}</span>
                      <span>Capture: {faceCaptured ? 'Complete' : 'Pending'}</span>
                    </div>
                  </div>
                  
                  {captureRetryCount > 0 && (
                    <div className="retry-indicator">
                      <span className="retry-icon">🔄</span>
                      <span>Retry attempts: {captureRetryCount}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            {/* Alternative Upload Option */}
            <div className="upload-alternative">
              <div className="divider">OR</div>
              <button onClick={uploadFromFile} className="upload-button">
                📁 Upload Photo Instead
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />
            </div>

            {/* Capture Confirmation */}
            {faceCaptured && capturedImage && (
              <div className="capture-confirmation">
                <h3>📸 Face Capture Complete</h3>
                
                <div className="capture-success">
                  <div className="success-header">
                    <span className="success-icon">✅</span>
                    <h4>Photo Captured Successfully!</h4>
                  </div>
                  <div className="success-details">
                    <div className="detail-item">
                      <span className="icon">🎯</span>
                      <span>Face detected and validated</span>
                    </div>
                    <div className="detail-item">
                      <span className="icon">📊</span>
                      <span>Quality Score: {Math.round((faceQuality?.score || 0) * 100)}%</span>
                    </div>
                    <div className="detail-item">
                      <span className="icon">🔒</span>
                      <span>Ready for secure registration</span>
                    </div>
                  </div>
                  <div className="next-step-info">
                    🚀 Click "Next" to proceed with final registration
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="form-actions">
            <button onClick={prevStep} className="prev-button">
              ← Previous: Basic Info
            </button>
            <button
              onClick={nextStep}
              disabled={!faceCaptured}
              className="next-button"
            >
              Next: Review & Submit →
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Review & Submit */}
      {currentStep === 3 && (
        <div className="review-section">
          <h2>📋 Review Registration</h2>
          <p>Please review all information before submitting the voter registration.</p>

          <div className="review-grid">
            <div className="review-info">
              <h3>Personal Information</h3>
              <div className="review-item">
                <label>Voter Name:</label>
                <span>{formData.name}</span>
              </div>
              <div className="review-item">
                <label>ID Type:</label>
                <span>{formData.idType}</span>
              </div>
              <div className="review-item">
                <label>Voter ID / Aadhaar ID:</label>
                <span>{formData.idNumber}</span>
              </div>
              <div className="review-item">
                <label>Mobile Number:</label>
                <span>{formData.phone}</span>
              </div>
            </div>

            <div className="review-face">
              <h3>Face Registration</h3>
              {capturedImage && (
                <div className="review-photo">
                  <img src={capturedImage} alt="Registered face" />
                  <div className="face-status">
                    ✅ Face Registered Successfully
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="form-actions">
            <button onClick={prevStep} className="prev-button">
              ← Previous
            </button>
            <button
              onClick={submitVoterRegistration}
              disabled={isLoading}
              className="submit-button"
            >
              {isLoading ? 'Registering...' : '✅ Register Voter'}
            </button>
          </div>
        </div>
      )}

      {/* Registered Voters Section */}
      <div className="registered-voters-section">
        <div className="section-header">
          <h2>📋 Registered Voters</h2>
          <div className="header-actions">
            <button 
              onClick={() => {
                setShowVotersList(!showVotersList);
                if (!showVotersList) {
                  fetchRegisteredVoters();
                }
              }}
              className="toggle-button"
            >
              {showVotersList ? 'Hide Voters' : 'Show Voters'}
            </button>
          </div>
        </div>

        {showVotersList && (
          <div className="voters-content">
            <div className="search-section">
              <input
                type="text"
                placeholder="Search by name, ID, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              <button 
                onClick={fetchRegisteredVoters}
                disabled={votersLoading}
                className="refresh-button"
              >
                {votersLoading ? '🔄' : '🔄 Refresh'}
              </button>
            </div>

            {votersLoading ? (
              <div className="loading-state">
                <div className="loading-spinner"></div>
                <p>Loading registered voters...</p>
              </div>
            ) : filteredVoters.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📝</div>
                <p>No registered voters found</p>
                {searchTerm && (
                  <p className="search-hint">Try adjusting your search terms</p>
                )}
              </div>
            ) : (
              <div className="voters-table-container">
                <table className="voters-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>ID Number</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Registration Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVoters.map((voter) => (
                      <tr key={voter._id}>
                        <td>{voter.name}</td>
                        <td>{voter.idNumber}</td>
                        <td>{voter.phone}</td>
                        <td>{voter.email || '-'}</td>
                        <td>
                          {voter.createdAt 
                            ? new Date(voter.createdAt).toLocaleDateString()
                            : '-'
                          }
                        </td>
                        <td>
                          <button
                            onClick={() => deleteVoter(voter._id)}
                            className="delete-button"
                            title="Delete Voter"
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="table-footer">
                  <p>Total: {filteredVoters.length} voter(s)</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminRegisterVoter;

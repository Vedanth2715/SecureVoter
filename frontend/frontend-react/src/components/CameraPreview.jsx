/**
 * CameraPreview Component
 * Shows live camera feed with face detection status
 * Small preview window during voting process
 */

import React, { useEffect, useRef, useState } from 'react';
import IconComponent from './IconComponent';
import './CameraPreview.css';

const CameraPreview = ({ 
  stream = null,
  faceDetectionStatus = null,
  voterInfo = null,
  isActive = true,
  position = 'top-right',
  onToggleSize,
  onClose 
}) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [lastFaceDetection, setLastFaceDetection] = useState(null);

  // Set up video stream
  useEffect(() => {
    const video = videoRef.current;
    if (video && stream) {
      video.srcObject = stream;
      
      // Wait for metadata to be loaded before attempting to play
      const handleLoadedMetadata = () => {
        if (video && video.srcObject === stream) {
          video.play().catch(error => {
            // Only log if it's not a common interruption error
            if (!error.message.includes('interrupted') && !error.message.includes('removed')) {
              console.warn('Video playback error:', error.message);
            }
          });
        }
      };
      
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      
      // Cleanup function
      return () => {
        if (video) {
          video.removeEventListener('loadedmetadata', handleLoadedMetadata);
          // Pause video when component unmounts or stream changes
          video.pause();
          video.srcObject = null;
        }
      };
    }
  }, [stream]);

  // Update face detection status
  useEffect(() => {
    if (faceDetectionStatus) {
      setLastFaceDetection(faceDetectionStatus);
      
      // Auto-hide overlay after 3 seconds of stable detection
      if (faceDetectionStatus.status === 'authorized' || faceDetectionStatus.status === 'single_face') {
        const timer = setTimeout(() => {
          setShowOverlay(false);
        }, 3000);
        
        return () => clearTimeout(timer);
      } else {
        setShowOverlay(true);
      }
    }
  }, [faceDetectionStatus]);

  // Draw face detection overlay on canvas
  useEffect(() => {
    if (canvasRef.current && videoRef.current && lastFaceDetection?.faces) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const ctx = canvas.getContext('2d');
      
      // Set canvas size to match video
      canvas.width = video.videoWidth || 320;
      canvas.height = video.videoHeight || 240;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw face detection boxes
      lastFaceDetection.faces.forEach((face, index) => {
        const box = face.boundingBox || face.position;
        if (!box) return;
        
        // Scale coordinates to canvas size
        const scaleX = canvas.width / (video.videoWidth || 320);
        const scaleY = canvas.height / (video.videoHeight || 240);
        
        const x = box.x * scaleX;
        const y = box.y * scaleY;
        const width = box.width * scaleX;
        const height = box.height * scaleY;
        
        // Set color based on verification status
        let color = '#ef4444'; // Default red
        if (lastFaceDetection.status === 'authorized') {
          color = '#10b981'; // Green for authorized
        } else if (lastFaceDetection.status === 'single_face') {
          color = '#f59e0b'; // Yellow for unverified
        }
        
        // Draw face box
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, width, height);
        
        // Draw corner indicators
        const cornerSize = 20;
        ctx.fillStyle = color;
        
        // Top-left corner
        ctx.fillRect(x - 2, y - 2, cornerSize, 4);
        ctx.fillRect(x - 2, y - 2, 4, cornerSize);
        
        // Top-right corner
        ctx.fillRect(x + width - cornerSize + 2, y - 2, cornerSize, 4);
        ctx.fillRect(x + width - 2, y - 2, 4, cornerSize);
        
        // Bottom-left corner
        ctx.fillRect(x - 2, y + height - 2, cornerSize, 4);
        ctx.fillRect(x - 2, y + height - cornerSize + 2, 4, cornerSize);
        
        // Bottom-right corner
        ctx.fillRect(x + width - cornerSize + 2, y + height - 2, cornerSize, 4);
        ctx.fillRect(x + width - 2, y + height - cornerSize + 2, 4, cornerSize);
        
        // Draw confidence score if available
        if (face.confidence) {
          const confidence = Math.round(face.confidence * 100);
          ctx.fillStyle = color;
          ctx.font = '12px Arial';
          ctx.fillText(`${confidence}%`, x, y - 8);
        }
      });
    }
  }, [lastFaceDetection]);

  const getStatusInfo = () => {
    if (!lastFaceDetection) {
      return {
        status: 'initializing',
        icon: 'clock',
        color: '#6b7280',
        message: 'Initializing camera...',
        bgColor: 'bg-gray-100'
      };
    }

    switch (lastFaceDetection.status) {
      case 'authorized':
        return {
          status: 'authorized',
          icon: 'check-circle',
          color: '#10b981',
          message: `✅ ${voterInfo?.name || 'Voter'} verified`,
          bgColor: 'bg-green-100'
        };
      case 'single_face':
        return {
          status: 'detecting',
          icon: 'user',
          color: '#f59e0b',
          message: '🔍 Verifying identity...',
          bgColor: 'bg-yellow-100'
        };
      case 'multiple_faces':
        return {
          status: 'violation',
          icon: 'users',
          color: '#ef4444',
          message: '⚠️ Multiple faces detected',
          bgColor: 'bg-red-100'
        };
      case 'no_face':
        return {
          status: 'no_face',
          icon: 'user-x',
          color: '#f59e0b',
          message: '👤 Please look at camera',
          bgColor: 'bg-yellow-100'
        };
      case 'unauthorized':
        return {
          status: 'violation',
          icon: 'shield-x',
          color: '#ef4444',
          message: '🚫 Unauthorized face',
          bgColor: 'bg-red-100'
        };
      default:
        return {
          status: 'unknown',
          icon: 'help-circle',
          color: '#6b7280',
          message: 'Status unknown',
          bgColor: 'bg-gray-100'
        };
    }
  };

  const statusInfo = getStatusInfo();

  const handleToggleMinimize = () => {
    setIsMinimized(!isMinimized);
    if (onToggleSize) {
      onToggleSize(!isMinimized);
    }
  };

  const handleToggleOverlay = () => {
    setShowOverlay(!showOverlay);
  };

  if (!isActive) {
    return null;
  }

  return (
    <div className={`camera-preview ${position} ${isMinimized ? 'minimized' : ''}`}>
      <div className="camera-container">
        {/* Header */}
        <div className="camera-header">
          <div className="camera-status">
            <div 
              className="status-indicator"
              style={{ backgroundColor: statusInfo.color }}
            />
            <span className="status-text">Camera</span>
          </div>
          
          <div className="camera-controls">
            <button
              onClick={handleToggleOverlay}
              className="control-button"
              title="Toggle overlay"
            >
              <IconComponent 
                icon={showOverlay ? 'eye' : 'eye-off'} 
                size="14" 
              />
            </button>
            
            <button
              onClick={handleToggleMinimize}
              className="control-button"
              title={isMinimized ? 'Expand' : 'Minimize'}
            >
              <IconComponent 
                icon={isMinimized ? 'maximize' : 'minimize'} 
                size="14" 
              />
            </button>
            
            {onClose && (
              <button
                onClick={onClose}
                className="control-button close-button"
                title="Close camera"
              >
                <IconComponent icon="x" size="14" />
              </button>
            )}
          </div>
        </div>

        {/* Video Container */}
        {!isMinimized && (
          <div className="video-container">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="camera-video"
            />
            
            {/* Face detection overlay canvas */}
            <canvas
              ref={canvasRef}
              className="detection-overlay"
            />
            
            {/* Status overlay */}
            {showOverlay && (
              <div className={`status-overlay ${statusInfo.bgColor}`}>
                <div className="status-content">
                  <IconComponent 
                    icon={statusInfo.icon} 
                    size="20" 
                    style={{ color: statusInfo.color }}
                  />
                  <span className="status-message">
                    {statusInfo.message}
                  </span>
                </div>
                
                {/* Voter info */}
                {voterInfo && lastFaceDetection?.status === 'authorized' && (
                  <div className="voter-info">
                    <span className="voter-name">{voterInfo.name}</span>
                    {voterInfo.id && (
                      <span className="voter-id">ID: {voterInfo.id.slice(-6)}</span>
                    )}
                  </div>
                )}
                
                {/* Detection stats */}
                {process.env.NODE_ENV === 'development' && lastFaceDetection && (
                  <div className="detection-stats">
                    <div className="stat-item">
                      Faces: {lastFaceDetection.faceCount || 0}
                    </div>
                    {lastFaceDetection.confidence && (
                      <div className="stat-item">
                        Conf: {Math.round(lastFaceDetection.confidence * 100)}%
                      </div>
                    )}
                    <div className="stat-item">
                      FPS: {lastFaceDetection.fps || 0}
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {/* Recording indicator */}
            <div className="recording-indicator">
              <div className="recording-dot"></div>
              <span>LIVE</span>
            </div>
          </div>
        )}

        {/* Minimized view */}
        {isMinimized && (
          <div className={`minimized-view ${statusInfo.bgColor}`}>
            <div className="minimized-content">
              <IconComponent 
                icon={statusInfo.icon} 
                size="16" 
                style={{ color: statusInfo.color }}
              />
              <div className="minimized-status">
                <div className="minimized-message">
                  {statusInfo.status === 'authorized' ? '✅' : 
                   statusInfo.status === 'violation' ? '⚠️' : '🔍'}
                </div>
                <div className="recording-dot-mini"></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CameraPreview;

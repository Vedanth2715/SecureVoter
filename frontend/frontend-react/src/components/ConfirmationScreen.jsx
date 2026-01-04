import React from 'react';
import './ConfirmationScreen.css';

const ConfirmationScreen = ({ title, message, confirmText, cancelText, onConfirm, onCancel, isLoading }) => {
  return (
    <div className="confirmation-screen-container">
      <div className="confirmation-dialog">
        <h2>{title}</h2>
        <p>{message}</p>
        
        <div className="confirmation-actions">
          {onCancel && (
            <button 
              onClick={onCancel}
              disabled={isLoading}
              className="cancel-button"
            >
              {cancelText || 'Cancel'}
            </button>
          )}
          
          <button 
            onClick={onConfirm}
            disabled={isLoading}
            className="confirm-button"
          >
            {isLoading ? 'Processing...' : confirmText || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationScreen;
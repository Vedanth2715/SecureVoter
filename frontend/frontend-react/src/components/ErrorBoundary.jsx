import React from 'react';
import './ErrorBoundary.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // You can also log the error to an error reporting service
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
    
    // Log to console for debugging
    console.group('Error Boundary Caught');
    console.error('Error:', error);
    console.error('Error Info:', errorInfo);
    console.groupEnd();
  }

  render() {
    if (this.state.hasError) {
      // You can render any custom fallback UI
      return (
        <div className="error-boundary-container">
          <div className="error-boundary-header">
            <div className="error-boundary-icon">⚠️</div>
            <h2 className="error-boundary-title">Something went wrong</h2>
            <p className="error-boundary-subtitle">We're sorry for the inconvenience. Please try refreshing the page.</p>
          </div>
          
          {process.env.NODE_ENV === 'development' && (
            <div className="error-details">
              <div className="error-message">{this.state.error && this.state.error.toString()}</div>
              <div className="error-stack">{this.state.errorInfo && this.state.errorInfo.componentStack}</div>
            </div>
          )}
          
          <div className="error-actions">
            <button 
              className="retry-button"
              onClick={() => {
                this.setState({ hasError: false, error: null, errorInfo: null });
                window.location.reload();
              }}
            >
              Reload Page
            </button>
            
            <p className="contact-support">
              If the problem persists, please <a href="mailto:support@securevoter.com" className="support-link">contact support</a>
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

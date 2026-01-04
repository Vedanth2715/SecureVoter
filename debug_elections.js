// Debug script for checking election fetching
// Run this in the browser console when on the admin candidate management page

console.log('=== Election Debugging Script ===');

// Check if we're on the right page
console.log('Current URL:', window.location.href);

// Check local storage for token
const token = localStorage.getItem('token');
console.log('Auth token present:', !!token);
console.log('Token length:', token ? token.length : 0);

// Test API call directly
if (token) {
  console.log('Testing election API directly...');
  
  fetch('/api/election', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  })
  .then(response => {
    console.log('API Response status:', response.status);
    return response.json();
  })
  .then(data => {
    console.log('API Response data:', data);
    if (data.elections) {
      console.log('Number of elections found:', data.elections.length);
      data.elections.forEach((election, index) => {
        console.log(`Election ${index + 1}:`, {
          id: election._id,
          name: election.name,
          active: election.active
        });
      });
    }
  })
  .catch(error => {
    console.error('API call failed:', error);
  });
} else {
  console.log('No auth token found. Please login first.');
}

// Check if elections are in React state (if React DevTools available)
try {
  if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    console.log('React DevTools detected. Check component state manually.');
  }
} catch (e) {
  console.log('React DevTools not available');
}

// Check network tab
console.log('Please also check the Network tab in DevTools for any failed requests to /api/election');

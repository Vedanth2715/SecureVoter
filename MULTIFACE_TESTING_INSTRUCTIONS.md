# Multi-Face Detection Testing Instructions

## 🎯 Quick Test (Manual Trigger)

When you have **2 or more people** in the camera view during voting:

### Method 1: Console Command (Easiest)
1. Press **F12** to open browser developer console
2. Run: `triggerMultiFaceTest()`
3. Watch for termination messages
4. Session should terminate within 2-5 seconds

### Method 2: localStorage Trigger
1. Press **F12** to open browser developer console  
2. Run: `localStorage.setItem('triggerMultiFace', 'true')`
3. Multi-face detection will trigger on next detection cycle

### Method 3: Window Trigger
1. Press **F12** to open browser developer console
2. Run: `window.faceDetectionTriggers = {multiface: true}`
3. Immediate trigger on next cycle

## 🧪 Console Testing Script

Copy and paste this script into your browser console for easier testing:

```javascript
// Copy the contents from test-multiface-console.js file
```

## 🔍 Expected Behavior

When multi-face detection triggers, you should see:

1. **Console Messages:**
   ```
   🚨🚨 FRAUD PREVENTION: 2 faces detected - Maximum allowed: 1
   🚑 MULTIPLE PERSON FRAUD ALERT: Initiating immediate session termination
   🚨 CALLING MULTIPLE FACES CALLBACK FOR IMMEDIATE TERMINATION
   ✅ onMultipleFaces callback executed successfully
   ```

2. **User Experience:**
   - Error toast: "Multiple faces detected! Session terminated for security."
   - Immediate logout
   - Redirect to home page
   - 1-hour security lockout applied

## 🛠️ Troubleshooting

### If termination doesn't work:
1. Check console for error messages
2. Verify face detection is active: `checkDetectionStatus()`
3. Try immediate simulation: `simulateImmediate()`
4. Reset all triggers: `resetTriggers()`

### If backend face detection isn't working:
- The system will fall back to simulation mode
- Manual triggers still work for testing
- Real multi-face detection requires backend biometric service

## 🔧 Development Notes

- Real face detection depends on backend `/api/biometric/detect-faces` endpoint
- If backend returns 0 faces, system uses simulation mode
- Manual triggers override simulation for testing purposes
- All triggers are automatically cleared after use

## ⚡ Continuous Testing Mode

For automated testing every ~50 seconds:
```javascript
enableTestingMode()
```

To disable:
```javascript
resetTriggers()
```

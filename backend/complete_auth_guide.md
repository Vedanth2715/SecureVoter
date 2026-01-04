# Complete Authentication Flow for Voting

## Issue Analysis
The 500 Internal Server Error when submitting votes is caused by **missing authentication**. The user is trying to vote without completing the full authentication flow to obtain a JWT token.

## Required Authentication Steps

### 1. Voter ID & Mobile Verification
- **Endpoint**: `POST /api/auth/verify-voter`
- **Purpose**: Verify voter exists and mobile number matches
- **Required Data**: 
  - `voterId`: `68d30d19979cf27a4eadc81b`
  - `mobileNumber`: `9019089411` (registered number)

### 2. Face Verification (Biometric)
- **Purpose**: Verify voter identity through facial recognition
- **Required**: Face must be registered in the system
- **Status**: ✅ Face is registered for this voter

### 3. OTP Verification
- **Endpoint**: `POST /api/auth/send-otp` → `POST /api/auth/verify-otp`
- **Purpose**: Final verification step that issues JWT token
- **Critical**: This step provides the authentication token needed for voting

### 4. Vote Submission
- **Endpoint**: `POST /api/voter/submit-vote`
- **Requires**: Valid JWT token in Authorization header
- **Format**: `Authorization: Bearer <jwt_token>`

## Current Problem
From the frontend logs, we can see:
1. ✅ Face detection is working
2. ❌ User never completed OTP verification
3. ❌ No JWT token stored in localStorage
4. ❌ Vote submission fails with 401/403 due to missing authentication

## Solution
The user must complete the **full authentication flow** through the frontend:

1. **Navigate to Voter Login page**
2. **Enter Voter ID**: `68d30d19979cf27a4eadc81b` 
3. **Enter Mobile Number**: `9019089411`
4. **Complete Face Verification**: Look at camera, follow instructions
5. **Complete OTP Verification**: Enter 6-digit code sent to mobile
6. **Get JWT Token**: Automatically stored in localStorage
7. **Now voting will work**: Token included in vote requests

## Testing Authentication Flow
Run this script to test the complete flow:
```bash
node test_auth_flow.js
```

## Frontend Authentication State
Check browser localStorage for:
- `token`: JWT authentication token
- `userType`: Should be "voter" 
- `voterId`: User ID for API requests

If these are missing, authentication is incomplete.

## Key Files
- **Frontend Login**: `/src/pages/VoterLogin.jsx`
- **OTP Component**: `/src/components/OTPVerification.jsx`
- **Auth Context**: `/src/contexts/AuthContext.jsx`
- **Backend Auth**: `/controllers/authController.js`
- **JWT Middleware**: `/middleware/authMiddleware.js`

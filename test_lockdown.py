#!/usr/bin/env python3
"""
Test emergency lockdown mode
"""

import requests
import json
import base64
import cv2
import numpy as np
import os

# Configuration
BIOMETRIC_SERVICE_URL = "http://localhost:5002"
BACKEND_SERVICE_URL = "http://localhost:5001"
VALID_VOTER_ID = "68edda2d3369a6763111d752"  # The actual voter ID from face_encodings

def create_test_face():
    """Create a test face"""
    img = np.ones((300, 300, 3), dtype=np.uint8) * 180
    cv2.ellipse(img, (150, 150), (100, 120), 0, 0, 360, (200, 180, 160), -1)
    cv2.ellipse(img, (120, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)
    cv2.ellipse(img, (180, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)
    return img

def image_to_base64(img):
    """Convert image to base64 string"""
    _, buffer = cv2.imencode('.jpg', img)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{img_base64}"

def test_emergency_lockdown():
    """Test emergency lockdown mode"""
    print("🚨 TESTING EMERGENCY LOCKDOWN MODE")
    print("=" * 50)
    
    test_img = create_test_face()
    img_base64 = image_to_base64(test_img)
    
    # Test biometric service directly
    print("🔍 Testing Biometric Service...")
    test_file_path = "/tmp/lockdown_test.jpg"
    cv2.imwrite(test_file_path, test_img)
    
    try:
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': VALID_VOTER_ID}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        result = response.json()
        
        print(f"  Status Code: {response.status_code}")
        print(f"  Response: {json.dumps(result, indent=2)}")
        
        if response.status_code == 403 and result.get('lockdown'):
            print("  ✅ EMERGENCY LOCKDOWN ACTIVE - Service properly blocked!")
        else:
            print("  🚨 ALERT: Lockdown may not be working properly!")
            
    except Exception as e:
        print(f"  ❌ Test failed: {e}")
    finally:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)
    
    # Test backend verification
    print("\n🔍 Testing Backend Verification...")
    try:
        payload = {
            'voterId': VALID_VOTER_ID,
            'imageData': img_base64,
            'challengeType': 'blink',
            'sessionId': 'lockdown_test_session'
        }
        
        response = requests.post(f"{BACKEND_SERVICE_URL}/api/biometric/verify-voter", 
                               json=payload, timeout=30)
        
        result = response.json()
        
        print(f"  Status Code: {response.status_code}")
        print(f"  Response: {json.dumps(result, indent=2)}")
        
        if response.status_code == 403 and result.get('lockdown'):
            print("  ✅ EMERGENCY LOCKDOWN ACTIVE - Backend properly blocked!")
        else:
            print("  🚨 ALERT: Backend lockdown may not be working!")
            
    except Exception as e:
        print(f"  ❌ Backend test failed: {e}")
    
    # Test multi-face verification
    print("\n🔍 Testing Multi-Face Verification...")
    try:
        payload = {
            'voterId': VALID_VOTER_ID,
            'imageData': img_base64,
            'challengeType': 'blink',
            'sessionId': 'lockdown_multiface_test',
            'stepNumber': 1
        }
        
        response = requests.post(f"{BACKEND_SERVICE_URL}/api/biometric/multi-face-verify", 
                               json=payload, timeout=30)
        
        result = response.json()
        
        print(f"  Status Code: {response.status_code}")
        print(f"  Response: {json.dumps(result, indent=2)}")
        
        if response.status_code == 403 and result.get('lockdown'):
            print("  ✅ EMERGENCY LOCKDOWN ACTIVE - Multi-face verification properly blocked!")
        else:
            print("  🚨 ALERT: Multi-face lockdown may not be working!")
            
    except Exception as e:
        print(f"  ❌ Multi-face test failed: {e}")
    
    print("\n" + "=" * 50)
    print("🔒 EMERGENCY LOCKDOWN TEST COMPLETE")
    print("✅ If all services show 403 status with lockdown=true, security is maximized")

if __name__ == "__main__":
    test_emergency_lockdown()

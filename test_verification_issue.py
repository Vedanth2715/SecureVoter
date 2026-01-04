#!/usr/bin/env python3
"""
Test script to diagnose the face verification issue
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
REGISTERED_VOTER_ID = "68edd7843369a6763111d6c0"  # From face_encodings directory

def create_test_image():
    """Create a simple test image with a face-like pattern"""
    # Create a 200x200 image with some patterns that might be detected as face
    img = np.random.randint(0, 255, (200, 200, 3), dtype=np.uint8)
    
    # Add some face-like patterns
    # Eyes
    cv2.circle(img, (60, 80), 10, (0, 0, 0), -1)
    cv2.circle(img, (140, 80), 10, (0, 0, 0), -1)
    
    # Nose
    cv2.circle(img, (100, 110), 5, (100, 100, 100), -1)
    
    # Mouth
    cv2.ellipse(img, (100, 150), (20, 10), 0, 0, 180, (0, 0, 0), 2)
    
    return img

def image_to_base64(img):
    """Convert image to base64 string"""
    _, buffer = cv2.imencode('.jpg', img)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{img_base64}"

def test_biometric_service_direct():
    """Test biometric service directly"""
    print("🔍 Testing Biometric Service Direct Verification...")
    
    # Create test image
    test_img = create_test_image()
    
    # Save as file for form data
    test_file_path = "/tmp/test_face.jpg"
    cv2.imwrite(test_file_path, test_img)
    
    try:
        # Test with registered voter
        print(f"✅ Testing with registered voter: {REGISTERED_VOTER_ID}")
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': REGISTERED_VOTER_ID}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {json.dumps(response.json(), indent=2)}")
        
        # Test with unknown voter
        print(f"\n❌ Testing with unknown voter: unknown123")
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': 'unknown123'}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {json.dumps(response.json(), indent=2)}")
        
    except Exception as e:
        print(f"❌ Direct test failed: {e}")
    finally:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)

def test_backend_verification():
    """Test backend verification endpoint"""
    print("\n🔍 Testing Backend Verification Endpoint...")
    
    test_img = create_test_image()
    img_base64 = image_to_base64(test_img)
    
    try:
        # Test with registered voter
        print(f"✅ Testing with registered voter: {REGISTERED_VOTER_ID}")
        payload = {
            'voterId': REGISTERED_VOTER_ID,
            'imageData': img_base64,
            'challengeType': 'blink',
            'sessionId': 'test_session_123'
        }
        
        response = requests.post(f"{BACKEND_SERVICE_URL}/api/biometric/verify-voter", 
                               json=payload, timeout=30)
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {json.dumps(response.json(), indent=2)}")
        
        # Test with unknown voter
        print(f"\n❌ Testing with unknown voter: unknown123")
        payload['voterId'] = 'unknown123'
        
        response = requests.post(f"{BACKEND_SERVICE_URL}/api/biometric/verify-voter", 
                               json=payload, timeout=30)
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {json.dumps(response.json(), indent=2)}")
        
    except Exception as e:
        print(f"❌ Backend test failed: {e}")

def test_face_detection():
    """Test face detection endpoint"""
    print("\n🔍 Testing Face Detection...")
    
    test_img = create_test_image()
    img_base64 = image_to_base64(test_img)
    
    try:
        payload = {'imageData': img_base64}
        response = requests.post(f"{BIOMETRIC_SERVICE_URL}/detect-faces", 
                               json=payload, timeout=30)
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {json.dumps(response.json(), indent=2)}")
        
    except Exception as e:
        print(f"❌ Face detection test failed: {e}")

if __name__ == "__main__":
    print("🚨 DIAGNOSING FACE VERIFICATION ISSUE")
    print("=" * 50)
    
    # Test face detection first
    test_face_detection()
    
    # Test biometric service direct
    test_biometric_service_direct()
    
    # Test backend verification
    test_backend_verification()
    
    print("\n" + "=" * 50)
    print("🔚 Diagnosis Complete")

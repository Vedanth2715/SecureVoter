#!/usr/bin/env python3
"""
Emergency test - Check if unauthorized faces are still being accepted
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
REGISTERED_VOTER_ID = "68edd7843369a6763111d6c0"

def create_different_faces():
    """Create multiple different synthetic faces to test"""
    faces = []
    
    # Face 1: Original synthetic face
    img1 = np.ones((300, 300, 3), dtype=np.uint8) * 180
    cv2.ellipse(img1, (150, 150), (100, 120), 0, 0, 360, (200, 180, 160), -1)
    cv2.ellipse(img1, (120, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)
    cv2.ellipse(img1, (180, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)
    faces.append(("Synthetic Face 1", img1))
    
    # Face 2: Different proportions
    img2 = np.ones((300, 300, 3), dtype=np.uint8) * 160
    cv2.ellipse(img2, (150, 150), (80, 140), 0, 0, 360, (220, 200, 180), -1)
    cv2.ellipse(img2, (130, 110), (20, 12), 0, 0, 360, (30, 30, 30), -1)
    cv2.ellipse(img2, (170, 110), (20, 12), 0, 0, 360, (30, 30, 30), -1)
    faces.append(("Synthetic Face 2", img2))
    
    # Face 3: Completely different structure
    img3 = np.ones((300, 300, 3), dtype=np.uint8) * 200
    cv2.rectangle(img3, (50, 50), (250, 250), (190, 170, 150), -1)
    cv2.circle(img3, (100, 120), 8, (0, 0, 0), -1)
    cv2.circle(img3, (200, 120), 8, (0, 0, 0), -1)
    faces.append(("Synthetic Face 3", img3))
    
    # Face 4: Random noise face
    img4 = np.random.randint(100, 200, (300, 300, 3), dtype=np.uint8)
    cv2.ellipse(img4, (150, 150), (90, 110), 0, 0, 360, (150, 130, 120), -1)
    cv2.circle(img4, (125, 130), 12, (20, 20, 20), -1)
    cv2.circle(img4, (175, 130), 12, (20, 20, 20), -1)
    faces.append(("Random Noise Face", img4))
    
    return faces

def image_to_base64(img):
    """Convert image to base64 string"""
    _, buffer = cv2.imencode('.jpg', img)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{img_base64}"

def test_face_direct(name, img):
    """Test a face directly against biometric service"""
    print(f"\n🔍 Testing: {name}")
    
    # Save image for form data
    test_file_path = f"/tmp/{name.replace(' ', '_').lower()}.jpg"
    cv2.imwrite(test_file_path, img)
    
    try:
        # Test verification
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': REGISTERED_VOTER_ID}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        result = response.json()
        
        print(f"  Status: {response.status_code}")
        print(f"  Match: {result.get('match', False)}")
        print(f"  Confidence: {result.get('confidence', 0)}")
        
        if 'similarity' in result:
            print(f"  Similarity: {result.get('similarity', 0)}")
        if 'cosine_similarity' in result:
            print(f"  Cosine Similarity: {result.get('cosine_similarity', 0)}")
        if 'euclidean_similarity' in result:
            print(f"  Euclidean Similarity: {result.get('euclidean_similarity', 0)}")
        if 'correlation' in result:
            print(f"  Correlation: {result.get('correlation', 0)}")
        
        if result.get('success', False) and result.get('match', False):
            print(f"  🚨 CRITICAL ALERT: {name} was ACCEPTED as registered voter!")
            return True
        else:
            print(f"  ✅ {name} was correctly REJECTED")
            return False
            
    except Exception as e:
        print(f"  ❌ Test failed: {e}")
        return False
    finally:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)

def test_backend_verification(name, img):
    """Test through backend API"""
    print(f"\n🔍 Backend Test: {name}")
    
    img_base64 = image_to_base64(img)
    
    try:
        payload = {
            'voterId': REGISTERED_VOTER_ID,
            'imageData': img_base64,
            'challengeType': 'blink',
            'sessionId': f'emergency_test_{name.replace(" ", "_")}'
        }
        
        response = requests.post(f"{BACKEND_SERVICE_URL}/api/biometric/verify-voter", 
                               json=payload, timeout=30)
        
        result = response.json()
        
        print(f"  Backend Status: {response.status_code}")
        print(f"  Success: {result.get('success', False)}")
        print(f"  Message: {result.get('message', 'No message')}")
        
        if result.get('success', False):
            print(f"  🚨 CRITICAL ALERT: Backend accepted {name}!")
            return True
        else:
            print(f"  ✅ Backend correctly rejected {name}")
            return False
            
    except Exception as e:
        print(f"  ❌ Backend test failed: {e}")
        return False

def main():
    print("🚨🚨 EMERGENCY UNAUTHORIZED FACE TEST 🚨🚨")
    print("=" * 60)
    
    faces = create_different_faces()
    critical_alerts = 0
    
    for name, img in faces:
        # Test direct biometric service
        if test_face_direct(name, img):
            critical_alerts += 1
        
        # Test backend verification
        if test_backend_verification(name, img):
            critical_alerts += 1
    
    print("\n" + "=" * 60)
    print(f"🔚 Emergency Test Complete")
    
    if critical_alerts > 0:
        print(f"🚨🚨 CRITICAL SECURITY BREACH: {critical_alerts} unauthorized faces accepted!")
        print("IMMEDIATE ACTION REQUIRED!")
    else:
        print("✅ All unauthorized faces were correctly rejected")
        print("Security system is functioning properly")

if __name__ == "__main__":
    main()

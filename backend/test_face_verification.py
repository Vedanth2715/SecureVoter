#!/usr/bin/env python3
"""
Test script to verify the face recognition system is working properly
"""

import cv2
import numpy as np
import base64
import requests
import json

BIOMETRIC_SERVICE_URL = 'http://localhost:5002'
BACKEND_URL = 'http://localhost:5001'

def create_test_face_image():
    """Create a simple test face image"""
    # Create a 640x480 black image
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    
    # Draw a simple face-like pattern
    # Face outline (circle)
    cv2.circle(img, (320, 240), 100, (200, 200, 200), 2)
    
    # Eyes
    cv2.circle(img, (295, 220), 15, (255, 255, 255), -1)
    cv2.circle(img, (345, 220), 15, (255, 255, 255), -1)
    cv2.circle(img, (295, 220), 8, (0, 0, 0), -1)
    cv2.circle(img, (345, 220), 8, (0, 0, 0), -1)
    
    # Nose
    cv2.line(img, (320, 235), (320, 255), (150, 150, 150), 2)
    cv2.line(img, (320, 255), (315, 260), (150, 150, 150), 2)
    cv2.line(img, (320, 255), (325, 260), (150, 150, 150), 2)
    
    # Mouth
    cv2.ellipse(img, (320, 275), (20, 10), 0, 0, 180, (100, 100, 100), 2)
    
    return img

def image_to_base64(img):
    """Convert image to base64 data URL"""
    _, buffer = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    img_base64 = base64.b64encode(buffer).decode()
    return f"data:image/jpeg;base64,{img_base64}"

def test_face_detection():
    """Test face detection endpoint"""
    print("🔍 Testing face detection...")
    
    test_img = create_test_face_image()
    img_data = image_to_base64(test_img)
    
    try:
        response = requests.post(f'{BIOMETRIC_SERVICE_URL}/detect-faces', 
                               json={'imageData': img_data}, 
                               timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Face detection successful: {data}")
            return data.get('faceCount', 0) == 1
        else:
            print(f"   ❌ Face detection failed: {response.status_code} {response.text}")
            return False
    except Exception as e:
        print(f"   ❌ Face detection error: {e}")
        return False

def test_face_quality_check():
    """Test face quality check endpoint"""
    print("🔍 Testing face quality check...")
    
    test_img = create_test_face_image()
    img_data = image_to_base64(test_img)
    
    try:
        response = requests.post(f'{BIOMETRIC_SERVICE_URL}/check-quality', 
                               json={'imageData': img_data}, 
                               timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Quality check successful: {data}")
            return True
        else:
            print(f"   ❌ Quality check failed: {response.status_code} {response.text}")
            return False
    except Exception as e:
        print(f"   ❌ Quality check error: {e}")
        return False

def test_backend_face_detection():
    """Test backend face detection endpoint"""
    print("🔍 Testing backend face detection...")
    
    test_img = create_test_face_image()
    img_data = image_to_base64(test_img)
    
    try:
        response = requests.post(f'{BACKEND_URL}/api/biometric/detect-faces', 
                               json={'imageData': img_data}, 
                               timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Backend face detection successful: {data}")
            return True
        else:
            print(f"   ❌ Backend face detection failed: {response.status_code} {response.text}")
            return False
    except Exception as e:
        print(f"   ❌ Backend face detection error: {e}")
        return False

def test_face_verification_with_known_voter():
    """Test face verification with a known voter ID"""
    print("🔍 Testing face verification with known voter...")
    
    # Use a known voter ID from the database
    voter_id = "68d7a74d6141395fd9185d2d"  # vedanth
    
    test_img = create_test_face_image()
    img_data = image_to_base64(test_img)
    
    # Create form data for the biometric service
    import io
    from requests_toolbelt.multipart.encoder import MultipartEncoder
    
    # Convert base64 back to bytes for form upload
    img_bytes = base64.b64decode(img_data.split(',')[1])
    
    try:
        multipart_data = MultipartEncoder(
            fields={
                'voter_id': voter_id,
                'image': ('image.jpg', io.BytesIO(img_bytes), 'image/jpeg')
            }
        )
        
        response = requests.post(f'{BIOMETRIC_SERVICE_URL}/verify-face',
                               data=multipart_data,
                               headers={'Content-Type': multipart_data.content_type},
                               timeout=15)
        
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Face verification response: {data}")
            return True
        else:
            print(f"   ❌ Face verification failed: {response.status_code} {response.text}")
            return False
    except Exception as e:
        print(f"   ❌ Face verification error: {e}")
        return False

def main():
    """Run all tests"""
    print("🚀 Starting face recognition system tests...")
    print()
    
    tests = [
        ("Face Detection (Direct)", test_face_detection),
        ("Face Quality Check", test_face_quality_check),
        ("Backend Face Detection", test_backend_face_detection),
        ("Face Verification (Known Voter)", test_face_verification_with_known_voter)
    ]
    
    results = []
    
    for test_name, test_func in tests:
        print(f"📋 Test: {test_name}")
        try:
            result = test_func()
            results.append((test_name, result))
        except Exception as e:
            print(f"   💥 Test crashed: {e}")
            results.append((test_name, False))
        print()
    
    print("📊 Test Results Summary:")
    print("=" * 50)
    for test_name, result in results:
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"   {status} - {test_name}")
    
    passed = sum(1 for _, result in results if result)
    total = len(results)
    print(f"\nOverall: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! Face recognition system is working properly.")
    else:
        print("⚠️ Some tests failed. Check the system configuration.")

if __name__ == '__main__':
    main()

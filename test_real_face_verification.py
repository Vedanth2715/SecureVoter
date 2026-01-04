#!/usr/bin/env python3
"""
Test script with real face capture to diagnose verification
"""

import requests
import json
import base64
import cv2
import numpy as np
import os
import time

# Configuration
BIOMETRIC_SERVICE_URL = "http://localhost:5002"
BACKEND_SERVICE_URL = "http://localhost:5001"
REGISTERED_VOTER_ID = "68edd7843369a6763111d6c0"

def capture_face_image():
    """Capture a real face image from webcam"""
    print("📷 Opening webcam to capture test face...")
    cap = cv2.VideoCapture(0)
    
    if not cap.isOpened():
        print("❌ Could not open webcam")
        return None
    
    print("📸 Press SPACE to capture image, ESC to exit")
    
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        
        cv2.imshow('Face Capture - Press SPACE to capture, ESC to exit', frame)
        
        key = cv2.waitKey(1) & 0xFF
        if key == 32:  # Space key
            cap.release()
            cv2.destroyAllWindows()
            print("✅ Face captured successfully")
            return frame
        elif key == 27:  # ESC key
            break
    
    cap.release()
    cv2.destroyAllWindows()
    return None

def create_realistic_face():
    """Create a more realistic face pattern"""
    # Create a 300x300 image with face-like structure
    img = np.ones((300, 300, 3), dtype=np.uint8) * 180  # Light gray background
    
    # Face oval
    cv2.ellipse(img, (150, 150), (100, 120), 0, 0, 360, (200, 180, 160), -1)
    
    # Eyes
    cv2.ellipse(img, (120, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)  # Left eye
    cv2.ellipse(img, (180, 120), (15, 8), 0, 0, 360, (50, 50, 50), -1)  # Right eye
    
    # Eye pupils
    cv2.circle(img, (120, 120), 5, (0, 0, 0), -1)
    cv2.circle(img, (180, 120), 5, (0, 0, 0), -1)
    
    # Eyebrows
    cv2.ellipse(img, (120, 105), (18, 5), 0, 0, 180, (80, 60, 40), 3)
    cv2.ellipse(img, (180, 105), (18, 5), 0, 0, 180, (80, 60, 40), 3)
    
    # Nose
    pts = np.array([[150, 140], [145, 155], [155, 155]], np.int32)
    cv2.fillPoly(img, [pts], (150, 120, 100))
    
    # Mouth
    cv2.ellipse(img, (150, 180), (20, 8), 0, 0, 180, (120, 80, 80), 2)
    
    # Add some texture/noise for more realism
    noise = np.random.normal(0, 10, img.shape).astype(np.int16)
    img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    
    return img

def image_to_base64(img):
    """Convert image to base64 string"""
    _, buffer = cv2.imencode('.jpg', img)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{img_base64}"

def test_with_real_face():
    """Test verification with realistic face"""
    print("🎭 Testing with realistic synthetic face...")
    
    test_img = create_realistic_face()
    img_base64 = image_to_base64(test_img)
    
    # Save for debugging
    cv2.imwrite("/tmp/realistic_face.jpg", test_img)
    print("💾 Saved test image to /tmp/realistic_face.jpg")
    
    # Test face detection first
    print("\n🔍 Testing Face Detection...")
    try:
        payload = {'imageData': img_base64}
        response = requests.post(f"{BIOMETRIC_SERVICE_URL}/detect-faces", 
                               json=payload, timeout=30)
        
        print(f"Face Detection Status: {response.status_code}")
        result = response.json()
        print(f"Faces detected: {result.get('faceCount', 0)}")
        
        if result.get('faceCount', 0) == 0:
            print("⚠️ No faces detected in synthetic image - this is expected")
            print("💡 The system correctly rejects non-real faces")
            return
        
    except Exception as e:
        print(f"❌ Face detection failed: {e}")
        return
    
    # If faces detected, test verification
    print(f"\n🔐 Testing verification with registered voter...")
    
    # Save as file for form data
    test_file_path = "/tmp/realistic_face.jpg"
    
    try:
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': REGISTERED_VOTER_ID}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        print(f"Verification Status: {response.status_code}")
        result = response.json()
        print(f"Match: {result.get('match', False)}")
        print(f"Confidence: {result.get('confidence', 0)}")
        
        if result.get('success', False) and result.get('match', False):
            print("🚨 WARNING: Synthetic face was accepted! This might indicate an issue.")
        else:
            print("✅ Synthetic face was correctly rejected")
        
    except Exception as e:
        print(f"❌ Verification test failed: {e}")

def test_webcam_capture():
    """Test with real webcam capture"""
    print("\n📷 Testing with webcam capture...")
    
    face_img = capture_face_image()
    if face_img is None:
        print("❌ No face captured from webcam")
        return
    
    img_base64 = image_to_base64(face_img)
    
    # Test detection
    print("🔍 Testing detection on captured face...")
    try:
        payload = {'imageData': img_base64}
        response = requests.post(f"{BIOMETRIC_SERVICE_URL}/detect-faces", 
                               json=payload, timeout=30)
        
        print(f"Detection Status: {response.status_code}")
        result = response.json()
        face_count = result.get('faceCount', 0)
        print(f"Faces detected: {face_count}")
        
        if face_count == 0:
            print("⚠️ No face detected in webcam image")
            return
        elif face_count > 1:
            print(f"⚠️ Multiple faces detected: {face_count}")
            return
        
    except Exception as e:
        print(f"❌ Detection failed: {e}")
        return
    
    # Test verification
    print(f"🔐 Testing verification against registered voter...")
    
    test_file_path = "/tmp/webcam_face.jpg"
    cv2.imwrite(test_file_path, face_img)
    
    try:
        with open(test_file_path, 'rb') as f:
            files = {'image': f}
            data = {'voter_id': REGISTERED_VOTER_ID}
            response = requests.post(f"{BIOMETRIC_SERVICE_URL}/verify-face", files=files, data=data, timeout=30)
        
        print(f"Verification Status: {response.status_code}")
        result = response.json()
        print(f"Match: {result.get('match', False)}")
        print(f"Confidence: {result.get('confidence', 0)}")
        
        if result.get('success', False) and result.get('match', False):
            print("🚨 CRITICAL: Unregistered face was accepted as registered voter!")
            print("📊 Verification Details:")
            if 'similarity' in result:
                print(f"  - Similarity: {result['similarity']}")
            if 'cosine_similarity' in result:
                print(f"  - Cosine Similarity: {result['cosine_similarity']}")
            if 'threshold' in result:
                print(f"  - Threshold: {result['threshold']}")
        else:
            print("✅ Unregistered face was correctly rejected")
            print(f"📊 Rejection reason: {result.get('message', 'Unknown')}")
        
    except Exception as e:
        print(f"❌ Verification test failed: {e}")
    finally:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)

def main():
    print("🚨 COMPREHENSIVE FACE VERIFICATION TEST")
    print("=" * 60)
    
    # Test 1: Realistic synthetic face
    test_with_real_face()
    
    # Test 2: Real webcam capture (optional)
    user_input = input("\n📷 Test with webcam capture? (y/N): ").lower()
    if user_input == 'y':
        test_webcam_capture()
    else:
        print("⏭️ Skipping webcam test")
    
    print("\n" + "=" * 60)
    print("🔚 Comprehensive Test Complete")
    print("\n💡 Key Points:")
    print("  - If synthetic faces are rejected: System is working correctly")
    print("  - If unregistered real faces are accepted: Security issue exists")
    print("  - The system should only accept the exact registered face")

if __name__ == "__main__":
    main()

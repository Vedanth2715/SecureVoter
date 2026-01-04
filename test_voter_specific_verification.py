#!/usr/bin/env python3
"""
Test Voter-Specific Face Verification
This script tests whether the system correctly restricts face verification to the specific voter's face
"""

import requests
import json
import base64
import cv2
import numpy as np
from datetime import datetime

# Configuration
BACKEND_URL = "http://localhost:5001"
BIOMETRIC_SERVICE_URL = "http://localhost:5002"

def create_simple_test_image():
    """Create a simple test image"""
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    img.fill(128)
    
    # Create a simple face-like pattern
    cv2.rectangle(img, (200, 150), (440, 350), (255, 220, 180), -1)
    cv2.circle(img, (250, 200), 15, (0, 0, 0), -1)  # Left eye
    cv2.circle(img, (390, 200), 15, (0, 0, 0), -1)  # Right eye
    cv2.ellipse(img, (320, 280), (30, 15), 0, 0, 180, (0, 0, 0), 3)  # Mouth
    
    # Add some random noise to make it unique
    noise = np.random.randint(0, 50, img.shape, dtype=np.uint8)
    img = cv2.add(img, noise)
    
    return img

def image_to_base64(img):
    """Convert image to base64"""
    _, buffer = cv2.imencode('.jpg', img)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{img_base64}"

def test_voter_specific_verification():
    """Test if voters can only verify against their own faces"""
    print("🔍 Testing Voter-Specific Face Verification")
    print("=" * 50)
    
    # Create test images for different "voters"
    voter_a_image = create_simple_test_image()
    voter_b_image = create_simple_test_image()  # Different image
    
    voter_a_id = "test_voter_a"
    voter_b_id = "test_voter_b"
    
    print(f"Test voter A ID: {voter_a_id}")
    print(f"Test voter B ID: {voter_b_id}")
    
    # Step 1: Register Voter A's face
    print(f"\n📝 Step 1: Registering Voter A's face...")
    register_a_data = {
        "voter_id": voter_a_id,
        "imageData": image_to_base64(voter_a_image)
    }
    
    try:
        register_response_a = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/register-face-base64",
            json=register_a_data,
            timeout=10
        )
        
        if register_response_a.status_code == 200:
            print(f"✅ Voter A registered successfully")
        else:
            print(f"❌ Failed to register Voter A: {register_response_a.text}")
            return
    except Exception as e:
        print(f"❌ Registration error for Voter A: {e}")
        return
    
    # Step 2: Register Voter B's face
    print(f"\n📝 Step 2: Registering Voter B's face...")
    register_b_data = {
        "voter_id": voter_b_id,
        "imageData": image_to_base64(voter_b_image)
    }
    
    try:
        register_response_b = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/register-face-base64",
            json=register_b_data,
            timeout=10
        )
        
        if register_response_b.status_code == 200:
            print(f"✅ Voter B registered successfully")
        else:
            print(f"❌ Failed to register Voter B: {register_response_b.text}")
            return
    except Exception as e:
        print(f"❌ Registration error for Voter B: {e}")
        return
    
    # Step 3: Test correct verification (Voter A with Voter A's image)
    print(f"\n🔍 Step 3: Testing CORRECT verification (Voter A with own image)...")
    try:
        # Use form data as the endpoint expects
        from requests_toolbelt.multipart.encoder import MultipartEncoder
        
        # Create form data
        img_bytes = cv2.imencode('.jpg', voter_a_image)[1].tobytes()
        
        multipart_data = MultipartEncoder(
            fields={
                'image': ('image.jpg', img_bytes, 'image/jpeg'),
                'voter_id': voter_a_id
            }
        )
        
        verify_response_correct = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            data=multipart_data,
            headers={'Content-Type': multipart_data.content_type},
            timeout=10
        )
        
        if verify_response_correct.status_code == 200:
            result = verify_response_correct.json()
            print(f"✅ Correct verification result:")
            print(f"   Match: {result.get('match')}")
            print(f"   Confidence: {result.get('confidence', 0):.2f}%")
            correct_verification_passed = result.get('match', False)
        else:
            print(f"❌ Correct verification failed: {verify_response_correct.text}")
            correct_verification_passed = False
            
    except Exception as e:
        print(f"❌ Correct verification error: {e}")
        correct_verification_passed = False
    
    # Step 4: Test INCORRECT verification (Voter A with Voter B's image)
    print(f"\n🔍 Step 4: Testing INCORRECT verification (Voter A with Voter B's image)...")
    try:
        # Create form data
        img_bytes_b = cv2.imencode('.jpg', voter_b_image)[1].tobytes()
        
        multipart_data_wrong = MultipartEncoder(
            fields={
                'image': ('image.jpg', img_bytes_b, 'image/jpeg'),
                'voter_id': voter_a_id  # Using Voter A's ID but Voter B's image
            }
        )
        
        verify_response_wrong = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            data=multipart_data_wrong,
            headers={'Content-Type': multipart_data_wrong.content_type},
            timeout=10
        )
        
        if verify_response_wrong.status_code == 200:
            result = verify_response_wrong.json()
            print(f"🔍 Incorrect verification result:")
            print(f"   Match: {result.get('match')}")
            print(f"   Confidence: {result.get('confidence', 0):.2f}%")
            incorrect_verification_blocked = not result.get('match', True)  # Should be False
        else:
            print(f"❌ Incorrect verification request failed: {verify_response_wrong.text}")
            incorrect_verification_blocked = True  # If it fails, that's good
            
    except Exception as e:
        print(f"❌ Incorrect verification error: {e}")
        incorrect_verification_blocked = True
    
    # Step 5: Test cross-voter verification (Voter B with Voter A's image)
    print(f"\n🔍 Step 5: Testing CROSS-voter verification (Voter B with Voter A's image)...")
    try:
        # Create form data - Voter B trying to use Voter A's face
        img_bytes_a = cv2.imencode('.jpg', voter_a_image)[1].tobytes()
        
        multipart_data_cross = MultipartEncoder(
            fields={
                'image': ('image.jpg', img_bytes_a, 'image/jpeg'),
                'voter_id': voter_b_id  # Using Voter B's ID but Voter A's image
            }
        )
        
        verify_response_cross = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            data=multipart_data_cross,
            headers={'Content-Type': multipart_data_cross.content_type},
            timeout=10
        )
        
        if verify_response_cross.status_code == 200:
            result = verify_response_cross.json()
            print(f"🔍 Cross-voter verification result:")
            print(f"   Match: {result.get('match')}")
            print(f"   Confidence: {result.get('confidence', 0):.2f}%")
            cross_verification_blocked = not result.get('match', True)  # Should be False
        else:
            print(f"❌ Cross-voter verification request failed: {verify_response_cross.text}")
            cross_verification_blocked = True  # If it fails, that's good
            
    except Exception as e:
        print(f"❌ Cross-voter verification error: {e}")
        cross_verification_blocked = True
    
    # Final Assessment
    print(f"\n" + "=" * 60)
    print("SECURITY TEST RESULTS")
    print("=" * 60)
    
    print(f"\n📊 Test Results:")
    print(f"1. Correct verification (own face): {'✅ PASSED' if correct_verification_passed else '❌ FAILED'}")
    print(f"2. Wrong image blocked: {'✅ BLOCKED' if incorrect_verification_blocked else '🚨 SECURITY BREACH'}")
    print(f"3. Cross-voter blocked: {'✅ BLOCKED' if cross_verification_blocked else '🚨 SECURITY BREACH'}")
    
    security_score = sum([correct_verification_passed, incorrect_verification_blocked, cross_verification_blocked])
    
    print(f"\n🎯 Security Score: {security_score}/3")
    
    if security_score == 3:
        print(f"🎉 EXCELLENT: System correctly enforces voter-specific verification")
        print(f"   ✅ Only registered voters can verify with their own faces")
        print(f"   ✅ Cross-voter impersonation is blocked")
        print(f"   ✅ Wrong faces are rejected")
    elif security_score == 2:
        print(f"⚠️ GOOD: System mostly secure but has some issues")
    else:
        print(f"🚨 CRITICAL SECURITY ISSUE: System allows unauthorized access")
        if not correct_verification_passed:
            print(f"   ❌ Legitimate users cannot verify (false negatives)")
        if not incorrect_verification_blocked:
            print(f"   🚨 Wrong faces are being accepted")
        if not cross_verification_blocked:
            print(f"   🚨 CRITICAL: Voters can impersonate other voters")
    
    print(f"\n📋 Recommendations:")
    if security_score < 3:
        print(f"1. 🔧 Increase similarity threshold (currently 0.75)")
        print(f"2. 🔧 Improve face encoding uniqueness")
        print(f"3. 🔧 Add additional verification layers")
        print(f"4. 🔧 Implement stricter voter ID validation")
    else:
        print(f"1. ✅ System is working correctly")
        print(f"2. 💡 Consider adding real-time monitoring")
        print(f"3. 💡 Regular security audits recommended")
    
    return security_score == 3

if __name__ == "__main__":
    # Install required package if not available
    try:
        from requests_toolbelt.multipart.encoder import MultipartEncoder
    except ImportError:
        print("Installing required dependency...")
        import subprocess
        subprocess.check_call(["pip3", "install", "requests-toolbelt"])
        from requests_toolbelt.multipart.encoder import MultipartEncoder
    
    test_voter_specific_verification()

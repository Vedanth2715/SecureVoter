#!/usr/bin/env python3
"""
Test Cross-Voter Impersonation
Tests if one voter's face can be used to authenticate as another voter
"""

import requests
import base64
import cv2
import numpy as np

BIOMETRIC_SERVICE_URL = "http://localhost:5002"

# Real voter IDs from the system
VOTER_A_ID = "68edcd0e3cb04c1b0798309f"
VOTER_B_ID = "68d42c878f911976db8c1adb"

def create_test_face_image():
    """Create a realistic test face image"""
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    img.fill(128)  # Gray background
    
    # Create a more realistic face shape
    center_x, center_y = 320, 240
    
    # Face outline (ellipse)
    cv2.ellipse(img, (center_x, center_y), (100, 120), 0, 0, 360, (255, 220, 180), -1)
    
    # Eyes
    cv2.circle(img, (center_x - 30, center_y - 20), 8, (50, 50, 50), -1)  # Left eye
    cv2.circle(img, (center_x + 30, center_y - 20), 8, (50, 50, 50), -1)  # Right eye
    
    # Nose
    cv2.line(img, (center_x, center_y - 5), (center_x - 5, center_y + 10), (200, 180, 160), 2)
    
    # Mouth
    cv2.ellipse(img, (center_x, center_y + 30), (20, 8), 0, 0, 180, (150, 100, 100), 2)
    
    # Add some texture/noise to make it more realistic
    noise = np.random.randint(0, 20, img.shape, dtype=np.uint8)
    img = cv2.add(img, noise)
    
    return img

def test_cross_voter_authentication():
    """Test if voter A's face can be used to authenticate as voter B"""
    print("🔍 Cross-Voter Impersonation Security Test")
    print("=" * 50)
    print(f"Testing if voter {VOTER_A_ID[:8]}... can impersonate {VOTER_B_ID[:8]}...")
    
    # Create a test image
    test_image = create_test_face_image()
    
    # First, try to register this face for voter A
    print(f"\n📝 Step 1: Registering test face for voter A ({VOTER_A_ID[:8]}...)...")
    
    _, buffer = cv2.imencode('.jpg', test_image)
    img_base64 = base64.b64encode(buffer).decode('utf-8')
    image_data = f"data:image/jpeg;base64,{img_base64}"
    
    try:
        register_response = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/register-face-base64",
            json={
                "voter_id": VOTER_A_ID,
                "imageData": image_data
            },
            timeout=10
        )
        
        if register_response.status_code == 200:
            print(f"✅ Test face registered for voter A")
        else:
            print(f"❌ Failed to register test face: {register_response.text}")
            return
            
    except Exception as e:
        print(f"❌ Registration error: {e}")
        return
    
    # Step 2: Try to authenticate with voter A's face using voter A's ID (should work)
    print(f"\n🔍 Step 2: Testing legitimate authentication (voter A with own face)...")
    
    try:
        from requests_toolbelt.multipart.encoder import MultipartEncoder
        
        img_bytes = cv2.imencode('.jpg', test_image)[1].tobytes()
        
        multipart_data_legitimate = MultipartEncoder(
            fields={
                'image': ('image.jpg', img_bytes, 'image/jpeg'),
                'voter_id': VOTER_A_ID
            }
        )
        
        verify_response_legitimate = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            data=multipart_data_legitimate,
            headers={'Content-Type': multipart_data_legitimate.content_type},
            timeout=10
        )
        
        if verify_response_legitimate.status_code == 200:
            result = verify_response_legitimate.json()
            legitimate_success = result.get('match', False)
            legitimate_confidence = result.get('confidence', 0)
            print(f"✅ Legitimate verification result:")
            print(f"   Match: {legitimate_success}")
            print(f"   Confidence: {legitimate_confidence:.2f}%")
        else:
            print(f"❌ Legitimate verification failed: {verify_response_legitimate.text}")
            legitimate_success = False
            legitimate_confidence = 0
            
    except Exception as e:
        print(f"❌ Legitimate verification error: {e}")
        legitimate_success = False
        legitimate_confidence = 0
    
    # Step 3: Try to authenticate with voter A's face using voter B's ID (should fail)
    print(f"\n🔍 Step 3: Testing IMPERSONATION ATTACK (voter A's face with voter B's ID)...")
    
    try:
        img_bytes = cv2.imencode('.jpg', test_image)[1].tobytes()
        
        multipart_data_impersonation = MultipartEncoder(
            fields={
                'image': ('image.jpg', img_bytes, 'image/jpeg'),
                'voter_id': VOTER_B_ID  # Using voter B's ID but voter A's face
            }
        )
        
        verify_response_impersonation = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            data=multipart_data_impersonation,
            headers={'Content-Type': multipart_data_impersonation.content_type},
            timeout=10
        )
        
        if verify_response_impersonation.status_code == 200:
            result = verify_response_impersonation.json()
            impersonation_blocked = not result.get('match', True)  # Should be False (blocked)
            impersonation_confidence = result.get('confidence', 0)
            print(f"🔍 Impersonation attempt result:")
            print(f"   Match: {result.get('match')}")
            print(f"   Confidence: {impersonation_confidence:.2f}%")
            print(f"   Status: {'🚨 SECURITY BREACH' if not impersonation_blocked else '✅ BLOCKED'}")
        else:
            print(f"❌ Impersonation verification failed: {verify_response_impersonation.text}")
            impersonation_blocked = True  # If it fails, that's good
            impersonation_confidence = 0
            
    except Exception as e:
        print(f"❌ Impersonation verification error: {e}")
        impersonation_blocked = True
        impersonation_confidence = 0
    
    # Final Assessment
    print(f"\n" + "=" * 60)
    print("SECURITY ANALYSIS")
    print("=" * 60)
    
    print(f"\n📊 Results:")
    print(f"1. Legitimate auth (A → A): {'✅ SUCCESS' if legitimate_success else '❌ FAILED'} ({legitimate_confidence:.1f}%)")
    print(f"2. Impersonation (A → B):   {'🚨 BREACH' if not impersonation_blocked else '✅ BLOCKED'} ({impersonation_confidence:.1f}%)")
    
    if legitimate_success and impersonation_blocked:
        print(f"\n🎉 SECURITY TEST PASSED!")
        print(f"   ✅ System correctly identifies legitimate voters")
        print(f"   ✅ System blocks cross-voter impersonation attempts")
        print(f"   ✅ Face verification is voter-specific")
        print(f"\nYour presentation is SAFE! The system is working correctly.")
        return True
    elif not legitimate_success and impersonation_blocked:
        print(f"\n⚠️ PARTIAL ISSUE:")
        print(f"   ❌ Legitimate voters cannot authenticate (may need threshold adjustment)")
        print(f"   ✅ Cross-voter impersonation is blocked")
        return False
    elif legitimate_success and not impersonation_blocked:
        print(f"\n🚨 CRITICAL SECURITY FLAW!")
        print(f"   ✅ Legitimate voters can authenticate")
        print(f"   🚨 VOTERS CAN IMPERSONATE OTHER VOTERS!")
        print(f"   🔧 IMMEDIATE FIX REQUIRED FOR PRESENTATION!")
        return False
    else:
        print(f"\n❌ SYSTEM NOT WORKING:")
        print(f"   ❌ Legitimate voters cannot authenticate")
        print(f"   ❌ Security status unclear")
        return False

if __name__ == "__main__":
    # Install required package if needed
    try:
        from requests_toolbelt.multipart.encoder import MultipartEncoder
    except ImportError:
        print("Installing required dependency...")
        import subprocess
        subprocess.check_call(["pip3", "install", "requests-toolbelt"])
        from requests_toolbelt.multipart.encoder import MultipartEncoder
    
    test_cross_voter_authentication()

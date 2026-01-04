#!/usr/bin/env python3
"""
Test Face Recognition System
Verifies that each voter can only authenticate as themselves
"""

import cv2
import base64
import requests
import json
import time

# Biometric service URL
BIOMETRIC_SERVICE_URL = "http://localhost:5002"

# Registered voters with face encodings
REGISTERED_VOTERS = [
    {"id": "68ede1423369a6763111d980", "name": "12345"},
    {"id": "68ede84999947325a6971626", "name": "ankith"}
]

def capture_face_image():
    """Capture image from webcam"""
    print("📷 Opening camera to capture face...")
    
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("❌ Cannot open camera")
        return None
    
    print("Press SPACE to capture image, ESC to cancel")
    
    while True:
        ret, frame = cap.read()
        if not ret:
            print("❌ Cannot read from camera")
            break
        
        cv2.imshow('Face Capture - Press SPACE to capture, ESC to cancel', frame)
        
        key = cv2.waitKey(1) & 0xFF
        if key == 32:  # SPACE key
            cap.release()
            cv2.destroyAllWindows()
            return frame
        elif key == 27:  # ESC key
            break
    
    cap.release()
    cv2.destroyAllWindows()
    return None

def encode_image_to_base64(image):
    """Encode OpenCV image to base64"""
    _, buffer = cv2.imencode('.jpg', image)
    image_base64 = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{image_base64}"

def test_face_verification(voter_id, image_base64):
    """Test face verification against a specific voter ID"""
    try:
        # Convert base64 to binary for form data
        image_binary = base64.b64decode(image_base64.split(',')[1])
        
        # Prepare form data
        files = {'image': ('test.jpg', image_binary, 'image/jpeg')}
        data = {'voter_id': voter_id}
        
        # Send verification request
        response = requests.post(
            f"{BIOMETRIC_SERVICE_URL}/verify-face",
            files=files,
            data=data,
            timeout=15
        )
        
        return response.json()
        
    except Exception as e:
        return {"success": False, "error": str(e)}

def run_face_recognition_test():
    """Run comprehensive face recognition test"""
    print("🔍 Face Recognition Security Test")
    print("=" * 50)
    print()
    
    print("This test will:")
    print("1. Capture your face using the webcam")
    print("2. Test verification against each registered voter")
    print("3. Show which voter ID(s) accept your face")
    print()
    print("Expected behavior: Only YOUR registered voter ID should accept your face")
    print("All other voter IDs should REJECT your face")
    print()
    
    # Capture face image
    captured_image = capture_face_image()
    if captured_image is None:
        print("❌ Failed to capture image")
        return
    
    image_base64 = encode_image_to_base64(captured_image)
    print("✅ Image captured successfully")
    print()
    
    # Test against each registered voter
    print("🔍 Testing face verification against all registered voters...")
    print("-" * 50)
    
    results = []
    
    for voter in REGISTERED_VOTERS:
        print(f"Testing against: {voter['name']} (ID: {voter['id'][:8]}...)")
        
        result = test_face_verification(voter['id'], image_base64)
        results.append({
            'voter': voter,
            'result': result
        })
        
        if result.get('success', False) and result.get('match', False):
            confidence = result.get('confidence', 0)
            print(f"  ✅ MATCH - Confidence: {confidence:.1f}%")
        else:
            print(f"  ❌ REJECTED - {result.get('message', 'No match')}")
        
        time.sleep(1)  # Small delay between requests
    
    print()
    print("=" * 50)
    print("🔍 SECURITY TEST RESULTS")
    print("=" * 50)
    
    matches = [r for r in results if r['result'].get('success', False) and r['result'].get('match', False)]
    
    if len(matches) == 0:
        print("❌ RESULT: No voters accepted your face")
        print("   This means either:")
        print("   - You are not a registered voter")
        print("   - Your face registration needs to be updated")
        print("   - The verification thresholds are too strict")
        
    elif len(matches) == 1:
        accepted_voter = matches[0]['voter']
        confidence = matches[0]['result']['confidence']
        print(f"✅ RESULT: SECURE - Only 1 voter accepted your face")
        print(f"   Accepted by: {accepted_voter['name']} (Confidence: {confidence:.1f}%)")
        print(f"   This is the expected secure behavior!")
        
    else:
        print(f"🚨 SECURITY ISSUE: {len(matches)} voters accepted your face!")
        print("   Accepted by:")
        for match in matches:
            voter = match['voter']
            confidence = match['result']['confidence']
            print(f"   - {voter['name']}: {confidence:.1f}% confidence")
        print("   ⚠️  This indicates the system is not properly discriminating between voters")
        print("   🔧 The verification thresholds may need adjustment")
    
    print()
    print("Detailed Results:")
    print("-" * 30)
    for r in results:
        voter = r['voter']
        result = r['result']
        
        if result.get('success', False):
            match = result.get('match', False)
            confidence = result.get('confidence', 0)
            similarity = result.get('similarity', 0)
            cosine_sim = result.get('cosine_similarity', 0)
            euclidean_sim = result.get('euclidean_similarity', 0)
            correlation = result.get('correlation', 0)
            
            status = "✅ ACCEPTED" if match else "❌ REJECTED"
            print(f"{voter['name']}: {status}")
            print(f"  Confidence: {confidence:.1f}%")
            print(f"  Similarity: {similarity:.3f}")
            print(f"  Cosine: {cosine_sim:.3f}")
            print(f"  Euclidean: {euclidean_sim:.3f}")
            print(f"  Correlation: {correlation:.3f}")
        else:
            print(f"{voter['name']}: ❌ ERROR - {result.get('message', 'Unknown error')}")
        print()

if __name__ == "__main__":
    print("🔒 SecureVoter Face Recognition Test")
    print()
    
    # Check if biometric service is running
    try:
        response = requests.get(f"{BIOMETRIC_SERVICE_URL}/health", timeout=5)
        if response.status_code == 200:
            print("✅ Biometric service is running")
        else:
            print("❌ Biometric service is not responding properly")
            exit(1)
    except:
        print("❌ Cannot connect to biometric service")
        print("   Make sure the biometric service is running on http://localhost:5002")
        exit(1)
    
    print()
    run_face_recognition_test()

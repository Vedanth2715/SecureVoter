#!/usr/bin/env python3
"""
Real-time Multi-Face Detection Test
This script uses the same detection logic as the biometric service to test multi-face scenarios
"""

import cv2
import numpy as np
import base64
import requests
import json
from datetime import datetime
import time

# Configuration
BIOMETRIC_SERVICE_URL = "http://localhost:5002"

class FaceDetectionTester:
    def __init__(self):
        self.face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
        
        # Try to initialize MediaPipe
        try:
            import mediapipe as mp
            self.mp_face_detection = mp.solutions.face_detection
            self.mp_drawing = mp.solutions.drawing_utils
            self.face_detection = self.mp_face_detection.FaceDetection(model_selection=0, min_detection_confidence=0.5)
            self.has_mediapipe = True
            print("✅ MediaPipe face detection initialized")
        except ImportError:
            self.has_mediapipe = False
            print("⚠️ MediaPipe not available, using OpenCV only")
    
    def detect_faces_locally(self, image):
        """Local face detection using the same logic as the biometric service"""
        if image is None:
            return []
        
        try:
            # Use MediaPipe if available
            if self.has_mediapipe:
                rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                results = self.face_detection.process(rgb_image)
                
                faces = []
                if results.detections:
                    h, w, _ = image.shape
                    for detection in results.detections:
                        bbox = detection.location_data.relative_bounding_box
                        x = int(bbox.xmin * w)
                        y = int(bbox.ymin * h)
                        width = int(bbox.width * w)
                        height = int(bbox.height * h)
                        faces.append((x, y, width, height))
                return faces
            
            # Fallback to OpenCV
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            faces = self.face_cascade.detectMultiScale(gray, 1.1, 4, minSize=(50, 50))
            return [(x, y, w, h) for (x, y, w, h) in faces]
        
        except Exception as e:
            print(f"Face detection error: {e}")
            return []
    
    def create_synthetic_multiface_scenario(self):
        """Create a synthetic scenario with multiple detected faces"""
        print("\n🎭 Creating synthetic multi-face scenario...")
        
        # Create a larger image with distinct face-like patterns
        img = np.zeros((600, 800, 3), dtype=np.uint8)
        img.fill(50)  # Dark background
        
        # Create multiple face-like regions with better contrast and features
        faces_positions = [
            (150, 150, 150, 150),  # x, y, w, h for face 1
            (450, 200, 150, 150),  # x, y, w, h for face 2
            (300, 350, 150, 150),  # x, y, w, h for face 3
        ]
        
        for i, (x, y, w, h) in enumerate(faces_positions):
            # Create face-colored oval
            cv2.ellipse(img, (x + w//2, y + h//2), (w//2, h//2), 0, 0, 360, (220, 180, 150), -1)
            
            # Add eyes
            eye_y = y + h//3
            cv2.circle(img, (x + w//3, eye_y), 10, (0, 0, 0), -1)
            cv2.circle(img, (x + 2*w//3, eye_y), 10, (0, 0, 0), -1)
            
            # Add mouth
            mouth_y = y + 2*h//3
            cv2.ellipse(img, (x + w//2, mouth_y), (w//4, h//8), 0, 0, 180, (0, 0, 0), 2)
            
            # Add some texture/noise to make it more realistic
            noise = np.random.randint(0, 30, (h, w, 3), dtype=np.uint8)
            roi = img[y:y+h, x:x+w]
            img[y:y+h, x:x+w] = cv2.add(roi, noise)
        
        return img
    
    def test_with_webcam(self, duration_seconds=10):
        """Test with real webcam for specified duration"""
        print(f"\n📹 Starting webcam test for {duration_seconds} seconds...")
        print("   Position multiple people in front of the camera to test multi-face detection")
        
        cap = cv2.VideoCapture(0)
        
        if not cap.isOpened():
            print("❌ Could not access webcam")
            return None
        
        start_time = time.time()
        max_faces_detected = 0
        face_counts = []
        
        while time.time() - start_time < duration_seconds:
            ret, frame = cap.read()
            if not ret:
                continue
            
            # Detect faces locally
            faces = self.detect_faces_locally(frame)
            face_count = len(faces)
            face_counts.append(face_count)
            max_faces_detected = max(max_faces_detected, face_count)
            
            # Draw detected faces
            display_frame = frame.copy()
            for (x, y, w, h) in faces:
                cv2.rectangle(display_frame, (x, y), (x+w, y+h), (0, 255, 0), 2)
                cv2.putText(display_frame, f"Face {len(faces)}", (x, y-10), 
                           cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)
            
            # Show status
            status_text = f"Faces: {face_count} | Max: {max_faces_detected}"
            cv2.putText(display_frame, status_text, (10, 30), 
                       cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
            
            remaining = int(duration_seconds - (time.time() - start_time))
            cv2.putText(display_frame, f"Time: {remaining}s", (10, 70), 
                       cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
            
            cv2.imshow('Multi-Face Detection Test', display_frame)
            
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break
        
        cap.release()
        cv2.destroyAllWindows()
        
        # Return a frame with the maximum number of faces if we detected multiple
        if max_faces_detected > 1:
            print(f"✅ Detected maximum of {max_faces_detected} faces during test")
            # Return the last frame for testing
            return frame if max_faces_detected > 1 else None
        else:
            print(f"⚠️ Only detected {max_faces_detected} face(s) during test")
            return None
    
    def test_biometric_service(self, image, test_name):
        """Test the biometric service with an image"""
        if image is None:
            print(f"❌ No image to test for {test_name}")
            return None
            
        print(f"\n=== Testing Biometric Service: {test_name} ===")
        
        # First test local detection to verify our image has faces
        local_faces = self.detect_faces_locally(image)
        print(f"🔍 Local face detection: {len(local_faces)} faces")
        
        # Convert to base64 for API call
        _, buffer = cv2.imencode('.jpg', image)
        img_base64 = base64.b64encode(buffer).decode('utf-8')
        image_data = f"data:image/jpeg;base64,{img_base64}"
        
        try:
            response = requests.post(
                f"{BIOMETRIC_SERVICE_URL}/detect-faces",
                json={"imageData": image_data},
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                service_face_count = result.get('faceCount', 0)
                security_status = result.get('security_status', {})
                
                print(f"📊 Service Results:")
                print(f"   API face count: {service_face_count}")
                print(f"   Local face count: {len(local_faces)}")
                print(f"   Multiple faces detected: {security_status.get('multiple_faces_detected')}")
                print(f"   Fraud risk: {security_status.get('fraud_risk')}")
                print(f"   Recommended action: {security_status.get('recommended_action')}")
                
                # Check if this would trigger session termination
                if service_face_count > 1:
                    print(f"🚨 CRITICAL: {service_face_count} faces detected - Session would be TERMINATED")
                    return "terminate"
                elif service_face_count == 1:
                    print(f"✅ Single face detected - Session would CONTINUE")
                    return "continue"
                else:
                    print(f"⚠️ No faces detected - Warning violation")
                    return "warning"
                    
            else:
                print(f"❌ API Error: {response.status_code}")
                print(f"   Response: {response.text}")
                return "error"
                
        except Exception as e:
            print(f"❌ Exception during API call: {e}")
            return "error"

def main():
    """Main test function"""
    print("🔍 SecureVoter Real-time Multi-Face Detection Test")
    print("=" * 60)
    print(f"Testing against: {BIOMETRIC_SERVICE_URL}")
    print(f"Test time: {datetime.now()}")
    
    tester = FaceDetectionTester()
    
    # Test 1: Synthetic multi-face image
    print(f"\n" + "="*60)
    print("TEST 1: SYNTHETIC MULTI-FACE IMAGE")
    print("="*60)
    
    synthetic_img = tester.create_synthetic_multiface_scenario()
    synthetic_result = tester.test_biometric_service(synthetic_img, "Synthetic Multi-Face")
    
    # Save synthetic image for debugging
    cv2.imwrite('/Users/vedanthgowda/SecureVoter copy/synthetic_multiface_test.jpg', synthetic_img)
    print("📁 Saved synthetic image to: synthetic_multiface_test.jpg")
    
    # Test 2: Real webcam test (optional)
    print(f"\n" + "="*60)
    print("TEST 2: WEBCAM TEST (Optional)")
    print("="*60)
    print("Would you like to test with webcam? (y/N): ", end="")
    
    # For automated testing, skip webcam
    webcam_response = "n"
    print(webcam_response)
    
    webcam_result = None
    if webcam_response.lower() == 'y':
        webcam_img = tester.test_with_webcam(10)
        if webcam_img is not None:
            webcam_result = tester.test_biometric_service(webcam_img, "Webcam Multi-Face")
        else:
            print("⚠️ No multi-face scenario captured from webcam")
            webcam_result = "no_multiface"
    else:
        print("⏭️ Skipping webcam test")
        webcam_result = "skipped"
    
    # Final Assessment
    print(f"\n" + "="*60)
    print("FINAL ASSESSMENT")
    print("="*60)
    
    print(f"\nTest Results:")
    print(f"1. Synthetic multi-face test: {synthetic_result}")
    print(f"2. Webcam test: {webcam_result}")
    
    # Analyze results
    if synthetic_result == "terminate":
        print(f"\n✅ MULTI-FACE DETECTION WORKING:")
        print(f"   - Synthetic multi-face image correctly triggers termination")
        print(f"   - System will terminate voting sessions when multiple faces detected")
    elif synthetic_result == "warning":
        print(f"\n⚠️ FACE DETECTION ISSUE:")
        print(f"   - Service cannot detect faces in synthetic images")
        print(f"   - May need real photos or better face detection")
    else:
        print(f"\n❌ MULTI-FACE DETECTION NOT WORKING:")
        print(f"   - Service did not detect multiple faces when expected")
        print(f"   - Voting sessions may not be properly secured")
    
    print(f"\n📋 System Behavior Verification:")
    print(f"   Expected: Multi-face detection → Immediate session termination")
    print(f"   Current: {'✅ Working' if synthetic_result == 'terminate' else '❌ Needs attention'}")
    
    print(f"\n🔧 Recommendations:")
    if synthetic_result != "terminate":
        print(f"   1. Test with real photographs containing multiple people")
        print(f"   2. Verify MediaPipe face detection is working correctly") 
        print(f"   3. Check face detection confidence thresholds")
        print(f"   4. Review biometric service logs for detection details")
    else:
        print(f"   1. System appears to be working correctly for multi-face detection")
        print(f"   2. Test with real users during voting to ensure reliability")
        print(f"   3. Monitor violation logs during actual voting sessions")

if __name__ == "__main__":
    main()

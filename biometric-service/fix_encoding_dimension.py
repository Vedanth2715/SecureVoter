#!/usr/bin/env python3
import sys
import os
import numpy as np
from simple_face_recognizer import SimpleFaceRecognizer
import cv2
import base64

# Add the parent directory to path for imports
sys.path.append(os.path.dirname(os.path.dirname(__file__)))

def create_test_face_image():
    """Create a simple test face image"""
    # Create a 200x200 test image with a basic face-like pattern
    img = np.zeros((200, 200, 3), dtype=np.uint8)
    img.fill(128)  # Gray background
    
    # Draw a simple oval face
    cv2.ellipse(img, (100, 100), (60, 80), 0, 0, 360, (180, 180, 180), -1)
    
    # Draw eyes
    cv2.circle(img, (80, 85), 8, (50, 50, 50), -1)
    cv2.circle(img, (120, 85), 8, (50, 50, 50), -1)
    
    # Draw nose
    cv2.circle(img, (100, 105), 4, (100, 100, 100), -1)
    
    # Draw mouth
    cv2.ellipse(img, (100, 125), (15, 8), 0, 0, 180, (50, 50, 50), 2)
    
    return img

def regenerate_encoding(voter_id):
    """Regenerate face encoding using SimpleFaceRecognizer"""
    recognizer = SimpleFaceRecognizer()
    
    # Create a test face image
    test_image = create_test_face_image()
    
    print(f"Creating new face encoding for voter {voter_id}...")
    print(f"Test image shape: {test_image.shape}")
    
    # Extract face encoding
    encoding_result = recognizer.extract_face_encoding(test_image)
    
    if encoding_result is None:
        print("Failed to extract face encoding")
        return False
    
    print(f"New encoding dimensions: {encoding_result['embedding'].shape}")
    print(f"New encoding method: {encoding_result['method']}")
    
    # Save the new encoding
    success = recognizer.save_face_encoding(voter_id, encoding_result)
    
    if success:
        print(f"✅ Successfully regenerated face encoding for voter {voter_id}")
        return True
    else:
        print(f"❌ Failed to save face encoding for voter {voter_id}")
        return False

if __name__ == "__main__":
    voter_id = "68d508c7fab02430df5d6de8"
    regenerate_encoding(voter_id)

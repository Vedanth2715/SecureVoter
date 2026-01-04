#!/usr/bin/env python3
import cv2
import numpy as np
import base64

def create_test_face_image():
    """Create a simple test face image with better quality"""
    # Create a 400x400 test image with a more detailed face-like pattern
    img = np.zeros((400, 400, 3), dtype=np.uint8)
    img.fill(200)  # Light gray background
    
    # Draw a more realistic oval face
    cv2.ellipse(img, (200, 200), (120, 160), 0, 0, 360, (220, 180, 150), -1)
    
    # Add some shading to make it more realistic
    cv2.ellipse(img, (200, 180), (100, 140), 0, 0, 360, (200, 160, 130), -1)
    
    # Draw eyes
    cv2.ellipse(img, (160, 170), (20, 12), 0, 0, 360, (255, 255, 255), -1)  # Left eye white
    cv2.ellipse(img, (240, 170), (20, 12), 0, 0, 360, (255, 255, 255), -1)  # Right eye white
    cv2.circle(img, (160, 170), 8, (50, 50, 50), -1)  # Left pupil
    cv2.circle(img, (240, 170), 8, (50, 50, 50), -1)  # Right pupil
    
    # Draw nose
    cv2.ellipse(img, (200, 210), (8, 20), 0, 0, 360, (180, 140, 110), -1)
    
    # Draw mouth
    cv2.ellipse(img, (200, 250), (25, 12), 0, 0, 180, (150, 100, 80), 3)
    
    # Add some texture to make it more face-like
    for i in range(50):
        x = np.random.randint(120, 280)
        y = np.random.randint(120, 280)
        cv2.circle(img, (x, y), 1, (np.random.randint(180, 220), np.random.randint(140, 180), np.random.randint(110, 150)), -1)
    
    return img

def image_to_base64(image):
    """Convert image to base64 string"""
    # Encode image as JPEG
    ret, buffer = cv2.imencode('.jpg', image, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not ret:
        return None
    
    # Convert to base64
    jpg_as_text = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{jpg_as_text}"

if __name__ == "__main__":
    # Create test image
    test_image = create_test_face_image()
    
    # Save image for verification
    cv2.imwrite('/Users/vedanthgowda/SecureVoter copy/biometric-service/test_face.jpg', test_image)
    
    # Convert to base64
    base64_data = image_to_base64(test_image)
    
    if base64_data:
        # Save base64 to file for testing
        with open('/Users/vedanthgowda/SecureVoter copy/biometric-service/test_base64.txt', 'w') as f:
            f.write(base64_data)
        
        print("✅ Test image created successfully")
        print(f"📁 Image saved: test_face.jpg")
        print(f"📁 Base64 saved: test_base64.txt")
        print(f"🔢 Base64 length: {len(base64_data)}")
        print(f"🖼️ Image dimensions: {test_image.shape}")
        
        # Also print first 100 characters for verification
        print(f"🔍 Base64 preview: {base64_data[:100]}...")
    else:
        print("❌ Failed to create base64 data")

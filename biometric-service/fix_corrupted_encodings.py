#!/usr/bin/env python3
"""
Fix corrupted face encodings that contain raw image data instead of proper features
"""

import os
import pickle
import numpy as np
import cv2
import shutil
import logging
from datetime import datetime

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

FACE_ENCODINGS_DIR = '../face_encodings'
BACKUP_DIR = '../face_encodings_backup'
EXPECTED_DIMENSIONS = [288, 512, 128]  # Common face encoding dimensions

def backup_encodings():
    """Create backup of all face encodings"""
    if not os.path.exists(BACKUP_DIR):
        os.makedirs(BACKUP_DIR)
    
    for filename in os.listdir(FACE_ENCODINGS_DIR):
        if filename.endswith('.pkl'):
            src = os.path.join(FACE_ENCODINGS_DIR, filename)
            dst = os.path.join(BACKUP_DIR, f"{filename}.backup.{datetime.now().strftime('%Y%m%d_%H%M%S')}")
            shutil.copy2(src, dst)
            logger.info(f"Backed up {filename}")

def extract_proper_face_encoding(image_data):
    """Extract proper face encoding from raw image data"""
    try:
        # If we have raw image data, reshape it to image format
        if len(image_data.shape) == 1:
            # Try different common image sizes
            possible_shapes = [
                (128, 128, 3),  # RGB
                (128, 128),     # Grayscale
                (256, 256, 3),
                (256, 256),
                (224, 224, 3),  # Common CNN input size
                (224, 224)
            ]
            
            for shape in possible_shapes:
                if np.prod(shape) == len(image_data):
                    img = image_data.reshape(shape)
                    if len(shape) == 3:
                        # Convert to BGR for OpenCV
                        img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
                    break
            else:
                # If no standard shape fits, try to extract a square
                size = int(np.sqrt(len(image_data) // 3))
                if size * size * 3 == len(image_data):
                    img = image_data[:size * size * 3].reshape(size, size, 3)
                    img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
                else:
                    logger.error("Cannot determine image shape from data")
                    return None
        else:
            img = image_data
        
        # Ensure image is in correct format
        if img.dtype != np.uint8:
            img = (img * 255).astype(np.uint8) if img.max() <= 1.0 else img.astype(np.uint8)
        
        # Resize to standard size if needed
        if img.shape[:2] != (128, 128):
            img = cv2.resize(img, (128, 128))
        
        # Convert to grayscale if needed
        if len(img.shape) == 3:
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        else:
            gray = img
        
        # Apply histogram equalization
        gray = cv2.equalizeHist(gray)
        
        # Create simple feature encoding (using HOG-like features)
        # Divide image into blocks and compute gradients
        block_size = 8
        encoding_parts = []
        
        for y in range(0, gray.shape[0], block_size):
            for x in range(0, gray.shape[1], block_size):
                block = gray[y:y+block_size, x:x+block_size]
                if block.shape == (block_size, block_size):
                    # Compute gradient magnitude and direction
                    gx = cv2.Sobel(block, cv2.CV_32F, 1, 0, ksize=3)
                    gy = cv2.Sobel(block, cv2.CV_32F, 0, 1, ksize=3)
                    mag = np.sqrt(gx**2 + gy**2)
                    
                    # Add statistical features
                    features = [
                        np.mean(mag),
                        np.std(mag),
                        np.mean(block),
                        np.std(block)
                    ]
                    encoding_parts.extend(features)
        
        # Pad or truncate to exactly 288 dimensions
        encoding = np.array(encoding_parts)
        if len(encoding) > 288:
            encoding = encoding[:288]
        elif len(encoding) < 288:
            # Pad with statistical features of the whole image
            padding_features = [
                np.mean(gray), np.std(gray), np.min(gray), np.max(gray)
            ] * ((288 - len(encoding)) // 4 + 1)
            encoding = np.concatenate([encoding, padding_features[:288-len(encoding)]])
        
        # Normalize
        norm = np.linalg.norm(encoding)
        if norm > 0:
            encoding = encoding / norm
        
        return encoding.astype(np.float32)
    
    except Exception as e:
        logger.error(f"Error extracting face encoding: {e}")
        return None

def analyze_and_fix_encoding(filepath):
    """Analyze and fix a single encoding file"""
    try:
        with open(filepath, 'rb') as f:
            data = pickle.load(f)
        
        if 'embedding' not in data:
            logger.warning(f"No embedding found in {filepath}")
            return False
        
        embedding = data['embedding']
        embedding_dims = len(embedding.flatten()) if hasattr(embedding, 'flatten') else len(embedding)
        
        logger.info(f"File: {os.path.basename(filepath)}")
        logger.info(f"  Dimensions: {embedding_dims}")
        logger.info(f"  Shape: {embedding.shape if hasattr(embedding, 'shape') else 'N/A'}")
        logger.info(f"  Type: {type(embedding)}")
        
        # Check if encoding is corrupted (too many dimensions)
        if embedding_dims > 1000:  # Definitely corrupted
            logger.warning(f"  CORRUPTED: Too many dimensions ({embedding_dims})")
            
            # Try to fix by extracting proper encoding
            fixed_encoding = extract_proper_face_encoding(embedding)
            
            if fixed_encoding is not None:
                # Update the data structure
                data['embedding'] = fixed_encoding
                data['method'] = 'opencv_fixed_v3'
                data['version'] = '3.0_fixed'
                data['timestamp'] = datetime.now().timestamp()
                data['fix_applied'] = True
                data['original_dimensions'] = embedding_dims
                
                # Save the fixed encoding
                with open(filepath, 'wb') as f:
                    pickle.dump(data, f)
                
                logger.info(f"  FIXED: Reduced to {len(fixed_encoding)} dimensions")
                return True
            else:
                logger.error(f"  FAILED TO FIX: Could not extract proper encoding")
                return False
        
        elif embedding_dims in EXPECTED_DIMENSIONS:
            logger.info(f"  OK: Good encoding with {embedding_dims} dimensions")
            return True
        
        else:
            logger.warning(f"  UNKNOWN: Unexpected dimensions ({embedding_dims})")
            return False
    
    except Exception as e:
        logger.error(f"Error processing {filepath}: {e}")
        return False

def main():
    """Main function to fix corrupted encodings"""
    logger.info("Starting face encoding corruption fix...")
    
    if not os.path.exists(FACE_ENCODINGS_DIR):
        logger.error(f"Face encodings directory not found: {FACE_ENCODINGS_DIR}")
        return
    
    # Create backup
    logger.info("Creating backup of all encodings...")
    backup_encodings()
    
    # Process all encoding files
    encoding_files = [f for f in os.listdir(FACE_ENCODINGS_DIR) if f.endswith('.pkl')]
    
    if not encoding_files:
        logger.warning("No .pkl files found in the encodings directory")
        return
    
    logger.info(f"Found {len(encoding_files)} encoding files to check")
    
    fixed_count = 0
    ok_count = 0
    failed_count = 0
    
    for filename in encoding_files:
        filepath = os.path.join(FACE_ENCODINGS_DIR, filename)
        result = analyze_and_fix_encoding(filepath)
        
        if result is True:
            fixed_count += 1
        elif result is False:
            failed_count += 1
        else:
            ok_count += 1
    
    logger.info(f"\nFix completed!")
    logger.info(f"  Fixed: {fixed_count}")
    logger.info(f"  Already OK: {ok_count}")
    logger.info(f"  Failed: {failed_count}")
    logger.info(f"  Backups stored in: {BACKUP_DIR}")

if __name__ == '__main__':
    main()

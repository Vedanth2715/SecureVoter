import cv2
import numpy as np
import logging

logger = logging.getLogger(__name__)

class SimpleFaceRecognizer:
    """Simple fast face recognizer using only OpenCV"""
    
    def __init__(self):
        self.face_cascade = None
        self._init_opencv()
        
    def _init_opencv(self):
        try:
            cascade_path = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
            self.face_cascade = cv2.CascadeClassifier(cascade_path)
            if self.face_cascade.empty():
                logger.error("Failed to load OpenCV face cascade")
                self.face_cascade = None
            else:
                logger.info("✅ Simple OpenCV face recognizer initialized")
        except Exception as e:
            logger.error(f"OpenCV initialization failed: {str(e)}")
            self.face_cascade = None
    
    def count_faces(self, image):
        """Fast face counting"""
        try:
            if image is None or image.size == 0:
                return 0
            
            if self.face_cascade is None:
                return 0
                
            # Convert to grayscale
            if len(image.shape) == 3:
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray = image
            
            # Detect faces
            faces = self.face_cascade.detectMultiScale(
                gray,
                scaleFactor=1.1,
                minNeighbors=5,
                minSize=(30, 30)
            )
            
            return len(faces)
            
        except Exception as e:
            logger.error(f"Face counting error: {str(e)}")
            return 0
    
    def analyze_face_quality(self, image):
        """Simple face quality analysis"""
        try:
            if image is None or image.size == 0:
                return {
                    'quality': 'No image',
                    'message': 'No image provided',
                    'score': 0.0,
                    'auto_capture_ready': False,
                    'face_detected': False,
                    'recommendations': ['Please provide a valid image']
                }
            
            face_count = self.count_faces(image)
            
            if face_count == 0:
                return {
                    'quality': 'No face',
                    'message': 'No face detected in the image',
                    'score': 0.0,
                    'auto_capture_ready': False,
                    'face_detected': False,
                    'recommendations': ['Position your face in the camera view', 'Ensure good lighting']
                }
            elif face_count > 1:
                return {
                    'quality': 'Multiple faces',
                    'message': f'{face_count} faces detected. Only one person allowed.',
                    'score': 0.0,
                    'auto_capture_ready': False,
                    'face_detected': True,
                    'recommendations': ['Ensure only one person is in the frame']
                }
            else:
                # Single face detected - basic quality check
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
                
                # Check basic image quality
                mean_brightness = np.mean(gray)
                quality_score = 0.7  # Base score for single face
                
                if mean_brightness < 50:
                    quality_score -= 0.3
                    recommendations = ['Improve lighting - image is too dark']
                elif mean_brightness > 200:
                    quality_score -= 0.2
                    recommendations = ['Reduce lighting - image is too bright']
                else:
                    recommendations = ['Good quality - ready to capture']
                
                # Get face bounds
                faces = self.face_cascade.detectMultiScale(gray, 1.1, 5)
                face_bounds = None
                if len(faces) > 0:
                    x, y, w, h = faces[0]
                    face_bounds = {'x': int(x), 'y': int(y), 'width': int(w), 'height': int(h)}
                
                quality_score = max(0.0, min(1.0, quality_score))
                
                return {
                    'quality': 'Good' if quality_score >= 0.6 else 'Fair',
                    'message': 'Face detected successfully',
                    'score': quality_score,
                    'auto_capture_ready': quality_score >= 0.5,
                    'face_detected': True,
                    'recommendations': recommendations,
                    'face_bounds': face_bounds,
                    'capture_confidence': quality_score * 100,
                    'positioning': {
                        'is_centered': face_bounds is not None,
                        'is_optimal_distance': True
                    }
                }
                
        except Exception as e:
            logger.error(f"Face quality analysis error: {str(e)}")
            return {
                'quality': 'Error',
                'message': 'Error analyzing image',
                'score': 0.0,
                'auto_capture_ready': False,
                'face_detected': False,
                'recommendations': ['Please try again']
            }
    
    def extract_face_encoding(self, image, preferred_method=None):
        """Simple face encoding extraction"""
        try:
            face_count = self.count_faces(image)
            if face_count != 1:
                logger.warning(f"Expected 1 face, got {face_count}")
                return None
            
            # Convert to grayscale
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
            
            # Detect face
            faces = self.face_cascade.detectMultiScale(gray, 1.1, 5)
            if len(faces) != 1:
                return None
            
            x, y, w, h = faces[0]
            face_roi = gray[y:y+h, x:x+w]
            
            # Resize to standard size
            face_roi = cv2.resize(face_roi, (128, 128))
            
            # Simple feature extraction - use histogram
            hist = cv2.calcHist([face_roi], [0], None, [32], [0, 256])
            features = hist.flatten() / np.sum(hist)  # Normalize
            
            logger.info("Face encoding extracted using simple OpenCV method")
            return {
                'embedding': features,
                'bbox': [x, y, x+w, y+h],
                'kps': None,
                'method': 'opencv_simple'
            }
            
        except Exception as e:
            logger.error(f"Face encoding extraction error: {str(e)}")
            return None
    
    def save_face_encoding(self, voter_id, encoding_result):
        """Save face encoding to file"""
        try:
            import pickle
            import os
            import time
            
            if encoding_result is None:
                logger.error(f"Cannot save face encoding for voter {voter_id}: encoding_result is None")
                return False
            
            # Ensure the face_encodings directory exists
            encodings_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "face_encodings")
            os.makedirs(encodings_dir, exist_ok=True)
            
            encoding_data = {
                'voter_id': voter_id,
                'embedding': encoding_result['embedding'],
                'bbox': encoding_result.get('bbox'),
                'kps': encoding_result.get('kps'),
                'method': encoding_result.get('method', 'opencv_simple'),
                'timestamp': time.time(),
                'version': '1.0_simple'
            }
            
            file_path = os.path.join(encodings_dir, f"{voter_id}.pkl")
            temp_path = f"{file_path}.tmp"
            
            with open(temp_path, 'wb') as f:
                pickle.dump(encoding_data, f)
            
            os.rename(temp_path, file_path)
            logger.info(f"Face encoding saved for voter {voter_id}")
            return True
            
        except Exception as e:
            logger.error(f"Error saving face encoding for voter {voter_id}: {str(e)}")
            return False
    
    def extract_face_encoding_optimized(self, image, preferred_method=None, quality_check=True):
        """Optimized face encoding extraction - same as extract_face_encoding"""
        return self.extract_face_encoding(image, preferred_method)
    
    def check_auto_capture_ready(self, image):
        """Check if auto capture is ready"""
        try:
            quality_result = self.analyze_face_quality(image)
            return {
                'ready': quality_result.get('auto_capture_ready', False),
                'auto_capture_now': quality_result.get('auto_capture_ready', False),
                'stable_frames': 1,
                'message': quality_result.get('message', 'Face analysis completed')
            }
        except Exception as e:
            logger.error(f"Auto capture check error: {str(e)}")
            return {
                'ready': False,
                'auto_capture_now': False,
                'stable_frames': 0,
                'message': 'Auto capture check failed'
            }
    
    def verify_face(self, voter_id, image, threshold=0.7):
        """Verify face against stored encoding"""
        try:
            import pickle
            import os
            from sklearn.metrics.pairwise import cosine_similarity
            
            # Check if we have exactly one face
            face_count = self.count_faces(image)
            if face_count != 1:
                return False, 0.0, {
                    'error': f'Expected 1 face, found {face_count}',
                    'face_count': face_count
                }
            
            # Load stored encoding
            encodings_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "face_encodings")
            file_path = os.path.join(encodings_dir, f"{voter_id}.pkl")
            
            if not os.path.exists(file_path):
                return False, 0.0, {
                    'error': f'No face encoding found for voter {voter_id}',
                    'face_count': face_count
                }
            
            # Load stored encoding
            with open(file_path, 'rb') as f:
                stored_data = pickle.load(f)
            
            stored_embedding = stored_data['embedding']
            
            # Extract current face encoding
            current_encoding = self.extract_face_encoding(image)
            if current_encoding is None:
                return False, 0.0, {
                    'error': 'Failed to extract face encoding from current image',
                    'face_count': face_count
                }
            
            current_embedding = current_encoding['embedding']
            
            # Calculate similarity
            similarity = cosine_similarity(
                stored_embedding.reshape(1, -1),
                current_embedding.reshape(1, -1)
            )[0][0]
            
            # Convert similarity to confidence (0-1 range)
            confidence = max(0.0, min(1.0, similarity))
            is_match = confidence >= threshold
            
            logger.info(f"Face verification for voter {voter_id}: confidence={confidence:.3f}, threshold={threshold}, match={is_match}")
            
            return is_match, confidence, {
                'face_count': face_count,
                'similarity': similarity,
                'method': 'opencv_simple',
                'stored_method': stored_data.get('method', 'unknown')
            }
            
        except Exception as e:
            logger.error(f"Face verification error for voter {voter_id}: {str(e)}")
            return False, 0.0, {
                'error': f'Verification failed: {str(e)}',
                'face_count': face_count if 'face_count' in locals() else 0
            }

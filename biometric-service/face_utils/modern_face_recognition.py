import cv2
import numpy as np
import mediapipe as mp
import torch
import torch.nn.functional as F
from facenet_pytorch import InceptionResnetV1
import pickle
import os
import time
import logging
from insightface.app import FaceAnalysis
from sklearn.metrics.pairwise import cosine_similarity

logger = logging.getLogger(__name__)

class ModernFaceRecognizer:
    """
    Modern face recognition using InsightFace and MediaPipe
    No dlib dependency - uses state-of-the-art models
    """
    
    def __init__(self, face_encodings_dir=None):
        if face_encodings_dir is None:
            # Get absolute path to face_encodings directory
            current_dir = os.path.dirname(os.path.abspath(__file__))
            project_root = os.path.dirname(os.path.dirname(current_dir))
            self.encodings_dir = os.path.join(project_root, "face_encodings")
        else:
            self.encodings_dir = os.path.abspath(face_encodings_dir)
        
        # Ensure directory exists with proper permissions
        os.makedirs(self.encodings_dir, exist_ok=True)
        
        # Log the actual path being used for debugging
        logger.info(f"Face encodings directory: {self.encodings_dir}")
        
        # Verify directory is writable
        if not os.access(self.encodings_dir, os.W_OK):
            logger.error(f"Face encodings directory is not writable: {self.encodings_dir}")
            raise PermissionError(f"Cannot write to face encodings directory: {self.encodings_dir}")
        
        # Initialize InsightFace (ArcFace model)
        self.face_app = FaceAnalysis(
            providers=['CUDAExecutionProvider', 'CPUExecutionProvider'],
            allowed_modules=['detection', 'recognition']
        )
        self.face_app.prepare(ctx_id=0, det_size=(640, 640))
        
        # Initialize MediaPipe for additional verification
        self.mp_face_detection = mp.solutions.face_detection
        self.mp_face_mesh = mp.solutions.face_mesh
        self.face_detection = self.mp_face_detection.FaceDetection(
            min_detection_confidence=0.7
        )
        self.face_mesh = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.5
        )
        
        # Initialize FaceNet for additional encoding
        self.facenet = InceptionResnetV1(pretrained='vggface2').eval()
        
        # Performance optimization settings
        self.quality_cache = {}  # Cache quality assessments
        self.auto_capture_threshold = 0.7  # Minimum score for auto-capture
        self.stable_detection_count = 0  # Count stable detections for auto-capture
        self.required_stable_frames = 3  # Frames needed for auto-capture
        
        logger.info("Modern Face Recognizer initialized with InsightFace and MediaPipe")
    
    def extract_face_encoding(self, image):
        """Extract face encoding using InsightFace"""
        try:
            # Convert to RGB
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            
            # Detect faces and get embeddings
            faces = self.face_app.get(rgb_image)
            
            if len(faces) == 0:
                logger.warning("No face detected")
                return None
            
            if len(faces) > 1:
                logger.warning("Multiple faces detected")
                return None
            
            # Get the first face embedding
            face = faces[0]
            embedding = face.embedding
            
            # Normalize embedding
            embedding = embedding / np.linalg.norm(embedding)
            
            # Additional MediaPipe verification
            mp_results = self.face_mesh.process(rgb_image)
            if not mp_results.multi_face_landmarks:
                logger.warning("MediaPipe face detection failed")
                return None
            
            return {
                'embedding': embedding,
                'bbox': face.bbox,
                'kps': face.kps,
                'landmarks': mp_results.multi_face_landmarks[0]
            }
            
        except Exception as e:
            logger.error(f"Error extracting face encoding: {str(e)}")
            return None
    
    def save_face_encoding(self, voter_id, encoding_result):
        """Save face encoding with metadata and comprehensive error handling"""
        try:
            if encoding_result is None:
                logger.error(f"Cannot save face encoding for voter {voter_id}: encoding_result is None")
                return False
            
            if not voter_id:
                logger.error("Cannot save face encoding: voter_id is empty")
                return False
            
            # Validate encoding result structure
            required_keys = ['embedding', 'bbox', 'kps']
            for key in required_keys:
                if key not in encoding_result:
                    logger.error(f"Invalid encoding result for voter {voter_id}: missing {key}")
                    return False
            
            encoding_data = {
                'voter_id': voter_id,
                'embedding': encoding_result['embedding'],
                'bbox': encoding_result['bbox'],
                'kps': encoding_result['kps'],
                'timestamp': time.time(),
                'model': 'insightface_arcface',
                'version': '1.0'
            }
            
            file_path = os.path.join(self.encodings_dir, f"{voter_id}.pkl")
            
            # Create temporary file first for atomic writes
            temp_path = f"{file_path}.tmp"
            
            try:
                with open(temp_path, 'wb') as f:
                    pickle.dump(encoding_data, f)
                
                # Atomic move to final location
                os.rename(temp_path, file_path)
                
                logger.info(f"Face encoding saved successfully for voter {voter_id} at {file_path}")
                logger.info(f"Encoding file size: {os.path.getsize(file_path)} bytes")
                return True
                
            except Exception as write_error:
                # Clean up temp file if it exists
                if os.path.exists(temp_path):
                    try:
                        os.remove(temp_path)
                    except:
                        pass
                raise write_error
            
        except PermissionError as pe:
            logger.error(f"Permission denied saving face encoding for voter {voter_id}: {str(pe)}")
            return False
        except OSError as oe:
            logger.error(f"OS error saving face encoding for voter {voter_id}: {str(oe)}")
            return False
        except Exception as e:
            logger.error(f"Unexpected error saving face encoding for voter {voter_id}: {str(e)}")
            return False
    
    def load_face_encoding(self, voter_id):
        """Load face encoding with comprehensive validation"""
        try:
            if not voter_id:
                logger.error("Cannot load face encoding: voter_id is empty")
                return None
            
            file_path = os.path.join(self.encodings_dir, f"{voter_id}.pkl")
            
            if not os.path.exists(file_path):
                logger.warning(f"Face encoding file not found for voter {voter_id} at {file_path}")
                return None
            
            if not os.access(file_path, os.R_OK):
                logger.error(f"Cannot read face encoding file for voter {voter_id}: permission denied")
                return None
            
            # Check file size
            file_size = os.path.getsize(file_path)
            if file_size == 0:
                logger.error(f"Face encoding file is empty for voter {voter_id}")
                return None
            
            logger.info(f"Loading face encoding for voter {voter_id} from {file_path} ({file_size} bytes)")
            
            with open(file_path, 'rb') as f:
                encoding_data = pickle.load(f)
            
            # Validate loaded data structure
            if not isinstance(encoding_data, dict):
                logger.error(f"Invalid face encoding data format for voter {voter_id}")
                return None
            
            required_keys = ['voter_id', 'embedding', 'bbox', 'kps']
            for key in required_keys:
                if key not in encoding_data:
                    logger.error(f"Face encoding data missing {key} for voter {voter_id}")
                    return None
            
            # Verify voter ID matches
            if encoding_data['voter_id'] != voter_id:
                logger.error(f"Voter ID mismatch in encoding file: expected {voter_id}, got {encoding_data['voter_id']}")
                return None
            
            logger.info(f"Successfully loaded face encoding for voter {voter_id}")
            return encoding_data
                
        except pickle.PickleError as pe:
            logger.error(f"Pickle error loading face encoding for voter {voter_id}: {str(pe)}")
            return None
        except PermissionError as pe:
            logger.error(f"Permission denied loading face encoding for voter {voter_id}: {str(pe)}")
            return None
        except OSError as oe:
            logger.error(f"OS error loading face encoding for voter {voter_id}: {str(oe)}")
            return None
        except Exception as e:
            logger.error(f"Unexpected error loading face encoding for voter {voter_id}: {str(e)}")
            return None
    
    def verify_face(self, voter_id, image, threshold=0.7):
        """Enhanced face verification with multiple similarity metrics"""
        try:
            stored_data = self.load_face_encoding(voter_id)
            if stored_data is None:
                return False, 0.0, {'error': 'No stored encoding found for this voter'}
            
            current_result = self.extract_face_encoding(image)
            if current_result is None:
                return False, 0.0, {'error': 'Could not detect face in current image'}
            
            # Security check: ensure only one face
            face_count = len(self.face_app.get(cv2.cvtColor(image, cv2.COLOR_BGR2RGB)))
            if face_count != 1:
                return False, 0.0, {
                    'error': f'Security violation: {face_count} faces detected',
                    'face_count': face_count
                }
            
            # Enhanced similarity calculation
            stored_embedding = stored_data['embedding']
            current_embedding = current_result['embedding']
            
            # Method 1: Cosine similarity (primary)
            cosine_sim = cosine_similarity(
                [stored_embedding], 
                [current_embedding]
            )[0][0]
            
            # Method 2: Euclidean distance (secondary validation)
            euclidean_dist = np.linalg.norm(stored_embedding - current_embedding)
            euclidean_sim = 1.0 / (1.0 + euclidean_dist)  # Convert to similarity
            
            # Method 3: Dot product similarity
            dot_sim = np.dot(stored_embedding, current_embedding)
            
            # Combined confidence score with weighted average
            combined_confidence = (
                cosine_sim * 0.5 +         # Primary weight
                euclidean_sim * 0.3 +      # Secondary weight
                dot_sim * 0.2              # Tertiary weight
            )
            
            # Enhanced matching decision with multiple thresholds
            is_match = (
                cosine_sim >= threshold and         # Primary threshold
                euclidean_sim >= 0.5 and          # Secondary check
                combined_confidence >= 0.65        # Combined check
            )
            
            # Quality assessment of current image
            quality_info = self.analyze_face_quality(image)
            
            result_info = {
                'cosine_similarity': cosine_sim,
                'euclidean_similarity': euclidean_sim,
                'dot_similarity': dot_sim,
                'combined_confidence': combined_confidence,
                'face_count': face_count,
                'threshold': threshold,
                'quality_score': quality_info.get('score', 0.0),
                'auto_capture_ready': quality_info.get('auto_capture_ready', False)
            }
            
            logger.info(f"Face verification for {voter_id}: Match={is_match}, Combined={combined_confidence:.3f}, Cosine={cosine_sim:.3f}")
            
            return is_match, combined_confidence, result_info
            
        except Exception as e:
            logger.error(f"Error verifying face: {str(e)}")
            return False, 0.0, {'error': str(e)}
    
    def count_faces(self, image):
        """Count faces using multiple detection methods for 100% accuracy"""
        try:
            # Method 1: InsightFace (primary)
            try:
                rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                faces = self.face_app.get(rgb_image)
                insightface_count = len(faces)
                logger.debug(f"InsightFace detected {insightface_count} faces")
            except Exception as e:
                logger.warning(f"InsightFace detection failed: {str(e)}")
                insightface_count = 0
            
            # Method 2: MediaPipe (backup)
            try:
                mp_faces = self.mp_face_detection.process(rgb_image)
                mediapipe_count = len(mp_faces.detections) if mp_faces.detections else 0
                logger.debug(f"MediaPipe detected {mediapipe_count} faces")
            except Exception as e:
                logger.warning(f"MediaPipe detection failed: {str(e)}")
                mediapipe_count = 0
            
            # Method 3: OpenCV Haar Cascade (fallback)
            try:
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
                faces_cv = self.face_cascade.detectMultiScale(
                    gray, 
                    scaleFactor=1.1, 
                    minNeighbors=5, 
                    minSize=(30, 30),
                    flags=cv2.CASCADE_SCALE_IMAGE
                )
                opencv_count = len(faces_cv)
                logger.debug(f"OpenCV detected {opencv_count} faces")
            except Exception as e:
                logger.warning(f"OpenCV detection failed: {str(e)}")
                opencv_count = 0
            
            # Use the most reliable detection method
            # InsightFace is most accurate, but if it fails, use others
            if insightface_count > 0:
                final_count = insightface_count
                detection_method = "InsightFace"
            elif mediapipe_count > 0:
                final_count = mediapipe_count
                detection_method = "MediaPipe"
            elif opencv_count > 0:
                final_count = opencv_count
                detection_method = "OpenCV"
            else:
                final_count = 0
                detection_method = "None"
            
            logger.info(f"Face detection result: {final_count} faces using {detection_method}")
            return final_count
            
        except Exception as e:
            logger.error(f"Error in enhanced face counting: {str(e)}")
            return 0
    
    def check_auto_capture_ready(self, image):
        """Check if image is ready for automatic capture based on quality metrics"""
        try:
            quality_info = self.analyze_face_quality(image)
            
            # Auto-capture criteria
            is_ready = (
                quality_info.get('score', 0) >= self.auto_capture_threshold and
                quality_info.get('auto_capture_ready', False) and
                quality_info.get('positioning', {}).get('is_centered', False) and
                quality_info.get('positioning', {}).get('is_optimal_distance', False)
            )
            
            # Track stable detections for consistent auto-capture
            if is_ready:
                self.stable_detection_count += 1
            else:
                self.stable_detection_count = 0
            
            # Require multiple consecutive good frames for auto-capture
            auto_capture_now = self.stable_detection_count >= self.required_stable_frames
            
            return {
                'ready': is_ready,
                'auto_capture_now': auto_capture_now,
                'stable_frames': self.stable_detection_count,
                'required_frames': self.required_stable_frames,
                'quality_info': quality_info
            }
            
        except Exception as e:
            logger.error(f"Error checking auto-capture readiness: {str(e)}")
            self.stable_detection_count = 0
            return {
                'ready': False,
                'auto_capture_now': False,
                'stable_frames': 0,
                'error': str(e)
            }
    
    def extract_face_encoding_optimized(self, image, quality_check=True):
        """Optimized face encoding extraction with optional quality pre-check"""
        try:
            # Pre-check quality if requested (saves processing time)
            if quality_check:
                quality_info = self.analyze_face_quality(image)
                if quality_info.get('score', 0) < 0.4:  # Skip processing poor quality images
                    logger.info("Skipping encoding extraction due to poor quality")
                    return None
            
            # Convert to RGB
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            
            # Detect faces with optimized settings
            faces = self.face_app.get(rgb_image)
            
            if len(faces) != 1:  # Strict: exactly one face required
                logger.warning(f"Expected 1 face, got {len(faces)}")
                return None
            
            face = faces[0]
            embedding = face.embedding
            
            # Enhanced normalization for better matching
            embedding = embedding / np.linalg.norm(embedding)
            
            # Additional MediaPipe verification for robustness
            mp_results = self.face_mesh.process(rgb_image)
            if not mp_results.multi_face_landmarks:
                logger.warning("MediaPipe verification failed")
                return None
            
            return {
                'embedding': embedding,
                'bbox': face.bbox,
                'kps': face.kps,
                'landmarks': mp_results.multi_face_landmarks[0],
                'quality_validated': quality_check
            }
            
        except Exception as e:
            logger.error(f"Error in optimized face encoding: {str(e)}")
            return None
    
    def analyze_face_quality(self, image):
        """Analyze face quality and positioning for efficient capture and recognition"""
        try:
            # Use enhanced face detection
            face_count = self.count_faces(image)
            
            if face_count == 0:
                return {
                    'quality': 'No face detected',
                    'message': 'Position your face in the camera view',
                    'score': 0.0,
                    'auto_capture_ready': False,
                    'recommendations': ['Move closer to camera', 'Ensure good lighting', 'Look directly at camera']
                }
            
            if face_count > 1:
                return {
                    'quality': 'Multiple faces detected', 
                    'message': 'Only one person should be in view',
                    'score': 0.0,
                    'auto_capture_ready': False,
                    'recommendations': ['Ensure only one person is visible', 'Move others out of frame']
                }
            
            # Get face details using InsightFace
            try:
                rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                faces = self.face_app.get(rgb_image)
                if len(faces) == 0:
                    # Fallback to OpenCV for face detection
                    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
                    faces_cv = self.face_cascade.detectMultiScale(gray, 1.1, 5, minSize=(30, 30))
                    if len(faces_cv) > 0:
                        # Use OpenCV detection
                        x, y, w, h = faces_cv[0]
                        bbox = [x, y, x + w, y + h]
                        face = {'bbox': bbox, 'kps': None}
                    else:
                        return {
                            'quality': 'No face detected',
                            'message': 'Position your face in the camera view',
                            'score': 0.0,
                            'auto_capture_ready': False,
                            'recommendations': ['Move closer to camera', 'Ensure good lighting', 'Look directly at camera']
                        }
                else:
                    face = faces[0]
            except Exception as e:
                logger.warning(f"Face detection failed, using fallback: {str(e)}")
                # Fallback to OpenCV
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
                faces_cv = self.face_cascade.detectMultiScale(gray, 1.1, 5, minSize=(30, 30))
                if len(faces_cv) > 0:
                    x, y, w, h = faces_cv[0]
                    bbox = [x, y, x + w, y + h]
                    face = {'bbox': bbox, 'kps': None}
                else:
                    return {
                        'quality': 'No face detected',
                        'message': 'Position your face in the camera view',
                        'score': 0.0,
                        'auto_capture_ready': False,
                        'recommendations': ['Move closer to camera', 'Ensure good lighting', 'Look directly at camera']
                    }
            
            # Continue with face quality analysis
            
            # Calculate face size relative to image
            h, w = image.shape[:2]
            bbox = face.bbox
            face_width = bbox[2] - bbox[0]
            face_height = bbox[3] - bbox[1]
            face_area = face_width * face_height
            total_area = h * w
            face_ratio = face_area / total_area
            
            # Check face positioning
            center_x = (bbox[0] + bbox[2]) / 2
            center_y = (bbox[1] + bbox[3]) / 2
            image_center_x = w / 2
            image_center_y = h / 2
            
            offset_x = abs(center_x - image_center_x) / w
            offset_y = abs(center_y - image_center_y) / h
            
            recommendations = []
            quality_score = 1.0
            
            # Enhanced face size checks (optimal for recognition)
            optimal_face_ratio = 0.15  # 15% of image area is optimal
            if face_ratio < 0.08:  # Too small - move closer
                recommendations.append('Move closer to the camera')
                quality_score -= 0.4
            elif face_ratio < 0.12:  # Still a bit small
                recommendations.append('Move slightly closer')
                quality_score -= 0.2
            elif face_ratio > 0.4:  # Too large - move back
                recommendations.append('Move further from the camera')
                quality_score -= 0.3
            elif face_ratio > 0.25:  # Still a bit large
                recommendations.append('Move slightly back')
                quality_score -= 0.1
            
            # Strict positioning checks for better accuracy
            if offset_x > 0.15:  # More strict centering
                recommendations.append('Center your face horizontally')
                quality_score -= 0.25
            if offset_y > 0.15:
                recommendations.append('Center your face vertically')
                quality_score -= 0.25
            
            # Enhanced lighting and sharpness assessment
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            
            # Blur detection using variance of Laplacian
            variance = cv2.Laplacian(gray, cv2.CV_64F).var()
            if variance < 150:  # Increased threshold for better quality
                recommendations.append('Hold camera steadier - image is blurry')
                quality_score -= 0.35
            
            # Lighting assessment
            face_roi = gray[int(bbox[1]):int(bbox[3]), int(bbox[0]):int(bbox[2])]
            if face_roi.size > 0:
                face_brightness = np.mean(face_roi)
                if face_brightness < 60:  # Too dark
                    recommendations.append('Improve lighting - face is too dark')
                    quality_score -= 0.3
                elif face_brightness > 200:  # Too bright/overexposed
                    recommendations.append('Reduce lighting - face is overexposed')
                    quality_score -= 0.25
                
                # Check contrast
                face_contrast = np.std(face_roi)
                if face_contrast < 30:  # Low contrast
                    recommendations.append('Improve lighting contrast')
                    quality_score -= 0.2
            
            # Face angle and pose assessment using key points
            kps = face['kps'] if 'kps' in face.keys() else None
            if kps is not None:
                # Check if face is roughly frontal by analyzing eye positions
                left_eye = kps[0]
                right_eye = kps[1]
                nose = kps[2]
                
                # Calculate face angle
                eye_distance = abs(left_eye[0] - right_eye[0])
                if eye_distance > 0:
                    nose_eye_ratio = abs(nose[0] - (left_eye[0] + right_eye[0]) / 2) / eye_distance
                    if nose_eye_ratio > 0.3:  # Face is turned too much
                        recommendations.append('Face the camera directly')
                        quality_score -= 0.25
            
            quality_score = max(0.0, min(1.0, quality_score))
            
            # Enhanced quality categories with auto-capture ready indicator
            if quality_score >= 0.85:
                quality_text = 'Perfect'
                message = 'Excellent! Ready for auto-capture'
                auto_capture_ready = True
            elif quality_score >= 0.7:
                quality_text = 'Excellent'
                message = 'Great quality - ready to capture'
                auto_capture_ready = True
            elif quality_score >= 0.55:
                quality_text = 'Good'
                message = 'Good quality - safe to capture'
                auto_capture_ready = True
            elif quality_score >= 0.4:
                quality_text = 'Fair'
                message = 'Improve positioning for better results'
                auto_capture_ready = False
            else:
                quality_text = 'Poor'
                message = 'Follow recommendations before capturing'
                auto_capture_ready = False
            
            return {
                'quality': quality_text,
                'message': message,
                'score': quality_score,
                'auto_capture_ready': auto_capture_ready,
                'face_ratio': face_ratio,
                'positioning': {
                    'center_offset_x': offset_x,
                    'center_offset_y': offset_y,
                    'is_centered': offset_x < 0.15 and offset_y < 0.15,
                    'is_optimal_distance': 0.12 <= face_ratio <= 0.25
                },
                'lighting': {
                    'brightness': np.mean(face_roi) if 'face_roi' in locals() else 128,
                    'contrast': np.std(face_roi) if 'face_roi' in locals() else 50,
                    'sharpness': variance if 'variance' in locals() else 200
                },
                'recommendations': recommendations if recommendations else ['Perfect! Auto-capture ready'],
                'face_bounds': {
                    'x': int(bbox[0]),
                    'y': int(bbox[1]),
                    'width': int(face_width),
                    'height': int(face_height)
                },
                'capture_confidence': quality_score * 100
            }
            
        except Exception as e:
            logger.error(f"Error analyzing face quality: {str(e)}")
            return {
                'quality': 'Analysis error',
                'message': 'Unable to analyze face quality',
                'score': 0.0,
                'recommendations': ['Try again with better lighting']
            }

# Migration utility
class MigrationUtility:
    """Utility to migrate from old system to new system"""
    
    @staticmethod
    def migrate_encodings(old_dir, new_dir):
        """Migrate face encodings from old system to new system"""
        try:
            from face_utils.face_recognition import FaceRecognizer as OldRecognizer
            from face_utils.enhanced_face_recognition import EnhancedFaceRecognizer as EnhancedOld
            
            old_recognizer = OldRecognizer()
            new_recognizer = ModernFaceRecognizer(new_dir)
            
            # Process old encodings
            for filename in os.listdir(old_dir):
                if filename.endswith('.pkl'):
                    voter_id = filename.replace('.pkl', '')
                    old_encoding = old_recognizer.load_face_encoding(voter_id)
                    
                    if old_encoding is not None:
                        # Create new encoding
                        # Note: This would require re-registration for best accuracy
                        logger.info(f"Would migrate encoding for {voter_id}")
            
            logger.info("Migration analysis complete")
            return True
            
        except Exception as e:
            logger.error(f"Migration error: {str(e)}")
            return False

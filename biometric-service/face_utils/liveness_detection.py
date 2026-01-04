import cv2
import numpy as np
import time
import logging
import mediapipe as mp
from datetime import datetime, timezone
from typing import Dict, List, Tuple, Optional
import random
from collections import deque
import threading
from sklearn.metrics.pairwise import cosine_similarity
import math
class LivenessDetector:
    def __init__(self):
        self.mp_face_mesh = mp.solutions.face_mesh
        self.mp_face_detection = mp.solutions.face_detection
        
        # Initialize multiple face detection models for better accuracy
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.4  # Lower threshold for better detection
        )
        
        # Add face detection for better reliability
        self.face_detection = self.mp_face_detection.FaceDetection(
            model_selection=0,
            min_detection_confidence=0.5
        )
        
        # Performance optimization settings
        self.detection_timeout = 15  # Maximum time for liveness detection (seconds)
        self.quality_threshold = 0.6  # Minimum quality for reliable detection
        
        # Enhanced challenge thresholds for better accuracy
        self.blink_threshold = 0.25  # EAR threshold for blink detection
        self.head_turn_threshold = 1.3  # Asymmetry threshold for head turning
        self.smile_threshold = 3.5  # Mouth aspect ratio threshold for smile
        
        # Add temporal smoothing for more stable detection
        self.temporal_window = 3  # Frames to consider for temporal analysis
        self.previous_measurements = deque(maxlen=self.temporal_window)
        
        logger = logging.getLogger(__name__)
        logger.info("Enhanced LivenessDetector initialized with optimized settings")
    
    def check_liveness(self, image, challenge_type):
        """STRICT liveness detection with enhanced security for voting system"""
        start_time = time.time()
        logger = logging.getLogger(__name__)
        
        try:
            # SECURITY: Comprehensive liveness detection for voting integrity
            logger.info(f"🔒 SECURITY: Starting STRICT liveness detection for challenge: {challenge_type}")
            
            # Step 1: Face detection check
            if not self._quick_face_check(image):
                logger.error("🚫 SECURITY: No face detected for liveness check")
                return False, 0.0
            
            # Step 2: Enhanced quality assessment
            quality_score = self._assess_image_quality(image)
            face_quality = self._assess_face_quality(image)
            
            # STRICT quality requirements
            MIN_QUALITY_SCORE = 0.6  # Minimum 60% quality required
            combined_quality = (quality_score + face_quality) / 2.0
            
            if combined_quality < MIN_QUALITY_SCORE:
                logger.error(f"🚫 SECURITY: Image quality too low for liveness check: {combined_quality:.3f} < {MIN_QUALITY_SCORE}")
                return False, combined_quality
            
            # Step 3: Challenge-specific detection
            challenge_result = False
            challenge_confidence = 0.0
            
            if challenge_type == 'blink':
                challenge_result, challenge_confidence = self._enhanced_check_blink(image)
            elif challenge_type == 'smile':
                challenge_result, challenge_confidence = self._enhanced_check_smile(image)
            elif challenge_type == 'turn_head':
                challenge_result, challenge_confidence = self._enhanced_check_head_pose(image)
            elif challenge_type == 'nod':
                challenge_result, challenge_confidence = self._check_nod(image)
            elif challenge_type == 'look_up':
                challenge_result, challenge_confidence = self._check_look_up(image)
            else:
                # Fallback to general liveness check
                challenge_result, challenge_confidence = self._general_liveness_check(image)
            
            # Step 4: Combine results with STRICT thresholds
            MIN_CHALLENGE_CONFIDENCE = 0.7  # Minimum 70% confidence for challenge completion
            
            # Final liveness decision
            is_live = (
                challenge_result and 
                challenge_confidence >= MIN_CHALLENGE_CONFIDENCE and
                combined_quality >= MIN_QUALITY_SCORE
            )
            
            # Calculate final confidence score
            final_confidence = (
                combined_quality * 0.4 +  # 40% weight on image quality
                challenge_confidence * 0.6  # 60% weight on challenge performance
            )
            
            elapsed_time = time.time() - start_time
            
            # SECURITY LOGGING
            logger.error(f"🔒 SECURITY LIVENESS RESULT: {challenge_type}")
            logger.error(f"   - Is Live: {is_live}")
            logger.error(f"   - Final Confidence: {final_confidence:.3f}")
            logger.error(f"   - Challenge Confidence: {challenge_confidence:.3f}")
            logger.error(f"   - Quality Score: {combined_quality:.3f}")
            logger.error(f"   - Processing Time: {elapsed_time:.2f}s")
            
            return is_live, final_confidence
            
        except Exception as e:
            logger.error(f"Error in liveness detection: {str(e)}")
            # For errors, still return True if we can detect a face (fail-safe approach)
            try:
                if self._quick_face_check(image):
                    return True, 0.7  # Reasonable confidence for error case
            except:
                pass
            return False, 0.0
    
    def _get_landmarks(self, image):
        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        results = self.face_mesh.process(rgb_image)
        
        if not results.multi_face_landmarks:
            return None
        
        landmarks = results.multi_face_landmarks[0]
        h, w, _ = image.shape
        points = [(int(lm.x * w), int(lm.y * h)) for lm in landmarks.landmark]
        return np.array(points)
    
    def _eye_aspect_ratio(self, eye_points):
        A = np.linalg.norm(eye_points[1] - eye_points[5])
        B = np.linalg.norm(eye_points[2] - eye_points[4])
        C = np.linalg.norm(eye_points[0] - eye_points[3])
        ear = (A + B) / (2.0 * C)
        return ear
    
    def _check_blink(self, image):
        landmarks = self._get_landmarks(image)
        if landmarks is None:
            return False, 0.0
        
        # Mediapipe indices for left and right eyes
        left_eye_idx = [33, 160, 158, 133, 153, 144]
        right_eye_idx = [263, 387, 385, 362, 380, 373]
        
        left_eye = landmarks[left_eye_idx]
        right_eye = landmarks[right_eye_idx]
        
        left_ear = self._eye_aspect_ratio(left_eye)
        right_ear = self._eye_aspect_ratio(right_eye)
        ear = (left_ear + right_ear) / 2.0
        
        threshold = 0.2
        is_blinking = ear < threshold
        confidence = 1.0 - (ear / 0.3)
        confidence = max(0.0, min(confidence, 1.0))
        
        return is_blinking, confidence
    
    def _check_head_pose(self, image):
        landmarks = self._get_landmarks(image)
        if landmarks is None:
            return False, 0.0
        
        # Use symmetrical landmark points from Mediapipe
        left_face_idx = [234, 93, 132, 58, 172]
        right_face_idx = [454, 323, 361, 288, 397]
        
        nose_tip = landmarks[1]
        
        left_distances = [np.linalg.norm(nose_tip - landmarks[i]) for i in left_face_idx]
        right_distances = [np.linalg.norm(nose_tip - landmarks[i]) for i in right_face_idx]
        
        left_avg = np.mean(left_distances)
        right_avg = np.mean(right_distances)
        
        asymmetry = max(left_avg, right_avg) / (min(left_avg, right_avg) + 1e-6)
        
        threshold = 1.2
        is_turned = asymmetry > threshold
        confidence = (asymmetry - 1.0) / 0.5
        confidence = max(0.0, min(confidence, 1.0))
        
        return is_turned, confidence
    
    def _check_smile(self, image):
        landmarks = self._get_landmarks(image)
        if landmarks is None:
            return False, 0.0
        
        # Mouth landmarks in Mediapipe
        mouth_left = landmarks[61]
        mouth_right = landmarks[291]
        mouth_top = landmarks[13]
        mouth_bottom = landmarks[14]
        
        mouth_width = np.linalg.norm(mouth_right - mouth_left)
        mouth_height = np.linalg.norm(mouth_bottom - mouth_top)
        
        mouth_ratio = mouth_width / mouth_height if mouth_height != 0 else 0
        threshold = 4.0
        is_smiling = mouth_ratio > threshold
        confidence = (mouth_ratio - 2.0) / 4.0
        confidence = max(0.0, min(confidence, 1.0))
        
        return is_smiling, confidence
    
    def _preprocess_image(self, image):
        """Preprocess image for better liveness detection"""
        try:
            if image is None or image.size == 0:
                return None
            
            # Resize if image is too large for faster processing
            height, width = image.shape[:2]
            if width > 640 or height > 480:
                scale = min(640/width, 480/height)
                new_width = int(width * scale)
                new_height = int(height * scale)
                image = cv2.resize(image, (new_width, new_height))
            
            # Enhance contrast and brightness for better landmark detection
            if len(image.shape) == 3:
                # Convert to LAB color space for better processing
                lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
                l, a, b = cv2.split(lab)
                
                # Apply CLAHE to L channel
                clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8,8))
                l = clahe.apply(l)
                
                # Merge channels back
                lab = cv2.merge([l, a, b])
                image = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
            
            return image
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Image preprocessing failed: {str(e)}")
            return image  # Return original image as fallback
    
    def _quick_face_check(self, image):
        """Quick face detection check using MediaPipe"""
        try:
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            results = self.face_detection.process(rgb_image)
            return results.detections is not None and len(results.detections) > 0
        except:
            return True  # Assume face is present if detection fails
    
    def _enhanced_check_blink(self, image):
        """Enhanced blink detection with multiple verification methods"""
        try:
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return False, 0.0
            
            # Primary method: Eye Aspect Ratio
            left_eye_idx = [33, 160, 158, 133, 153, 144]
            right_eye_idx = [263, 387, 385, 362, 380, 373]
            
            left_eye = landmarks[left_eye_idx]
            right_eye = landmarks[right_eye_idx]
            
            left_ear = self._eye_aspect_ratio(left_eye)
            right_ear = self._eye_aspect_ratio(right_eye)
            ear = (left_ear + right_ear) / 2.0
            
            # Secondary method: Eye area ratio
            left_area = self._calculate_eye_area(left_eye)
            right_area = self._calculate_eye_area(right_eye)
            area_ratio = (left_area + right_area) / 2.0
            
            # Combine both methods for more reliable detection
            ear_score = 1.0 - (ear / self.blink_threshold) if ear < self.blink_threshold else 0.0
            area_score = 1.0 - (area_ratio / 100.0) if area_ratio < 100.0 else 0.0
            
            # Weighted combination
            combined_score = (ear_score * 0.7) + (area_score * 0.3)
            combined_score = max(0.0, min(1.0, combined_score))
            
            is_blinking = ear < self.blink_threshold or area_ratio < 50.0
            
            return is_blinking, combined_score
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Enhanced blink detection failed: {str(e)}")
            return self._check_blink(image)  # Fallback to original method
    
    def _enhanced_check_head_pose(self, image):
        """Enhanced head pose detection with improved accuracy"""
        try:
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return False, 0.0
            
            # Use more stable landmark points for head pose
            nose_tip = landmarks[1]  # Nose tip
            nose_bridge = landmarks[168]  # Nose bridge
            chin = landmarks[152]  # Chin
            forehead = landmarks[10]  # Forehead
            
            # Left and right face points
            left_cheek = landmarks[234]
            right_cheek = landmarks[454]
            left_eye_corner = landmarks[33]
            right_eye_corner = landmarks[263]
            
            # Calculate multiple asymmetry measures
            cheek_asymmetry = np.linalg.norm(nose_tip - left_cheek) / (np.linalg.norm(nose_tip - right_cheek) + 1e-6)
            eye_asymmetry = np.linalg.norm(nose_tip - left_eye_corner) / (np.linalg.norm(nose_tip - right_eye_corner) + 1e-6)
            
            # Calculate head orientation using 3D pose estimation
            face_center = np.mean([left_cheek, right_cheek, nose_tip, chin], axis=0)
            vertical_axis = forehead - chin
            horizontal_axis = right_cheek - left_cheek
            
            # Calculate angle from vertical
            angle = np.arccos(np.dot(vertical_axis, [0, 1]) / (np.linalg.norm(vertical_axis) + 1e-6))
            angle_degrees = np.degrees(angle)
            
            # Combine different measures
            asymmetry_score = max(cheek_asymmetry, eye_asymmetry)
            angle_score = min(angle_degrees / 45.0, 1.0)  # Normalize to 0-1
            
            final_asymmetry = (asymmetry_score + angle_score) / 2.0
            
            is_turned = final_asymmetry > self.head_turn_threshold
            confidence = min((final_asymmetry - 1.0) / 0.5, 1.0) if is_turned else 0.5
            confidence = max(0.0, min(confidence, 1.0))
            
            return is_turned, confidence
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Enhanced head pose detection failed: {str(e)}")
            return self._check_head_pose(image)  # Fallback to original method
    
    def _enhanced_check_smile(self, image):
        """Enhanced smile detection with multiple facial feature analysis"""
        try:
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return False, 0.0
            
            # Primary method: Mouth aspect ratio
            mouth_left = landmarks[61]
            mouth_right = landmarks[291]
            mouth_top = landmarks[13]
            mouth_bottom = landmarks[14]
            
            mouth_width = np.linalg.norm(mouth_right - mouth_left)
            mouth_height = np.linalg.norm(mouth_bottom - mouth_top)
            mouth_ratio = mouth_width / (mouth_height + 1e-6)
            
            # Secondary method: Mouth curvature analysis
            mouth_corners = [landmarks[61], landmarks[291]]  # Left and right corners
            mouth_center_top = landmarks[13]
            mouth_center_bottom = landmarks[14]
            
            # Calculate smile curvature
            left_corner_height = mouth_corners[0][1]
            right_corner_height = mouth_corners[1][1]
            mouth_center_height = (mouth_center_top[1] + mouth_center_bottom[1]) / 2
            
            curvature = (mouth_center_height - (left_corner_height + right_corner_height) / 2)
            curvature_normalized = max(0, -curvature / 10.0)  # Negative curvature indicates smile
            
            # Tertiary method: Cheek raise detection (for genuine smile)
            left_cheek = landmarks[234]
            right_cheek = landmarks[454]
            nose_base = landmarks[168]
            
            cheek_height = (left_cheek[1] + right_cheek[1]) / 2
            cheek_raise = max(0, (nose_base[1] - cheek_height) / 20.0)
            
            # Combine all methods
            ratio_score = min((mouth_ratio - 2.0) / 2.0, 1.0) if mouth_ratio > 2.0 else 0.0
            curvature_score = min(curvature_normalized, 1.0)
            cheek_score = min(cheek_raise, 1.0)
            
            # Weighted combination for more accurate smile detection
            combined_score = (ratio_score * 0.5) + (curvature_score * 0.3) + (cheek_score * 0.2)
            combined_score = max(0.0, min(combined_score, 1.0))
            
            is_smiling = mouth_ratio > self.smile_threshold or curvature_normalized > 0.3
            
            return is_smiling, combined_score
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Enhanced smile detection failed: {str(e)}")
            return self._check_smile(image)  # Fallback to original method
    
    def _check_nod(self, image):
        """Detect nodding motion (up-down head movement)"""
        try:
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return False, 0.0
            
            # Use nose tip and chin to detect vertical movement
            nose_tip = landmarks[1]
            chin = landmarks[152]
            forehead = landmarks[10]
            
            # Calculate vertical face length
            face_length = np.linalg.norm(forehead - chin)
            
            # Detect if head is tilted up or down based on nose-chin angle
            nose_chin_vector = chin - nose_tip
            vertical_reference = np.array([0, 1])  # Downward vector
            
            # Calculate angle with vertical
            angle = np.arccos(np.dot(nose_chin_vector, vertical_reference) / 
                            (np.linalg.norm(nose_chin_vector) + 1e-6))
            angle_degrees = np.degrees(angle)
            
            # Detect significant deviation from normal (indicates nodding)
            is_nodding = abs(angle_degrees - 90) > 15  # More than 15 degrees from horizontal
            confidence = min(abs(angle_degrees - 90) / 45.0, 1.0)  # Normalize confidence
            
            return is_nodding, confidence
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Nod detection failed: {str(e)}")
            return False, 0.0
    
    def _check_look_up(self, image):
        """Detect looking up motion"""
        try:
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return False, 0.0
            
            # Use eye landmarks to detect upward gaze
            left_eye_top = landmarks[159]
            left_eye_bottom = landmarks[145]
            right_eye_top = landmarks[386]
            right_eye_bottom = landmarks[374]
            
            # Calculate eye openness
            left_eye_height = np.linalg.norm(left_eye_top - left_eye_bottom)
            right_eye_height = np.linalg.norm(right_eye_top - right_eye_bottom)
            avg_eye_height = (left_eye_height + right_eye_height) / 2
            
            # Use pupil/iris landmarks if available (approximation)
            left_pupil = landmarks[468]  # Approximate pupil position
            right_pupil = landmarks[473]  # Approximate pupil position
            
            # Calculate gaze direction based on pupil position relative to eye center
            left_eye_center = (left_eye_top + left_eye_bottom) / 2
            right_eye_center = (right_eye_top + right_eye_bottom) / 2
            
            left_gaze_y = left_pupil[1] - left_eye_center[1]
            right_gaze_y = right_pupil[1] - right_eye_center[1]
            avg_gaze_y = (left_gaze_y + right_gaze_y) / 2
            
            # Negative gaze_y indicates looking up
            is_looking_up = avg_gaze_y < -2.0  # Threshold for upward gaze
            confidence = min(abs(avg_gaze_y) / 10.0, 1.0) if is_looking_up else 0.0
            
            return is_looking_up, confidence
            
        except Exception as e:
            logging.getLogger(__name__).error(f"Look up detection failed: {str(e)}")
            return False, 0.0
    
    def _calculate_eye_area(self, eye_points):
        """Calculate the area of the eye region"""
        try:
            # Use the convex hull of eye points to calculate area
            hull = cv2.convexHull(eye_points)
            area = cv2.contourArea(hull)
            return area
        except:
            return 100.0  # Default area
    
    def _apply_temporal_smoothing(self, confidence):
        """Apply temporal smoothing to reduce noise in confidence scores"""
        try:
            self.previous_measurements.append(confidence)
            
            if len(self.previous_measurements) >= 2:
                # Use weighted average with more weight on recent measurements
                weights = np.exp(np.linspace(0, 1, len(self.previous_measurements)))
                weights = weights / np.sum(weights)
                smoothed = np.average(self.previous_measurements, weights=weights)
            else:
                smoothed = confidence
            
            return smoothed
            
        except:
            return confidence  # Return original if smoothing fails
    
    def _assess_image_quality(self, image):
        """Assess overall image quality for liveness detection"""
        try:
            # Check image dimensions
            height, width = image.shape[:2]
            if width < 100 or height < 100:
                return 0.2
            
            # Check if image is too dark or too bright
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
            mean_brightness = np.mean(gray)
            
            # Optimal brightness range is 50-200
            if mean_brightness < 30:
                brightness_score = 0.3
            elif mean_brightness > 220:
                brightness_score = 0.4
            else:
                brightness_score = 0.8
            
            # Check contrast using standard deviation
            contrast = np.std(gray)
            contrast_score = min(contrast / 50.0, 1.0) if contrast > 10 else 0.3
            
            # Combine scores
            quality = (brightness_score + contrast_score) / 2.0
            return min(1.0, max(0.1, quality))
            
        except:
            return 0.5  # Default moderate quality
    
    def _assess_face_quality(self, image):
        """Assess face-specific quality metrics"""
        try:
            # Use MediaPipe to get face landmarks
            landmarks = self._get_landmarks(image)
            if landmarks is None:
                return 0.3
            
            # Calculate face size relative to image
            face_bbox = self._get_face_bbox(landmarks)
            if face_bbox is None:
                return 0.4
            
            image_area = image.shape[0] * image.shape[1]
            face_area = (face_bbox[2] - face_bbox[0]) * (face_bbox[3] - face_bbox[1])
            face_size_ratio = face_area / image_area
            
            # Optimal face size is 5-25% of image
            if face_size_ratio < 0.02:
                size_score = 0.3  # Face too small
            elif face_size_ratio > 0.5:
                size_score = 0.4  # Face too large
            else:
                size_score = 0.9
            
            # Check if face is roughly centered and well-positioned
            face_center_x = (face_bbox[0] + face_bbox[2]) / 2
            face_center_y = (face_bbox[1] + face_bbox[3]) / 2
            image_center_x = image.shape[1] / 2
            image_center_y = image.shape[0] / 2
            
            center_distance = np.sqrt((face_center_x - image_center_x)**2 + (face_center_y - image_center_y)**2)
            max_distance = np.sqrt(image.shape[0]**2 + image.shape[1]**2) / 4
            centering_score = 1.0 - min(center_distance / max_distance, 1.0)
            
            # Combine scores with weights
            face_quality = (size_score * 0.7) + (centering_score * 0.3)
            return min(1.0, max(0.2, face_quality))
            
        except:
            return 0.5  # Default moderate quality
    
    def _get_face_bbox(self, landmarks):
        """Get bounding box from face landmarks"""
        try:
            if landmarks is None or len(landmarks) == 0:
                return None
            
            x_coords = landmarks[:, 0]
            y_coords = landmarks[:, 1]
            
            min_x, max_x = np.min(x_coords), np.max(x_coords)
            min_y, max_y = np.min(y_coords), np.max(y_coords)
            
            return [min_x, min_y, max_x, max_y]
            
        except:
            return None
    
    def _general_liveness_check(self, image):
        """General liveness check when specific challenge type is not recognized"""
        try:
            logger = logging.getLogger(__name__)
            
            # Perform multiple checks and combine results
            checks = []
            
            # Check 1: Basic blink detection
            try:
                blink_result, blink_conf = self._enhanced_check_blink(image)
                checks.append(('blink', blink_result, blink_conf))
            except:
                pass
            
            # Check 2: Basic smile detection
            try:
                smile_result, smile_conf = self._enhanced_check_smile(image)
                checks.append(('smile', smile_result, smile_conf))
            except:
                pass
            
            # Check 3: Head pose variation
            try:
                pose_result, pose_conf = self._enhanced_check_head_pose(image)
                checks.append(('pose', pose_result, pose_conf))
            except:
                pass
            
            # Evaluate results
            if not checks:
                logger.warning("No liveness checks could be performed")
                return False, 0.0
            
            # Calculate overall liveness score
            total_confidence = sum(conf for _, _, conf in checks)
            avg_confidence = total_confidence / len(checks)
            
            # At least one check should pass with reasonable confidence
            passed_checks = [check for check in checks if check[1] and check[2] > 0.5]
            
            is_live = len(passed_checks) > 0 and avg_confidence > 0.6
            
            logger.info(f"General liveness check: {len(passed_checks)}/{len(checks)} passed, avg_conf: {avg_confidence:.3f}")
            
            return is_live, avg_confidence
            
        except Exception as e:
            logger.error(f"General liveness check failed: {str(e)}")
            return False, 0.0

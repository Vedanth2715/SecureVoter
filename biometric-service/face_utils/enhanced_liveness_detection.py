"""
Enhanced Liveness Detection System
- Multiple detection methods (blink, head movement, smile, eye tracking)
- Challenge-response system
- Anti-spoofing measures
- Real-time sequence analysis
- Adaptive challenge difficulty
"""

import cv2
import numpy as np
import mediapipe as mp
import time
import logging
from datetime import datetime, timezone
from typing import Dict, List, Tuple, Optional, Any
import random
from collections import deque
import threading
from dataclasses import dataclass
import math

logger = logging.getLogger(__name__)

@dataclass
class LivenessChallenge:
    """Structure for liveness challenges"""
    challenge_id: str
    challenge_type: str
    instruction: str
    expected_action: str
    timeout_seconds: int
    difficulty_level: int
    validation_criteria: Dict[str, Any]

@dataclass
class LivenessResult:
    """Structure for liveness detection results"""
    success: bool
    confidence: float
    challenge_completed: bool
    method_used: str
    details: Dict[str, Any]
    timestamp: datetime
    anti_spoofing_score: float

class EnhancedLivenessDetector:
    """Advanced liveness detection with multiple methods and anti-spoofing"""
    
    def __init__(self):
        # Initialize MediaPipe components
        self.mp_face_mesh = mp.solutions.face_mesh
        self.mp_face_detection = mp.solutions.face_detection
        self.mp_holistic = mp.solutions.holistic
        
        # Face mesh for detailed landmark detection
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            static_image_mode=False,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.7,
            min_tracking_confidence=0.5
        )
        
        # Face detection for basic validation
        self.face_detection = self.mp_face_detection.FaceDetection(
            model_selection=1,
            min_detection_confidence=0.7
        )
        
        # Holistic for full body pose (if needed for advanced anti-spoofing)
        self.holistic = self.mp_holistic.Holistic(
            static_image_mode=False,
            model_complexity=1,
            smooth_landmarks=True,
            min_detection_confidence=0.7,
            min_tracking_confidence=0.5
        )
        
        # Challenge system
        self.available_challenges = self._initialize_challenges()
        self.active_challenge = None
        self.challenge_history = deque(maxlen=10)
        
        # Sequence tracking for temporal analysis
        self.frame_buffer = deque(maxlen=30)  # Store last 30 frames of data
        self.blink_sequence = deque(maxlen=20)
        self.head_pose_sequence = deque(maxlen=15)
        self.expression_sequence = deque(maxlen=25)
        
        # Anti-spoofing measures
        self.texture_analyzer = TextureAnalyzer()
        self.motion_analyzer = MotionAnalyzer()
        
        # Threading for real-time processing
        self.processing_lock = threading.Lock()
        self.last_processed_frame = None
        
        # Adaptive thresholds
        self.blink_threshold = 0.25
        self.head_movement_threshold = 15.0  # degrees
        self.smile_threshold = 0.6
        self.confidence_threshold = 0.7
        
        # Statistics tracking
        self.detection_stats = {
            'total_attempts': 0,
            'successful_detections': 0,
            'failed_challenges': 0,
            'spoofing_attempts_blocked': 0
        }
        
        logger.info("Enhanced Liveness Detector initialized with multi-modal detection")
    
    def _initialize_challenges(self) -> List[LivenessChallenge]:
        """Initialize available liveness challenges"""
        return [
            LivenessChallenge(
                challenge_id="blink_single",
                challenge_type="blink",
                instruction="Please blink your eyes once",
                expected_action="single_blink",
                timeout_seconds=5,
                difficulty_level=1,
                validation_criteria={"min_blinks": 1, "max_blinks": 3, "blink_duration_range": (0.1, 0.5)}
            ),
            LivenessChallenge(
                challenge_id="blink_double",
                challenge_type="blink",
                instruction="Please blink your eyes twice",
                expected_action="double_blink",
                timeout_seconds=8,
                difficulty_level=2,
                validation_criteria={"min_blinks": 2, "max_blinks": 4, "inter_blink_gap": (0.2, 1.0)}
            ),
            LivenessChallenge(
                challenge_id="head_left",
                challenge_type="head_turn",
                instruction="Please turn your head slightly to the left",
                expected_action="head_turn_left",
                timeout_seconds=8,
                difficulty_level=2,
                validation_criteria={"min_angle": 10, "max_angle": 35, "direction": "left"}
            ),
            LivenessChallenge(
                challenge_id="head_right",
                challenge_type="head_turn",
                instruction="Please turn your head slightly to the right", 
                expected_action="head_turn_right",
                timeout_seconds=8,
                difficulty_level=2,
                validation_criteria={"min_angle": 10, "max_angle": 35, "direction": "right"}
            ),
            LivenessChallenge(
                challenge_id="smile",
                challenge_type="expression",
                instruction="Please smile",
                expected_action="smile",
                timeout_seconds=6,
                difficulty_level=1,
                validation_criteria={"min_smile_intensity": 0.6, "duration_range": (0.5, 3.0)}
            ),
            LivenessChallenge(
                challenge_id="look_up",
                challenge_type="gaze",
                instruction="Please look up slightly",
                expected_action="gaze_up",
                timeout_seconds=6,
                difficulty_level=2,
                validation_criteria={"min_gaze_angle": 8, "max_gaze_angle": 25}
            ),
            LivenessChallenge(
                challenge_id="nod_yes",
                challenge_type="head_movement",
                instruction="Please nod your head yes (up and down)",
                expected_action="nod_vertical",
                timeout_seconds=10,
                difficulty_level=3,
                validation_criteria={"min_movements": 2, "max_movements": 4, "axis": "vertical"}
            ),
            LivenessChallenge(
                challenge_id="sequence_blink_turn",
                challenge_type="sequence",
                instruction="Please blink once, then turn your head left",
                expected_action="blink_then_turn_left",
                timeout_seconds=15,
                difficulty_level=4,
                validation_criteria={"sequence": ["blink", "head_turn_left"], "max_gap": 3.0}
            )
        ]
    
    def start_liveness_challenge(self, difficulty_level: int = 1, 
                                previous_challenges: List[str] = None) -> LivenessChallenge:
        """Start a new liveness challenge with adaptive difficulty"""
        try:
            # Filter challenges by difficulty and avoid recent repeats
            available = [c for c in self.available_challenges 
                        if c.difficulty_level <= difficulty_level]
            
            if previous_challenges:
                available = [c for c in available 
                            if c.challenge_id not in previous_challenges[-3:]]
            
            if not available:
                available = self.available_challenges[:3]  # Fallback to basic challenges
            
            # Select challenge (prefer varied types)
            recent_types = [c.challenge_type for c in self.challenge_history]
            preferred = [c for c in available 
                        if c.challenge_type not in recent_types[-2:]]
            
            challenge = random.choice(preferred if preferred else available)
            
            # Reset detection sequences
            self.blink_sequence.clear()
            self.head_pose_sequence.clear()
            self.expression_sequence.clear()
            
            self.active_challenge = challenge
            self.challenge_start_time = time.time()
            
            logger.info(f"Started liveness challenge: {challenge.challenge_id}")
            return challenge
            
        except Exception as e:
            logger.error(f"Error starting liveness challenge: {str(e)}")
            # Return basic blink challenge as fallback
            return self.available_challenges[0]
    
    def process_frame_for_liveness(self, frame: np.ndarray, 
                                  session_info: Dict = None) -> LivenessResult:
        """Process a single frame for liveness detection"""
        try:
            with self.processing_lock:
                self.detection_stats['total_attempts'] += 1
                
                # Convert to RGB for MediaPipe
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                
                # Basic face detection first
                face_detection_result = self.face_detection.process(rgb_frame)
                if not face_detection_result.detections:
                    return self._create_failure_result("No face detected")
                
                # Anti-spoofing analysis
                anti_spoofing_score = self._analyze_anti_spoofing(frame, rgb_frame)
                if anti_spoofing_score < 0.3:
                    self.detection_stats['spoofing_attempts_blocked'] += 1
                    return self._create_failure_result("Potential spoofing detected", 
                                                     anti_spoofing_score=anti_spoofing_score)
                
                # Detailed landmark analysis
                face_mesh_result = self.face_mesh.process(rgb_frame)
                if not face_mesh_result.multi_face_landmarks:
                    return self._create_failure_result("Failed to detect facial landmarks")
                
                landmarks = face_mesh_result.multi_face_landmarks[0]
                frame_data = self._extract_frame_features(landmarks, frame.shape)
                
                # Add to frame buffer for temporal analysis
                self.frame_buffer.append({
                    'timestamp': time.time(),
                    'landmarks': landmarks,
                    'features': frame_data,
                    'anti_spoofing_score': anti_spoofing_score
                })
                
                # Process based on active challenge
                if self.active_challenge:
                    result = self._validate_challenge_response(frame_data)
                    if result:
                        self.challenge_history.append(self.active_challenge)
                        self.active_challenge = None
                        return result
                    
                    # Check timeout
                    if time.time() - self.challenge_start_time > self.active_challenge.timeout_seconds:
                        self.detection_stats['failed_challenges'] += 1
                        return self._create_failure_result("Challenge timeout")
                
                # Passive liveness detection (no active challenge)
                return self._passive_liveness_analysis(frame_data, anti_spoofing_score)
                
        except Exception as e:
            logger.error(f"Error processing frame for liveness: {str(e)}")
            return self._create_failure_result(f"Processing error: {str(e)}")
    
    def _extract_frame_features(self, landmarks, frame_shape) -> Dict[str, Any]:
        """Extract relevant features from facial landmarks"""
        try:
            h, w = frame_shape[:2]
            points = np.array([(lm.x * w, lm.y * h, lm.z) for lm in landmarks.landmark])
            
            # Eye aspect ratios (for blink detection)
            left_eye_indices = [33, 160, 158, 133, 153, 144]
            right_eye_indices = [263, 387, 385, 362, 380, 373]
            
            left_ear = self._calculate_eye_aspect_ratio(points[left_eye_indices])
            right_ear = self._calculate_eye_aspect_ratio(points[right_eye_indices])
            avg_ear = (left_ear + right_ear) / 2.0
            
            # Head pose estimation
            head_pose = self._estimate_head_pose(points, frame_shape)
            
            # Mouth/expression features
            mouth_features = self._analyze_mouth_expression(points)
            
            # Eye gaze estimation
            gaze_direction = self._estimate_gaze_direction(points)
            
            # Motion features (if previous frames available)
            motion_features = self._calculate_motion_features(points)
            
            return {
                'eye_aspect_ratio': avg_ear,
                'left_ear': left_ear,
                'right_ear': right_ear,
                'head_pose': head_pose,
                'mouth_features': mouth_features,
                'gaze_direction': gaze_direction,
                'motion_features': motion_features,
                'timestamp': time.time(),
                'landmark_points': points
            }
            
        except Exception as e:
            logger.error(f"Error extracting frame features: {str(e)}")
            return {'error': str(e)}
    
    def _calculate_eye_aspect_ratio(self, eye_points) -> float:
        """Calculate eye aspect ratio for blink detection"""
        try:
            # Vertical eye distances
            v1 = np.linalg.norm(eye_points[1] - eye_points[5])
            v2 = np.linalg.norm(eye_points[2] - eye_points[4])
            
            # Horizontal eye distance
            h = np.linalg.norm(eye_points[0] - eye_points[3])
            
            # Eye aspect ratio
            ear = (v1 + v2) / (2.0 * h)
            return ear
            
        except Exception as e:
            logger.error(f"Error calculating EAR: {str(e)}")
            return 0.0
    
    def _estimate_head_pose(self, points_3d, frame_shape) -> Dict[str, float]:
        """Estimate head pose angles"""
        try:
            h, w = frame_shape[:2]
            
            # Use key facial points for pose estimation
            nose_tip = points_3d[1]  # Nose tip
            chin = points_3d[152]    # Chin
            left_eye_corner = points_3d[33]   # Left eye corner
            right_eye_corner = points_3d[263] # Right eye corner
            left_mouth = points_3d[61]        # Left mouth corner
            right_mouth = points_3d[291]      # Right mouth corner
            
            # Calculate angles
            # Yaw (left-right rotation)
            eye_center = (left_eye_corner + right_eye_corner) / 2
            mouth_center = (left_mouth + right_mouth) / 2
            yaw_angle = math.atan2(mouth_center[0] - eye_center[0], mouth_center[1] - eye_center[1])
            yaw_degrees = math.degrees(yaw_angle)
            
            # Pitch (up-down rotation) 
            face_height = abs(chin[1] - eye_center[1])
            nose_offset = abs(nose_tip[1] - eye_center[1])
            pitch_ratio = nose_offset / face_height if face_height > 0 else 0
            pitch_degrees = (pitch_ratio - 0.5) * 60  # Rough approximation
            
            # Roll (tilt rotation)
            eye_slope = (right_eye_corner[1] - left_eye_corner[1]) / (right_eye_corner[0] - left_eye_corner[0])
            roll_degrees = math.degrees(math.atan(eye_slope))
            
            return {
                'yaw': yaw_degrees,
                'pitch': pitch_degrees,
                'roll': roll_degrees,
                'magnitude': math.sqrt(yaw_degrees**2 + pitch_degrees**2 + roll_degrees**2)
            }
            
        except Exception as e:
            logger.error(f"Error estimating head pose: {str(e)}")
            return {'yaw': 0, 'pitch': 0, 'roll': 0, 'magnitude': 0}
    
    def _analyze_mouth_expression(self, points) -> Dict[str, float]:
        """Analyze mouth for expressions like smile"""
        try:
            # Key mouth landmarks
            mouth_left = points[61]
            mouth_right = points[291]
            mouth_top = points[13]
            mouth_bottom = points[14]
            upper_lip = points[12]
            lower_lip = points[15]
            
            # Calculate mouth dimensions
            mouth_width = np.linalg.norm(mouth_right - mouth_left)
            mouth_height = np.linalg.norm(mouth_bottom - mouth_top)
            lip_distance = np.linalg.norm(upper_lip - lower_lip)
            
            # Mouth aspect ratio (indicator of smile/expression)
            mouth_ratio = mouth_width / mouth_height if mouth_height > 0 else 0
            
            # Smile intensity (based on mouth corners elevation)
            mouth_corners_avg_y = (mouth_left[1] + mouth_right[1]) / 2
            mouth_center_y = (mouth_top[1] + mouth_bottom[1]) / 2
            smile_intensity = (mouth_center_y - mouth_corners_avg_y) / mouth_height if mouth_height > 0 else 0
            
            return {
                'mouth_ratio': mouth_ratio,
                'smile_intensity': smile_intensity,
                'mouth_width': mouth_width,
                'mouth_height': mouth_height,
                'lip_distance': lip_distance,
                'is_smiling': smile_intensity > 0.1 and mouth_ratio > 3.0
            }
            
        except Exception as e:
            logger.error(f"Error analyzing mouth expression: {str(e)}")
            return {'mouth_ratio': 0, 'smile_intensity': 0, 'is_smiling': False}
    
    def _estimate_gaze_direction(self, points) -> Dict[str, float]:
        """Estimate gaze direction from eye landmarks"""
        try:
            # Left eye landmarks
            left_eye_center = np.mean([points[33], points[133]], axis=0)
            left_pupil = points[468]  # Approximate pupil location
            
            # Right eye landmarks  
            right_eye_center = np.mean([points[263], points[362]], axis=0)
            right_pupil = points[473]  # Approximate pupil location
            
            # Calculate gaze vectors
            left_gaze = left_pupil - left_eye_center
            right_gaze = right_pupil - right_eye_center
            
            # Average gaze direction
            avg_gaze = (left_gaze + right_gaze) / 2
            
            # Convert to angles
            gaze_x = math.degrees(math.atan2(avg_gaze[0], abs(avg_gaze[2]) + 1e-6))
            gaze_y = math.degrees(math.atan2(avg_gaze[1], abs(avg_gaze[2]) + 1e-6))
            
            return {
                'gaze_x': gaze_x,
                'gaze_y': gaze_y,
                'magnitude': math.sqrt(gaze_x**2 + gaze_y**2)
            }
            
        except Exception as e:
            logger.error(f"Error estimating gaze: {str(e)}")
            return {'gaze_x': 0, 'gaze_y': 0, 'magnitude': 0}
    
    def _calculate_motion_features(self, current_points) -> Dict[str, float]:
        """Calculate motion features from frame sequence"""
        try:
            if len(self.frame_buffer) < 2:
                return {'motion_magnitude': 0, 'motion_consistency': 0}
            
            # Get previous frame
            prev_frame = self.frame_buffer[-2]
            prev_points = prev_frame['features'].get('landmark_points')
            
            if prev_points is None:
                return {'motion_magnitude': 0, 'motion_consistency': 0}
            
            # Calculate point-wise motion
            motion_vectors = current_points - prev_points
            motion_magnitudes = np.linalg.norm(motion_vectors, axis=1)
            
            avg_motion = np.mean(motion_magnitudes)
            max_motion = np.max(motion_magnitudes)
            
            # Motion consistency (how uniform is the motion)
            motion_std = np.std(motion_magnitudes)
            consistency = 1.0 / (1.0 + motion_std)
            
            return {
                'motion_magnitude': avg_motion,
                'max_motion': max_motion,
                'motion_consistency': consistency,
                'motion_vectors': motion_vectors
            }
            
        except Exception as e:
            logger.error(f"Error calculating motion features: {str(e)}")
            return {'motion_magnitude': 0, 'motion_consistency': 0}
    
    def _analyze_anti_spoofing(self, frame, rgb_frame) -> float:
        """Analyze frame for anti-spoofing measures"""
        try:
            score = 1.0
            
            # Texture analysis
            texture_score = self.texture_analyzer.analyze_texture(frame)
            score *= texture_score
            
            # Motion analysis
            motion_score = self.motion_analyzer.analyze_motion(frame)
            score *= motion_score
            
            # Color space analysis
            color_score = self._analyze_color_space(rgb_frame)
            score *= color_score
            
            # Depth/3D analysis (basic)
            depth_score = self._analyze_depth_cues(rgb_frame)
            score *= depth_score
            
            return score
            
        except Exception as e:
            logger.error(f"Error in anti-spoofing analysis: {str(e)}")
            return 0.5  # Neutral score on error
    
    def _analyze_color_space(self, rgb_frame) -> float:
        """Analyze color space for photo/screen detection"""
        try:
            # Convert to different color spaces
            hsv = cv2.cvtColor(rgb_frame, cv2.COLOR_RGB2HSV)
            lab = cv2.cvtColor(rgb_frame, cv2.COLOR_RGB2LAB)
            
            # Analyze color distribution
            color_variance = np.std(rgb_frame.reshape(-1, 3), axis=0)
            avg_variance = np.mean(color_variance)
            
            # Real faces have more natural color variance
            if avg_variance < 10:  # Too uniform (screen/photo)
                return 0.3
            elif avg_variance > 50:  # Too varied (noise/compression)
                return 0.7
            else:
                return 1.0
                
        except Exception as e:
            logger.error(f"Error in color space analysis: {str(e)}")
            return 0.8
    
    def _analyze_depth_cues(self, rgb_frame) -> float:
        """Analyze depth cues for 3D face validation"""
        try:
            # Simple depth analysis using shadows and highlights
            gray = cv2.cvtColor(rgb_frame, cv2.COLOR_RGB2GRAY)
            
            # Calculate gradient magnitude
            grad_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
            grad_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
            gradient_magnitude = np.sqrt(grad_x**2 + grad_y**2)
            
            # Real faces have more gradient variation
            grad_variance = np.std(gradient_magnitude)
            
            if grad_variance < 5:  # Too flat (photo/screen)
                return 0.4
            elif grad_variance > 30:  # Good 3D structure
                return 1.0
            else:
                return 0.7
                
        except Exception as e:
            logger.error(f"Error in depth analysis: {str(e)}")
            return 0.8
    
    def _validate_challenge_response(self, frame_data) -> Optional[LivenessResult]:
        """Validate response to active challenge"""
        try:
            if not self.active_challenge:
                return None
            
            challenge = self.active_challenge
            criteria = challenge.validation_criteria
            
            if challenge.challenge_type == "blink":
                return self._validate_blink_challenge(frame_data, criteria)
            elif challenge.challenge_type == "head_turn":
                return self._validate_head_turn_challenge(frame_data, criteria)
            elif challenge.challenge_type == "expression":
                return self._validate_expression_challenge(frame_data, criteria)
            elif challenge.challenge_type == "gaze":
                return self._validate_gaze_challenge(frame_data, criteria)
            elif challenge.challenge_type == "head_movement":
                return self._validate_head_movement_challenge(frame_data, criteria)
            elif challenge.challenge_type == "sequence":
                return self._validate_sequence_challenge(frame_data, criteria)
            
            return None
            
        except Exception as e:
            logger.error(f"Error validating challenge response: {str(e)}")
            return self._create_failure_result(f"Challenge validation error: {str(e)}")
    
    def _validate_blink_challenge(self, frame_data, criteria) -> Optional[LivenessResult]:
        """Validate blink challenge response"""
        try:
            ear = frame_data.get('eye_aspect_ratio', 0)
            
            # Add to blink sequence
            self.blink_sequence.append({
                'timestamp': time.time(),
                'ear': ear,
                'is_blink': ear < self.blink_threshold
            })
            
            # Analyze blink sequence
            if len(self.blink_sequence) < 5:  # Need minimum frames
                return None
            
            # Count blinks in sequence
            blink_events = self._count_blink_events(self.blink_sequence, criteria)
            
            if blink_events >= criteria.get('min_blinks', 1):
                confidence = min(1.0, blink_events / criteria.get('min_blinks', 1))
                return self._create_success_result("blink", confidence, 
                                                 {'blink_count': blink_events})
            
            return None
            
        except Exception as e:
            logger.error(f"Error validating blink challenge: {str(e)}")
            return None
    
    def _validate_head_turn_challenge(self, frame_data, criteria) -> Optional[LivenessResult]:
        """Validate head turn challenge response"""
        try:
            head_pose = frame_data.get('head_pose', {})
            yaw_angle = abs(head_pose.get('yaw', 0))
            
            direction = criteria.get('direction', 'left')
            min_angle = criteria.get('min_angle', 10)
            max_angle = criteria.get('max_angle', 35)
            
            if min_angle <= yaw_angle <= max_angle:
                # Check if turn is in correct direction
                actual_yaw = head_pose.get('yaw', 0)
                if direction == 'left' and actual_yaw < -5:
                    confidence = min(1.0, yaw_angle / min_angle)
                    return self._create_success_result("head_turn", confidence,
                                                     {'yaw_angle': actual_yaw, 'direction': 'left'})
                elif direction == 'right' and actual_yaw > 5:
                    confidence = min(1.0, yaw_angle / min_angle)
                    return self._create_success_result("head_turn", confidence,
                                                     {'yaw_angle': actual_yaw, 'direction': 'right'})
            
            return None
            
        except Exception as e:
            logger.error(f"Error validating head turn challenge: {str(e)}")
            return None
    
    def _validate_expression_challenge(self, frame_data, criteria) -> Optional[LivenessResult]:
        """Validate expression (smile) challenge response"""
        try:
            mouth_features = frame_data.get('mouth_features', {})
            smile_intensity = mouth_features.get('smile_intensity', 0)
            is_smiling = mouth_features.get('is_smiling', False)
            
            min_intensity = criteria.get('min_smile_intensity', 0.6)
            
            if is_smiling and smile_intensity >= min_intensity:
                confidence = min(1.0, smile_intensity / min_intensity)
                return self._create_success_result("expression", confidence,
                                                 {'smile_intensity': smile_intensity})
            
            return None
            
        except Exception as e:
            logger.error(f"Error validating expression challenge: {str(e)}")
            return None
    
    def _validate_gaze_challenge(self, frame_data, criteria) -> Optional[LivenessResult]:
        """Validate gaze direction challenge response"""
        try:
            gaze = frame_data.get('gaze_direction', {})
            gaze_y = gaze.get('gaze_y', 0)
            
            min_angle = criteria.get('min_gaze_angle', 8)
            max_angle = criteria.get('max_gaze_angle', 25)
            
            if min_angle <= abs(gaze_y) <= max_angle:
                confidence = min(1.0, abs(gaze_y) / min_angle)
                return self._create_success_result("gaze", confidence,
                                                 {'gaze_angle': gaze_y})
            
            return None
            
        except Exception as e:
            logger.error(f"Error validating gaze challenge: {str(e)}")
            return None
    
    def _count_blink_events(self, blink_sequence, criteria) -> int:
        """Count blink events in sequence"""
        try:
            blink_count = 0
            in_blink = False
            last_blink_time = 0
            
            for frame in blink_sequence:
                is_blink = frame['is_blink']
                timestamp = frame['timestamp']
                
                if is_blink and not in_blink:
                    # Start of blink
                    in_blink = True
                    if timestamp - last_blink_time > 0.3:  # Minimum gap between blinks
                        blink_count += 1
                        last_blink_time = timestamp
                elif not is_blink and in_blink:
                    # End of blink
                    in_blink = False
            
            return blink_count
            
        except Exception as e:
            logger.error(f"Error counting blink events: {str(e)}")
            return 0
    
    def _passive_liveness_analysis(self, frame_data, anti_spoofing_score) -> LivenessResult:
        """Perform passive liveness analysis without explicit challenges"""
        try:
            confidence = anti_spoofing_score
            
            # Check for natural micro-movements
            motion = frame_data.get('motion_features', {})
            motion_magnitude = motion.get('motion_magnitude', 0)
            
            if motion_magnitude > 0.1:  # Some natural movement
                confidence *= 1.2
            
            # Check for natural eye movements
            ear = frame_data.get('eye_aspect_ratio', 0)
            if 0.2 <= ear <= 0.35:  # Normal eye openness
                confidence *= 1.1
            
            # Check head pose naturalness
            head_pose = frame_data.get('head_pose', {})
            if head_pose.get('magnitude', 0) < 45:  # Not extreme pose
                confidence *= 1.1
            
            confidence = min(1.0, confidence)
            
            if confidence >= self.confidence_threshold:
                return self._create_success_result("passive", confidence,
                                                 {'analysis_type': 'passive_liveness'})
            else:
                return self._create_failure_result("Insufficient liveness confidence",
                                                 confidence=confidence)
            
        except Exception as e:
            logger.error(f"Error in passive liveness analysis: {str(e)}")
            return self._create_failure_result(f"Analysis error: {str(e)}")
    
    def _create_success_result(self, method: str, confidence: float, 
                              details: Dict = None) -> LivenessResult:
        """Create successful liveness result"""
        self.detection_stats['successful_detections'] += 1
        
        return LivenessResult(
            success=True,
            confidence=confidence,
            challenge_completed=True,
            method_used=method,
            details=details or {},
            timestamp=datetime.now(timezone.utc),
            anti_spoofing_score=1.0
        )
    
    def _create_failure_result(self, reason: str, confidence: float = 0.0, 
                              anti_spoofing_score: float = 0.0) -> LivenessResult:
        """Create failed liveness result"""
        return LivenessResult(
            success=False,
            confidence=confidence,
            challenge_completed=False,
            method_used="failed",
            details={'failure_reason': reason},
            timestamp=datetime.now(timezone.utc),
            anti_spoofing_score=anti_spoofing_score
        )
    
    def get_detection_stats(self) -> Dict[str, Any]:
        """Get detection statistics"""
        return {
            **self.detection_stats,
            'success_rate': (self.detection_stats['successful_detections'] / 
                           max(1, self.detection_stats['total_attempts']) * 100),
            'active_challenge': self.active_challenge.challenge_id if self.active_challenge else None,
            'challenge_history_count': len(self.challenge_history)
        }


class TextureAnalyzer:
    """Analyze texture for anti-spoofing"""
    
    def analyze_texture(self, frame) -> float:
        """Analyze frame texture"""
        try:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            
            # LBP (Local Binary Pattern) analysis
            lbp = self._calculate_lbp(gray)
            texture_variance = np.var(lbp)
            
            # Real faces have specific texture variance range
            if 50 <= texture_variance <= 200:
                return 1.0
            elif texture_variance < 20:  # Too smooth (photo/screen)
                return 0.3
            else:
                return 0.7
                
        except Exception as e:
            logger.error(f"Error in texture analysis: {str(e)}")
            return 0.8
    
    def _calculate_lbp(self, gray_image):
        """Calculate Local Binary Pattern"""
        try:
            rows, cols = gray_image.shape
            lbp = np.zeros_like(gray_image)
            
            for i in range(1, rows-1):
                for j in range(1, cols-1):
                    center = gray_image[i, j]
                    binary = 0
                    
                    # Compare with 8 neighbors
                    neighbors = [
                        gray_image[i-1, j-1], gray_image[i-1, j], gray_image[i-1, j+1],
                        gray_image[i, j-1],                      gray_image[i, j+1],
                        gray_image[i+1, j-1], gray_image[i+1, j], gray_image[i+1, j+1]
                    ]
                    
                    for k, neighbor in enumerate(neighbors):
                        if neighbor >= center:
                            binary |= (1 << k)
                    
                    lbp[i, j] = binary
            
            return lbp
            
        except Exception as e:
            logger.error(f"Error calculating LBP: {str(e)}")
            return gray_image


class MotionAnalyzer:
    """Analyze motion patterns for anti-spoofing"""
    
    def __init__(self):
        self.previous_frame = None
        self.motion_history = deque(maxlen=10)
    
    def analyze_motion(self, frame) -> float:
        """Analyze motion patterns"""
        try:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            
            if self.previous_frame is None:
                self.previous_frame = gray
                return 0.8  # Neutral score for first frame
            
            # Calculate optical flow
            flow = cv2.calcOpticalFlowPyrLK(self.previous_frame, gray, None, None)
            
            # Analyze motion consistency
            motion_score = self._analyze_motion_patterns(flow)
            
            self.motion_history.append(motion_score)
            self.previous_frame = gray
            
            # Average recent motion scores
            return np.mean(self.motion_history) if self.motion_history else 0.8
            
        except Exception as e:
            logger.error(f"Error in motion analysis: {str(e)}")
            return 0.8
    
    def _analyze_motion_patterns(self, flow) -> float:
        """Analyze motion patterns for naturalness"""
        try:
            # Real faces have more natural, varied motion
            # Photos/screens have more uniform motion
            
            if flow is None:
                return 0.5
            
            # Calculate motion variance
            motion_variance = np.var(flow)
            
            if motion_variance > 10:  # Good natural motion
                return 1.0
            elif motion_variance < 1:  # Too uniform (photo/screen)
                return 0.3
            else:
                return 0.7
                
        except Exception as e:
            logger.error(f"Error analyzing motion patterns: {str(e)}")
            return 0.8

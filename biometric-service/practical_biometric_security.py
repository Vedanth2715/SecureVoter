#!/usr/bin/env python3
"""
Practical Biometric Security System for SecureVoter
Balances security with real-world usability

Author: AI Assistant
Date: 2024
Version: 2.1 - Practical Security
"""

import cv2
import numpy as np
import pickle
import os
import time
import logging
from datetime import datetime, timezone
from sklearn.metrics.pairwise import cosine_similarity
import hashlib
import json
from typing import Dict, List, Tuple, Optional, Any
import threading
from collections import defaultdict, deque

# Configure security logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - [%(levelname)s] - %(message)s'
)
logger = logging.getLogger(__name__)

class PracticalBiometricSecurity:
    """
    Practical Security Biometric System for Voting
    Balances maximum security with real-world usability
    """
    
    def __init__(self):
        # PRACTICAL security configuration - balanced for real users
        self.MAX_FACE_VERIFICATION_ATTEMPTS = 5  # More attempts for real users
        self.MAX_REGISTRATION_ATTEMPTS = 3       # More attempts for registration
        self.SECURITY_LOCKOUT_DURATION = 900     # 15 minutes instead of 30
        self.MIN_FACE_CONFIDENCE = 0.75          # 75% instead of 90% - more practical
        self.MIN_LIVENESS_SCORE = 0.60           # 60% instead of 75% - more practical
        self.MIN_QUALITY_SCORE = 0.60            # 60% instead of 70% - more practical
        
        # Practical face detection settings
        self.ALLOW_MIRROR_FACES = True           # Allow mirror reflections
        self.MAX_ALLOWED_FACES = 2               # Allow 1-2 faces (for mirror scenarios)
        
        # Security tracking
        self.failed_attempts = defaultdict(list)
        self.security_lockouts = defaultdict(float)
        self.verification_sessions = defaultdict(dict)
        self.suspicious_activities = deque(maxlen=100)
        
        # Initialize biometric components
        self._init_security_components()
        
        logger.error("🔒 PRACTICAL SECURITY BIOMETRIC SYSTEM INITIALIZED")
        logger.error(f"   - Minimum Face Confidence: {self.MIN_FACE_CONFIDENCE * 100:.1f}%")
        logger.error(f"   - Minimum Liveness Score: {self.MIN_LIVENESS_SCORE * 100:.1f}%")
        logger.error(f"   - Minimum Quality Score: {self.MIN_QUALITY_SCORE * 100:.1f}%")
        logger.error(f"   - Max Allowed Faces: {self.MAX_ALLOWED_FACES} (mirror-friendly)")
    
    def _init_security_components(self):
        """Initialize all security components with fallbacks"""
        try:
            # Import face recognition components
            from face_utils.fixed_face_recognition import FixedFaceRecognizer
            from face_utils.liveness_detection import LivenessDetector
            
            self.face_recognizer = FixedFaceRecognizer()
            self.liveness_detector = LivenessDetector()
            
            logger.info("✅ Practical security components initialized successfully")
            
        except Exception as e:
            logger.error(f"❌ CRITICAL: Failed to initialize security components: {str(e)}")
            raise SecurityError("Biometric security system initialization failed")
    
    def validate_voter_registration(self, voter_id: str, image_data: str, quality_validated: bool = False) -> Dict[str, Any]:
        """
        PRACTICAL voter registration with balanced security validation
        """
        start_time = time.time()
        
        try:
            # Security check: Rate limiting for registration attempts
            if not self._check_registration_rate_limit(voter_id):
                return {
                    'success': False,
                    'error': 'RATE_LIMIT_EXCEEDED',
                    'message': 'Too many registration attempts. Please wait 15 minutes.',
                    'security_violation': True
                }
            
            # Step 1: Decode and validate image
            image = self._decode_and_validate_image(image_data)
            if image is None:
                self._record_failed_attempt(voter_id, 'INVALID_IMAGE')
                return {
                    'success': False,
                    'error': 'INVALID_IMAGE',
                    'message': 'Invalid or corrupted image data',
                    'security_violation': False
                }
            
            # Step 2: PRACTICAL face count validation
            face_count = self.face_recognizer.count_faces(image)
            if face_count == 0:
                self._record_failed_attempt(voter_id, 'NO_FACE_DETECTED')
                return {
                    'success': False,
                    'error': 'NO_FACE_DETECTED',
                    'message': 'No face detected. Please position yourself clearly in front of the camera.',
                    'face_count': face_count,
                    'suggestions': [
                        'Position your face clearly in the camera view',
                        'Ensure adequate lighting',
                        'Look directly at the camera'
                    ]
                }
            elif face_count > self.MAX_ALLOWED_FACES:
                self._record_failed_attempt(voter_id, f'TOO_MANY_FACES_{face_count}')
                return {
                    'success': False,
                    'error': 'TOO_MANY_FACES',
                    'message': f'{face_count} faces detected. Please ensure only you are clearly visible (max {self.MAX_ALLOWED_FACES} faces allowed for mirror scenarios).',
                    'face_count': face_count,
                    'suggestions': [
                        'Ensure you are the only person visible',
                        'If using a mirror, position yourself to minimize reflection',
                        'Move away from background photos or screens with faces'
                    ]
                }
            
            # Log practical face count acceptance
            if face_count == 2:
                logger.info(f"📸 PRACTICAL: Accepting 2 faces for voter {voter_id} (likely mirror reflection)")
            
            # Step 3: Image quality validation (more lenient)
            if not quality_validated:
                quality_result = self.face_recognizer.analyze_face_quality(image)
                quality_score = quality_result.get('score', 0.0)
                
                if quality_score < self.MIN_QUALITY_SCORE:
                    self._record_failed_attempt(voter_id, f'LOW_QUALITY_{quality_score:.2f}')
                    return {
                        'success': False,
                        'error': 'INSUFFICIENT_QUALITY',
                        'message': f'Image quality: {quality_score:.1%}. Minimum required: {self.MIN_QUALITY_SCORE:.1%}. Please improve lighting and image quality.',
                        'quality_score': quality_score,
                        'required_score': self.MIN_QUALITY_SCORE,
                        'recommendations': quality_result.get('recommendations', []) + [
                            'Try better lighting',
                            'Hold camera steady',
                            'Clean camera lens'
                        ]
                    }
            
            # Step 4: Extract face encoding with practical security
            encoding_result = self.face_recognizer.extract_face_encoding(image)
            if encoding_result is None:
                self._record_failed_attempt(voter_id, 'ENCODING_EXTRACTION_FAILED')
                return {
                    'success': False,
                    'error': 'ENCODING_FAILED',
                    'message': 'Failed to extract biometric features. Please try with better image quality.',
                    'suggestions': [
                        'Ensure your face is clearly visible',
                        'Improve lighting conditions',
                        'Remove any obstructions (glasses, mask) temporarily'
                    ]
                }
            
            # Step 5: Validate encoding method security
            if encoding_result.get('method') != 'insightface':
                logger.warning(f"⚠️ SECURITY: Using fallback method {encoding_result.get('method')} for voter {voter_id}")
                # Continue but log security concern
            
            # Step 6: Save encoding with security metadata
            save_success = self._save_secure_encoding(voter_id, encoding_result, image)
            
            if save_success:
                self._clear_failed_attempts(voter_id)
                processing_time = time.time() - start_time
                
                logger.error(f"✅ PRACTICAL REGISTRATION COMPLETED: Voter {voter_id}")
                logger.error(f"   - Processing Time: {processing_time:.2f}s")
                logger.error(f"   - Face Count: {face_count} (practical threshold)")
                logger.error(f"   - Encoding Method: {encoding_result.get('method')}")
                
                return {
                    'success': True,
                    'message': 'Face registered successfully with practical security',
                    'voter_id': voter_id,
                    'encoding_method': encoding_result.get('method'),
                    'processing_time': processing_time,
                    'security_level': 'PRACTICAL',
                    'face_count': face_count,
                    'quality_score': quality_result.get('score', 0.7) if not quality_validated else None
                }
            else:
                return {
                    'success': False,
                    'error': 'SAVE_FAILED',
                    'message': 'Failed to save biometric data securely'
                }
                
        except Exception as e:
            logger.error(f"❌ CRITICAL REGISTRATION ERROR: {str(e)}")
            return {
                'success': False,
                'error': 'SYSTEM_ERROR',
                'message': 'Biometric registration system error'
            }
    
    def validate_voter_verification(self, voter_id: str, image_data: str, challenge_type: str, session_id: str = None) -> Dict[str, Any]:
        """
        PRACTICAL voter verification with balanced security checks
        """
        start_time = time.time()
        
        try:
            # Security check: Rate limiting for verification attempts
            if not self._check_verification_rate_limit(voter_id):
                return {
                    'success': False,
                    'error': 'RATE_LIMIT_EXCEEDED',
                    'message': 'Too many verification attempts. Account temporarily locked.',
                    'security_violation': True
                }
            
            # Step 1: Decode and validate image
            image = self._decode_and_validate_image(image_data)
            if image is None:
                self._record_failed_attempt(voter_id, 'INVALID_IMAGE_VERIFICATION')
                return {
                    'success': False,
                    'error': 'INVALID_IMAGE',
                    'message': 'Invalid or corrupted image data'
                }
            
            # Step 2: PRACTICAL multi-face detection
            face_count = self.face_recognizer.count_faces(image)
            if face_count == 0:
                self._record_failed_attempt(voter_id, 'NO_FACE_VERIFICATION')
                return {
                    'success': False,
                    'error': 'NO_FACE_DETECTED',
                    'message': 'No face detected. Please position yourself clearly in front of the camera.',
                    'face_count': face_count
                }
            elif face_count > self.MAX_ALLOWED_FACES:
                self._record_failed_attempt(voter_id, f'TOO_MANY_FACES_VERIFY_{face_count}')
                self._record_suspicious_activity(voter_id, f'VERIFY_TOO_MANY_FACES_{face_count}')
                return {
                    'success': False,
                    'error': 'TOO_MANY_FACES',
                    'message': f'Too many faces detected ({face_count}). Maximum {self.MAX_ALLOWED_FACES} faces allowed.',
                    'face_count': face_count,
                    'security_violation': True
                }
            
            # Step 3: PRACTICAL liveness detection
            is_live, liveness_score = self.liveness_detector.check_liveness(image, challenge_type)
            if not is_live or liveness_score < self.MIN_LIVENESS_SCORE:
                self._record_failed_attempt(voter_id, f'LIVENESS_FAILED_{liveness_score:.2f}')
                return {
                    'success': False,
                    'error': 'LIVENESS_DETECTION_FAILED',
                    'message': f'Liveness detection failed. Score: {liveness_score:.1%}, Required: {self.MIN_LIVENESS_SCORE:.1%}',
                    'liveness_score': liveness_score,
                    'required_score': self.MIN_LIVENESS_SCORE,
                    'challenge_type': challenge_type,
                    'suggestions': [
                        f'Please perform the {challenge_type} action clearly',
                        'Ensure you are looking directly at the camera',
                        'Make sure lighting is adequate'
                    ]
                }
            
            # Step 4: PRACTICAL security face verification
            face_match, face_confidence, verification_info = self.face_recognizer.verify_face(
                voter_id, image, threshold=self.MIN_FACE_CONFIDENCE
            )
            
            if not face_match or face_confidence < self.MIN_FACE_CONFIDENCE:
                self._record_failed_attempt(voter_id, f'FACE_VERIFICATION_FAILED_{face_confidence:.2f}')
                return {
                    'success': False,
                    'error': 'FACE_VERIFICATION_FAILED',
                    'message': f'Face verification failed. Confidence: {face_confidence:.1%}, Required: {self.MIN_FACE_CONFIDENCE:.1%}',
                    'face_confidence': face_confidence,
                    'required_confidence': self.MIN_FACE_CONFIDENCE,
                    'verification_details': verification_info,
                    'suggestions': [
                        'Ensure you are the same person who registered',
                        'Use similar lighting conditions as during registration',
                        'Position yourself at the same distance from the camera',
                        'Remove any new obstructions (glasses, hat, etc.)'
                    ]
                }
            
            # SUCCESS: All security checks passed
            self._clear_failed_attempts(voter_id)
            processing_time = time.time() - start_time
            
            # Generate secure verification token
            verification_token = self._generate_verification_token(voter_id, face_confidence, liveness_score)
            
            logger.error(f"✅ PRACTICAL VERIFICATION PASSED: Voter {voter_id}")
            logger.error(f"   - Face Confidence: {face_confidence:.3f}")
            logger.error(f"   - Liveness Score: {liveness_score:.3f}")
            logger.error(f"   - Face Count: {face_count}")
            logger.error(f"   - Processing Time: {processing_time:.2f}s")
            
            return {
                'success': True,
                'message': 'Voter verification completed with practical security',
                'voter_verified': True,
                'verification_details': {
                    'face_confidence': face_confidence,
                    'liveness_score': liveness_score,
                    'face_count': face_count,
                    'security_level': 'PRACTICAL',
                    'verification_token': verification_token
                },
                'processing_time': processing_time
            }
            
        except Exception as e:
            logger.error(f"❌ CRITICAL VERIFICATION ERROR: {str(e)}")
            return {
                'success': False,
                'error': 'SYSTEM_ERROR',
                'message': 'Biometric verification system error'
            }
    
    # Helper methods (same as enhanced system but with practical thresholds)
    def _decode_and_validate_image(self, image_data: str) -> Optional[np.ndarray]:
        """Securely decode and validate base64 image data"""
        try:
            import base64
            
            # Remove data URL prefix if present
            if ',' in image_data:
                image_data = image_data.split(',', 1)[1]
            
            # Security: Validate base64 format
            if not image_data or len(image_data) < 100:
                return None
            
            # Decode image
            image_bytes = base64.b64decode(image_data)
            if len(image_bytes) == 0:
                return None
            
            # Convert to OpenCV image
            nparr = np.frombuffer(image_bytes, np.uint8)
            image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            # Validate image dimensions
            if image is None or image.shape[0] < 100 or image.shape[1] < 100:
                return None
            
            return image
            
        except Exception as e:
            logger.error(f"Image decode error: {str(e)}")
            return None
    
    def _check_registration_rate_limit(self, voter_id: str) -> bool:
        """Check registration rate limiting"""
        current_time = time.time()
        
        # Check if user is locked out
        if voter_id in self.security_lockouts and self.security_lockouts[voter_id] > current_time:
            return False
        
        # Check recent attempts
        recent_attempts = [t for t in self.failed_attempts[voter_id] if t > current_time - 3600]  # Last hour
        
        if len(recent_attempts) >= self.MAX_REGISTRATION_ATTEMPTS:
            self.security_lockouts[voter_id] = current_time + self.SECURITY_LOCKOUT_DURATION
            return False
        
        return True
    
    def _check_verification_rate_limit(self, voter_id: str) -> bool:
        """Check verification rate limiting"""
        current_time = time.time()
        
        # Check if user is locked out
        if voter_id in self.security_lockouts and self.security_lockouts[voter_id] > current_time:
            return False
        
        # Check recent attempts
        recent_attempts = [t for t in self.failed_attempts[voter_id] if t > current_time - 900]  # Last 15 minutes
        
        if len(recent_attempts) >= self.MAX_FACE_VERIFICATION_ATTEMPTS:
            self.security_lockouts[voter_id] = current_time + self.SECURITY_LOCKOUT_DURATION
            return False
        
        return True
    
    def _record_failed_attempt(self, voter_id: str, reason: str):
        """Record failed attempt for security tracking"""
        current_time = time.time()
        self.failed_attempts[voter_id].append(current_time)
        
        # Keep only recent attempts
        cutoff_time = current_time - 3600  # Keep last hour
        self.failed_attempts[voter_id] = [t for t in self.failed_attempts[voter_id] if t > cutoff_time]
        
        logger.warning(f"⚠️ PRACTICAL SECURITY: Failed attempt recorded for voter {voter_id}: {reason}")
    
    def _record_suspicious_activity(self, voter_id: str, activity: str):
        """Record suspicious activity for security analysis"""
        self.suspicious_activities.append({
            'timestamp': time.time(),
            'voter_id': voter_id,
            'activity': activity,
            'ip_address': 'unknown'  # Would be populated by web layer
        })
        
        logger.error(f"🚨 SUSPICIOUS ACTIVITY: Voter {voter_id} - {activity}")
    
    def _clear_failed_attempts(self, voter_id: str):
        """Clear failed attempts after successful operation"""
        if voter_id in self.failed_attempts:
            del self.failed_attempts[voter_id]
        if voter_id in self.security_lockouts:
            del self.security_lockouts[voter_id]
    
    def _save_secure_encoding(self, voter_id: str, encoding_result: Dict, image: np.ndarray) -> bool:
        """Save face encoding with additional security metadata"""
        try:
            # Add security metadata
            secure_encoding = {
                **encoding_result,
                'security_level': 'PRACTICAL',
                'registration_timestamp': time.time(),
                'image_hash': hashlib.sha256(image.tobytes()).hexdigest(),
                'security_version': '2.1_practical'
            }
            
            return self.face_recognizer.save_face_encoding(voter_id, secure_encoding)
        except Exception as e:
            logger.error(f"Error saving secure encoding: {str(e)}")
            return False
    
    def _generate_verification_token(self, voter_id: str, face_confidence: float, liveness_score: float) -> str:
        """Generate secure verification token"""
        try:
            token_data = {
                'voter_id': voter_id,
                'timestamp': time.time(),
                'confidence': face_confidence,
                'liveness': liveness_score,
                'security_level': 'PRACTICAL'
            }
            
            token_string = json.dumps(token_data, sort_keys=True)
            token_hash = hashlib.sha256(token_string.encode()).hexdigest()
            
            return token_hash[:32]  # Return first 32 characters
            
        except:
            return hashlib.sha256(f"{voter_id}_{time.time()}".encode()).hexdigest()[:32]
    
    def get_security_status(self) -> Dict[str, Any]:
        """Get current security system status"""
        return {
            'security_level': 'PRACTICAL',
            'active_lockouts': len(self.security_lockouts),
            'suspicious_activities': len(self.suspicious_activities),
            'thresholds': {
                'face_confidence': self.MIN_FACE_CONFIDENCE,
                'liveness_score': self.MIN_LIVENESS_SCORE,
                'quality_score': self.MIN_QUALITY_SCORE,
                'max_faces': self.MAX_ALLOWED_FACES
            },
            'system_status': 'OPERATIONAL',
            'timestamp': datetime.now().isoformat(),
            'user_friendly': True,
            'mirror_support': self.ALLOW_MIRROR_FACES
        }

class SecurityError(Exception):
    """Custom exception for security violations"""
    pass

# Global instance
practical_security = None

def get_practical_security() -> PracticalBiometricSecurity:
    """Get or create practical security instance"""
    global practical_security
    if practical_security is None:
        practical_security = PracticalBiometricSecurity()
    return practical_security

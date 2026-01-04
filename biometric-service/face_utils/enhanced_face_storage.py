"""
Enhanced Face Data Storage System
- Real-time MongoDB integration
- Optimized face encoding storage
- Multi-face handling
- Admin registration tracking
- Voter authentication logging
"""

import numpy as np
import pymongo
from pymongo import MongoClient
import gridfs
from datetime import datetime, timezone, timedelta
import logging
import json
import base64
import cv2
from bson import ObjectId
from typing import Dict, List, Optional, Tuple
import hashlib
import threading
from concurrent.futures import ThreadPoolExecutor
import time

logger = logging.getLogger(__name__)

class EnhancedFaceStorage:
    """Enhanced face storage system with MongoDB and real-time capabilities"""
    
    def __init__(self, mongodb_uri="mongodb://localhost:27017", db_name="securevoter_biometric"):
        self.client = MongoClient(mongodb_uri)
        self.db = self.client[db_name]
        
        # Collections for different data types
        self.voters_collection = self.db.voters_biometric
        self.face_encodings = self.db.face_encodings
        self.registration_logs = self.db.registration_logs
        self.verification_logs = self.db.verification_logs
        self.quality_metrics = self.db.quality_metrics
        self.admin_actions = self.db.admin_actions
        
        # GridFS for large binary data (face images, thumbnails)
        self.fs = gridfs.GridFS(self.db)
        
        # Thread pool for async operations
        self.executor = ThreadPoolExecutor(max_workers=4)
        
        # Cache for frequently accessed data
        self.encoding_cache = {}
        self.cache_lock = threading.Lock()
        
        # Initialize indexes for performance
        self._create_indexes()
        
        logger.info("Enhanced Face Storage initialized with MongoDB")
    
    def _create_indexes(self):
        """Create database indexes for optimal performance"""
        try:
            # Primary indexes
            self.face_encodings.create_index("voter_id", unique=True)
            self.voters_collection.create_index("voter_id", unique=True)
            self.registration_logs.create_index([("voter_id", 1), ("timestamp", -1)])
            self.verification_logs.create_index([("voter_id", 1), ("timestamp", -1)])
            self.quality_metrics.create_index([("voter_id", 1), ("created_at", -1)])
            self.admin_actions.create_index([("admin_id", 1), ("timestamp", -1)])
            
            # Compound indexes for complex queries
            self.verification_logs.create_index([("voter_id", 1), ("success", 1), ("timestamp", -1)])
            self.face_encodings.create_index([("status", 1), ("last_updated", -1)])
            
            logger.info("Database indexes created successfully")
        except Exception as e:
            logger.error(f"Error creating indexes: {str(e)}")
    
    def save_voter_face_encoding(self, voter_id: str, encoding_data: Dict, 
                                admin_id: str = None, additional_info: Dict = None) -> bool:
        """Save voter face encoding with comprehensive metadata"""
        try:
            # Validate encoding data
            if not encoding_data or 'embedding' not in encoding_data:
                logger.error(f"Invalid encoding data for voter {voter_id}")
                return False
            
            # Prepare embedding for storage (convert numpy array to list)
            embedding = encoding_data['embedding']
            if isinstance(embedding, np.ndarray):
                embedding = embedding.tolist()
            
            # Create comprehensive face data document
            face_document = {
                'voter_id': voter_id,
                'embedding': embedding,
                'bbox': encoding_data.get('bbox', []).tolist() if hasattr(encoding_data.get('bbox', []), 'tolist') else encoding_data.get('bbox', []),
                'keypoints': encoding_data.get('kps', []).tolist() if hasattr(encoding_data.get('kps', []), 'tolist') else encoding_data.get('kps', []),
                'quality_metrics': {
                    'score': encoding_data.get('quality_score', 0.0),
                    'sharpness': encoding_data.get('sharpness', 0.0),
                    'brightness': encoding_data.get('brightness', 0.0),
                    'contrast': encoding_data.get('contrast', 0.0),
                    'face_size_ratio': encoding_data.get('face_ratio', 0.0),
                    'positioning_score': encoding_data.get('positioning_score', 0.0)
                },
                'registration_info': {
                    'registered_by_admin': admin_id,
                    'registration_timestamp': datetime.now(timezone.utc),
                    'registration_method': 'admin_portal',
                    'device_info': additional_info.get('device_info', {}) if additional_info else {},
                    'session_id': additional_info.get('session_id') if additional_info else None
                },
                'model_info': {
                    'model_type': 'insightface_arcface',
                    'model_version': '1.0',
                    'embedding_dimensions': len(embedding),
                    'normalization': 'l2_normalized'
                },
                'status': 'active',
                'version': 1,
                'created_at': datetime.now(timezone.utc),
                'last_updated': datetime.now(timezone.utc),
                'access_count': 0,
                'last_accessed': None,
                'verification_history_summary': {
                    'total_attempts': 0,
                    'successful_verifications': 0,
                    'failed_verifications': 0,
                    'last_verification': None
                }
            }
            
            # Use upsert to handle updates
            result = self.face_encodings.replace_one(
                {'voter_id': voter_id}, 
                face_document, 
                upsert=True
            )
            
            # Update cache
            with self.cache_lock:
                self.encoding_cache[voter_id] = face_document
            
            # Log admin action
            if admin_id:
                self._log_admin_action(
                    admin_id=admin_id,
                    action='face_registration',
                    target_voter_id=voter_id,
                    details={
                        'quality_score': encoding_data.get('quality_score', 0.0),
                        'registration_successful': True,
                        'document_id': str(result.upserted_id) if result.upserted_id else 'updated'
                    }
                )
            
            # Log registration event
            self._log_registration_event(
                voter_id=voter_id,
                admin_id=admin_id,
                encoding_data=encoding_data,
                success=True
            )
            
            logger.info(f"Face encoding saved successfully for voter {voter_id}")
            return True
            
        except Exception as e:
            logger.error(f"Error saving face encoding for voter {voter_id}: {str(e)}")
            
            # Log failed registration
            if admin_id:
                self._log_admin_action(
                    admin_id=admin_id,
                    action='face_registration',
                    target_voter_id=voter_id,
                    details={'error': str(e), 'registration_successful': False}
                )
            
            return False
    
    def load_voter_face_encoding(self, voter_id: str) -> Optional[Dict]:
        """Load voter face encoding with caching and access tracking"""
        try:
            # Check cache first
            with self.cache_lock:
                if voter_id in self.encoding_cache:
                    cached_data = self.encoding_cache[voter_id]
                    # Check if cache is still fresh (less than 10 minutes old)
                    if (datetime.now(timezone.utc) - cached_data.get('last_updated', datetime.min.replace(tzinfo=timezone.utc))).seconds < 600:
                        logger.debug(f"Returning cached encoding for voter {voter_id}")
                        return cached_data
            
            # Load from database
            face_doc = self.face_encodings.find_one({'voter_id': voter_id, 'status': 'active'})
            
            if not face_doc:
                logger.warning(f"No face encoding found for voter {voter_id}")
                return None
            
            # Convert embedding back to numpy array
            embedding = np.array(face_doc['embedding'])
            face_doc['embedding'] = embedding
            
            # Update access tracking
            self.face_encodings.update_one(
                {'voter_id': voter_id},
                {
                    '$inc': {'access_count': 1},
                    '$set': {'last_accessed': datetime.now(timezone.utc)}
                }
            )
            
            # Update cache
            with self.cache_lock:
                self.encoding_cache[voter_id] = face_doc
            
            logger.info(f"Face encoding loaded for voter {voter_id}")
            return face_doc
            
        except Exception as e:
            logger.error(f"Error loading face encoding for voter {voter_id}: {str(e)}")
            return None
    
    def verify_voter_face(self, voter_id: str, current_embedding: np.ndarray, 
                         threshold: float = 0.7, session_info: Dict = None) -> Tuple[bool, float, Dict]:
        """Enhanced face verification with logging and analytics"""
        try:
            # Load stored encoding
            stored_data = self.load_voter_face_encoding(voter_id)
            if not stored_data:
                result_info = {'error': 'No stored encoding found for this voter'}
                self._log_verification_attempt(voter_id, False, 0.0, result_info, session_info)
                return False, 0.0, result_info
            
            stored_embedding = stored_data['embedding']
            
            # Multiple similarity calculations
            from sklearn.metrics.pairwise import cosine_similarity
            
            # Reshape embeddings for sklearn
            stored_reshaped = stored_embedding.reshape(1, -1)
            current_reshaped = current_embedding.reshape(1, -1)
            
            # Cosine similarity (primary metric)
            cosine_sim = cosine_similarity(stored_reshaped, current_reshaped)[0][0]
            
            # Euclidean distance (secondary validation)
            euclidean_dist = np.linalg.norm(stored_embedding - current_embedding)
            euclidean_sim = 1.0 / (1.0 + euclidean_dist)
            
            # Dot product similarity
            dot_sim = np.dot(stored_embedding, current_embedding)
            
            # Combined confidence with weighted average
            combined_confidence = (
                cosine_sim * 0.5 +      # Primary weight
                euclidean_sim * 0.3 +   # Secondary weight  
                dot_sim * 0.2           # Tertiary weight
            )
            
            # Enhanced matching decision
            is_match = (
                cosine_sim >= threshold and
                euclidean_sim >= 0.5 and
                combined_confidence >= 0.65
            )
            
            # Prepare detailed result info
            result_info = {
                'cosine_similarity': cosine_sim,
                'euclidean_similarity': euclidean_sim,
                'dot_similarity': dot_sim,
                'combined_confidence': combined_confidence,
                'threshold': threshold,
                'match_decision': is_match,
                'stored_quality': stored_data.get('quality_metrics', {}),
                'verification_timestamp': datetime.now(timezone.utc).isoformat(),
                'access_count': stored_data.get('access_count', 0)
            }
            
            # Update verification history in face encoding document
            self.face_encodings.update_one(
                {'voter_id': voter_id},
                {
                    '$inc': {
                        'verification_history_summary.total_attempts': 1,
                        f'verification_history_summary.{"successful_verifications" if is_match else "failed_verifications"}': 1
                    },
                    '$set': {
                        'verification_history_summary.last_verification': datetime.now(timezone.utc)
                    }
                }
            )
            
            # Log verification attempt
            self._log_verification_attempt(voter_id, is_match, combined_confidence, result_info, session_info)
            
            logger.info(f"Face verification for {voter_id}: Match={is_match}, Confidence={combined_confidence:.3f}")
            return is_match, combined_confidence, result_info
            
        except Exception as e:
            error_msg = f"Error in face verification: {str(e)}"
            logger.error(error_msg)
            result_info = {'error': error_msg}
            self._log_verification_attempt(voter_id, False, 0.0, result_info, session_info)
            return False, 0.0, result_info
    
    def get_voter_biometric_stats(self, voter_id: str) -> Dict:
        """Get comprehensive biometric statistics for a voter"""
        try:
            # Get face encoding info
            face_data = self.load_voter_face_encoding(voter_id)
            if not face_data:
                return {'error': 'No biometric data found for voter'}
            
            # Get verification history
            verification_history = list(self.verification_logs.find(
                {'voter_id': voter_id}
            ).sort('timestamp', -1).limit(20))
            
            # Get registration history
            registration_history = list(self.registration_logs.find(
                {'voter_id': voter_id}
            ).sort('timestamp', -1).limit(5))
            
            # Calculate statistics
            total_verifications = len(verification_history)
            successful_verifications = sum(1 for v in verification_history if v.get('success', False))
            
            recent_verifications = [v for v in verification_history 
                                  if (datetime.now(timezone.utc) - v.get('timestamp', datetime.min.replace(tzinfo=timezone.utc))).days <= 30]
            
            return {
                'voter_id': voter_id,
                'registration_info': {
                    'registered_at': face_data.get('created_at'),
                    'registered_by': face_data.get('registration_info', {}).get('registered_by_admin'),
                    'registration_quality': face_data.get('quality_metrics', {}),
                    'total_registrations': len(registration_history)
                },
                'verification_stats': {
                    'total_attempts': total_verifications,
                    'successful_attempts': successful_verifications,
                    'success_rate': (successful_verifications / total_verifications * 100) if total_verifications > 0 else 0,
                    'recent_attempts_30_days': len(recent_verifications),
                    'last_verification': verification_history[0].get('timestamp') if verification_history else None,
                    'average_confidence': np.mean([v.get('confidence', 0) for v in verification_history]) if verification_history else 0
                },
                'quality_info': face_data.get('quality_metrics', {}),
                'access_info': {
                    'total_accesses': face_data.get('access_count', 0),
                    'last_accessed': face_data.get('last_accessed'),
                    'status': face_data.get('status', 'unknown')
                },
                'model_info': face_data.get('model_info', {})
            }
            
        except Exception as e:
            logger.error(f"Error getting biometric stats for voter {voter_id}: {str(e)}")
            return {'error': str(e)}
    
    def get_admin_registration_summary(self, admin_id: str, days: int = 30) -> Dict:
        """Get summary of registrations performed by admin"""
        try:
            cutoff_date = datetime.now(timezone.utc) - timedelta(days=days)
            
            # Get admin actions
            admin_actions = list(self.admin_actions.find({
                'admin_id': admin_id,
                'action': 'face_registration',
                'timestamp': {'$gte': cutoff_date}
            }))
            
            successful_registrations = [a for a in admin_actions 
                                      if a.get('details', {}).get('registration_successful', False)]
            
            # Get quality statistics
            quality_scores = [a.get('details', {}).get('quality_score', 0) 
                            for a in successful_registrations 
                            if a.get('details', {}).get('quality_score') is not None]
            
            return {
                'admin_id': admin_id,
                'period_days': days,
                'total_attempts': len(admin_actions),
                'successful_registrations': len(successful_registrations),
                'success_rate': (len(successful_registrations) / len(admin_actions) * 100) if admin_actions else 0,
                'average_quality_score': np.mean(quality_scores) if quality_scores else 0,
                'registrations_by_day': self._group_by_day(successful_registrations),
                'recent_registrations': [
                    {
                        'voter_id': a.get('target_voter_id'),
                        'timestamp': a.get('timestamp'),
                        'quality_score': a.get('details', {}).get('quality_score', 0)
                    }
                    for a in successful_registrations[-10:]  # Last 10
                ]
            }
            
        except Exception as e:
            logger.error(f"Error getting admin summary for {admin_id}: {str(e)}")
            return {'error': str(e)}
    
    def _log_admin_action(self, admin_id: str, action: str, target_voter_id: str = None, details: Dict = None):
        """Log admin actions for audit trail"""
        try:
            action_doc = {
                'admin_id': admin_id,
                'action': action,
                'target_voter_id': target_voter_id,
                'details': details or {},
                'timestamp': datetime.now(timezone.utc),
                'session_id': details.get('session_id') if details else None
            }
            
            self.admin_actions.insert_one(action_doc)
            
        except Exception as e:
            logger.error(f"Error logging admin action: {str(e)}")
    
    def _log_registration_event(self, voter_id: str, admin_id: str = None, 
                               encoding_data: Dict = None, success: bool = True):
        """Log registration events"""
        try:
            registration_doc = {
                'voter_id': voter_id,
                'admin_id': admin_id,
                'success': success,
                'timestamp': datetime.now(timezone.utc),
                'quality_metrics': {
                    'score': encoding_data.get('quality_score', 0.0) if encoding_data else 0.0,
                    'sharpness': encoding_data.get('sharpness', 0.0) if encoding_data else 0.0,
                    'face_ratio': encoding_data.get('face_ratio', 0.0) if encoding_data else 0.0
                } if encoding_data else {},
                'method': 'admin_registration',
                'device_info': encoding_data.get('device_info', {}) if encoding_data else {}
            }
            
            self.registration_logs.insert_one(registration_doc)
            
        except Exception as e:
            logger.error(f"Error logging registration event: {str(e)}")
    
    def _log_verification_attempt(self, voter_id: str, success: bool, confidence: float, 
                                 result_info: Dict, session_info: Dict = None):
        """Log verification attempts"""
        try:
            verification_doc = {
                'voter_id': voter_id,
                'success': success,
                'confidence': confidence,
                'timestamp': datetime.now(timezone.utc),
                'result_details': result_info,
                'session_info': session_info or {},
                'ip_address': session_info.get('ip_address') if session_info else None,
                'user_agent': session_info.get('user_agent') if session_info else None,
                'device_fingerprint': session_info.get('device_fingerprint') if session_info else None
            }
            
            self.verification_logs.insert_one(verification_doc)
            
        except Exception as e:
            logger.error(f"Error logging verification attempt: {str(e)}")
    
    def _group_by_day(self, records: List[Dict]) -> Dict:
        """Group records by day for statistics"""
        from collections import defaultdict
        daily_counts = defaultdict(int)
        
        for record in records:
            timestamp = record.get('timestamp')
            if timestamp:
                day_key = timestamp.strftime('%Y-%m-%d')
                daily_counts[day_key] += 1
        
        return dict(daily_counts)
    
    def get_system_health_metrics(self) -> Dict:
        """Get overall system health metrics"""
        try:
            # Get collection stats
            total_encodings = self.face_encodings.count_documents({'status': 'active'})
            total_verifications_today = self.verification_logs.count_documents({
                'timestamp': {'$gte': datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)}
            })
            
            # Get quality distribution
            quality_pipeline = [
                {'$match': {'status': 'active'}},
                {'$group': {
                    '_id': None,
                    'avg_quality': {'$avg': '$quality_metrics.score'},
                    'min_quality': {'$min': '$quality_metrics.score'},
                    'max_quality': {'$max': '$quality_metrics.score'}
                }}
            ]
            
            quality_stats = list(self.face_encodings.aggregate(quality_pipeline))
            quality_info = quality_stats[0] if quality_stats else {}
            
            return {
                'database_status': 'healthy',
                'total_registered_voters': total_encodings,
                'verifications_today': total_verifications_today,
                'quality_metrics': {
                    'average_quality': quality_info.get('avg_quality', 0),
                    'min_quality': quality_info.get('min_quality', 0),
                    'max_quality': quality_info.get('max_quality', 0)
                },
                'cache_status': {
                    'cached_encodings': len(self.encoding_cache),
                    'cache_hit_potential': '90%+'
                },
                'last_updated': datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Error getting system health metrics: {str(e)}")
            return {'database_status': 'error', 'error': str(e)}
    
    def cleanup_old_logs(self, days_to_keep: int = 90):
        """Cleanup old verification and registration logs"""
        try:
            cutoff_date = datetime.now(timezone.utc) - timedelta(days=days_to_keep)
            
            # Clean old verification logs
            verification_result = self.verification_logs.delete_many({
                'timestamp': {'$lt': cutoff_date}
            })
            
            # Clean old registration logs (keep more of these)
            registration_cutoff = datetime.now(timezone.utc) - timedelta(days=days_to_keep * 2)
            registration_result = self.registration_logs.delete_many({
                'timestamp': {'$lt': registration_cutoff}
            })
            
            logger.info(f"Cleaned up {verification_result.deleted_count} old verification logs and {registration_result.deleted_count} registration logs")
            
            return {
                'verification_logs_deleted': verification_result.deleted_count,
                'registration_logs_deleted': registration_result.deleted_count
            }
            
        except Exception as e:
            logger.error(f"Error during cleanup: {str(e)}")
            return {'error': str(e)}

#!/usr/bin/env python3
"""
Check if face encodings are unique across different voters
"""

import os
import pickle
import numpy as np
from pathlib import Path

def check_face_encodings():
    encodings_dir = Path("/Users/vedanthgowda/SecureVoter copy/face_encodings")
    
    print("🔍 Checking face encodings for uniqueness...\n")
    
    if not encodings_dir.exists():
        print("❌ Face encodings directory not found!")
        return
    
    # Load all face encodings
    encodings = {}
    for pkl_file in encodings_dir.glob("*.pkl"):
        voter_id = pkl_file.stem
        try:
            with open(pkl_file, 'rb') as f:
                data = pickle.load(f)
                if 'embedding' in data:
                    encodings[voter_id] = data['embedding']
                    print(f"✅ Loaded encoding for voter {voter_id[:8]}... (shape: {data['embedding'].shape})")
                else:
                    print(f"❌ No embedding found for voter {voter_id[:8]}...")
        except Exception as e:
            print(f"❌ Error loading {voter_id[:8]}...: {e}")
    
    print(f"\n📊 Loaded {len(encodings)} face encodings")
    
    if len(encodings) < 2:
        print("⚠️ Need at least 2 encodings to compare")
        return
    
    # Compare encodings for similarity
    voter_ids = list(encodings.keys())
    print("\n🔍 Comparing face encodings...")
    
    for i, voter1 in enumerate(voter_ids):
        for j, voter2 in enumerate(voter_ids[i+1:], i+1):
            emb1 = encodings[voter1]
            emb2 = encodings[voter2]
            
            # Calculate cosine similarity
            dot_product = np.dot(emb1, emb2)
            norm1 = np.linalg.norm(emb1)
            norm2 = np.linalg.norm(emb2)
            
            if norm1 == 0 or norm2 == 0:
                similarity = 0.0
            else:
                similarity = dot_product / (norm1 * norm2)
            
            print(f"Similarity between {voter1[:8]}... and {voter2[:8]}...: {similarity:.3f}")
            
            if similarity > 0.8:
                print(f"⚠️ HIGH SIMILARITY DETECTED! These might be the same person or corrupted data")
            elif similarity > 0.6:
                print(f"⚠️ Moderate similarity - might cause false matches")
    
    # Check if any encodings are identical
    print("\n🔍 Checking for identical encodings...")
    for i, voter1 in enumerate(voter_ids):
        for j, voter2 in enumerate(voter_ids[i+1:], i+1):
            if np.array_equal(encodings[voter1], encodings[voter2]):
                print(f"❌ IDENTICAL ENCODINGS: {voter1[:8]}... and {voter2[:8]}...")
    
    # Check encoding statistics
    print("\n📊 Encoding statistics:")
    for voter_id, embedding in encodings.items():
        mean_val = np.mean(embedding)
        std_val = np.std(embedding)
        norm_val = np.linalg.norm(embedding)
        print(f"{voter_id[:8]}...: mean={mean_val:.3f}, std={std_val:.3f}, norm={norm_val:.3f}")

if __name__ == "__main__":
    check_face_encodings()

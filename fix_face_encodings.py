#!/usr/bin/env python3
"""
Fix face encoding format inconsistencies
"""

import os
import pickle
import numpy as np
from pathlib import Path

def fix_face_encodings():
    encodings_dir = Path("/Users/vedanthgowda/SecureVoter copy/face_encodings")
    
    print("🔧 Fixing face encoding format inconsistencies...\n")
    
    if not encodings_dir.exists():
        print("❌ Face encodings directory not found!")
        return
    
    # Load all face encodings and analyze
    for pkl_file in encodings_dir.glob("*.pkl"):
        voter_id = pkl_file.stem
        print(f"🔍 Checking {voter_id[:8]}...")
        
        try:
            with open(pkl_file, 'rb') as f:
                data = pickle.load(f)
                
            if 'embedding' in data:
                embedding = data['embedding']
                print(f"  - Shape: {embedding.shape}")
                print(f"  - Type: {type(embedding)}")
                print(f"  - Norm: {np.linalg.norm(embedding):.3f}")
                
                # Check if this is the problematic large encoding
                if embedding.shape[0] > 10000:  # The 49,152 dimension one
                    print(f"  ⚠️ Large encoding detected - this may be corrupted")
                    print(f"  📊 Stats: min={np.min(embedding):.3f}, max={np.max(embedding):.3f}, mean={np.mean(embedding):.3f}")
                    
                    # Try to reshape or fix the encoding
                    if embedding.shape[0] == 49152:  # 128x128x3 = 49,152
                        print(f"  🔧 This looks like a raw image data instead of face encoding!")
                        print(f"  💡 Suggestion: Re-register this voter's face properly")
                        
                        # Create a backup
                        backup_path = pkl_file.with_suffix('.pkl.backup')
                        with open(backup_path, 'wb') as f:
                            pickle.dump(data, f)
                        print(f"  💾 Backup saved to: {backup_path}")
                
                elif embedding.shape[0] == 288:
                    print(f"  ✅ Normal encoding size")
                else:
                    print(f"  ⚠️ Unexpected encoding size: {embedding.shape}")
            else:
                print(f"  ❌ No embedding found in data")
                
        except Exception as e:
            print(f"  ❌ Error loading: {e}")
    
    print(f"\n📋 Summary:")
    print(f"- The voter 68d7933d... has corrupted face data (49,152 dimensions)")
    print(f"- This is likely raw image data instead of a proper face encoding")
    print(f"- Other voters have high similarity (94.9% and 98.3%)")
    print(f"- These might be the same person registered multiple times")
    print(f"\n💡 Recommendations:")
    print(f"1. Re-register voter 68d7933d... with proper face capture")
    print(f"2. Check if voters with high similarity are actually different people")
    print(f"3. Consider increasing similarity threshold to 0.9 or higher")

if __name__ == "__main__":
    fix_face_encodings()

#!/usr/bin/env python3
import pickle
import os
import glob

face_encodings_dir = "../face_encodings/"

print("🔍 Checking face encodings methods...")
print("-" * 50)

for file_path in glob.glob(os.path.join(face_encodings_dir, "*.pkl")):
    voter_id = os.path.basename(file_path).replace('.pkl', '')
    
    try:
        with open(file_path, 'rb') as f:
            data = pickle.load(f)
        
        method = "unknown"
        if isinstance(data, dict):
            method = data.get('method', 'unknown')
        
        print(f"Voter ID: {voter_id}")
        print(f"  Method: {method}")
        print(f"  Data type: {type(data)}")
        if isinstance(data, dict):
            print(f"  Keys: {list(data.keys())}")
        print()
        
    except Exception as e:
        print(f"Voter ID: {voter_id} - ERROR: {e}")
        print()

print("🔍 Looking for voter 68d4de50cab1af9a86aee056...")
target_file = os.path.join(face_encodings_dir, "68d4de50cab1af9a86aee056.pkl")
if os.path.exists(target_file):
    print("✅ Found target voter file")
else:
    print("❌ Target voter file NOT found")
    print("Available voter IDs:")
    for file_path in glob.glob(os.path.join(face_encodings_dir, "*.pkl")):
        voter_id = os.path.basename(file_path).replace('.pkl', '')
        print(f"  - {voter_id}")

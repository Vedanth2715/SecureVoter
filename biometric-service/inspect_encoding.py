#!/usr/bin/env python3
import pickle
import numpy as np

encoding_file = "/Users/vedanthgowda/SecureVoter copy/face_encodings/68d508c7fab02430df5d6de8.pkl"

try:
    with open(encoding_file, 'rb') as f:
        data = pickle.load(f)
    
    print("Stored encoding data structure:")
    print(f"Keys: {list(data.keys())}")
    
    if 'embedding' in data:
        embedding = data['embedding']
        print(f"Embedding type: {type(embedding)}")
        print(f"Embedding shape: {np.array(embedding).shape}")
        print(f"Embedding dimensions: {len(np.array(embedding).flatten())}")
        print(f"Sample values (first 5): {np.array(embedding).flatten()[:5]}")
    
    for key, value in data.items():
        if key != 'embedding':
            print(f"{key}: {value}")
            
except Exception as e:
    print(f"Error loading encoding: {e}")

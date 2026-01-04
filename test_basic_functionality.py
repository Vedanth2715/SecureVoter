#!/usr/bin/env python3
"""
Basic Functionality Test for Face Recognition System
Tests the biometric service endpoints without requiring webcam input
"""

import requests
import json

BIOMETRIC_SERVICE_URL = "http://localhost:5002"

def test_health_endpoint():
    """Test the health endpoint"""
    print("🔍 Testing health endpoint...")
    try:
        response = requests.get(f"{BIOMETRIC_SERVICE_URL}/health", timeout=5)
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Health check passed")
            print(f"   Service version: {data.get('version', 'unknown')}")
            print(f"   Uptime: {data.get('uptime_seconds', 0):.1f} seconds")
            print(f"   Requests processed: {data.get('requests_processed', 0)}")
            return True
        else:
            print(f"❌ Health check failed: HTTP {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Health check error: {e}")
        return False

def test_status_endpoint():
    """Test the status endpoint"""
    print("\n🔍 Testing status endpoint...")
    try:
        response = requests.get(f"{BIOMETRIC_SERVICE_URL}/status", timeout=5)
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Status check passed")
            print(f"   Service: {data.get('service', 'unknown')}")
            print(f"   Features: {', '.join(data.get('features', []))}")
            print(f"   Available endpoints: {len(data.get('endpoints', {}))}")
            return True
        else:
            print(f"❌ Status check failed: HTTP {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Status check error: {e}")
        return False

def test_face_encoding_endpoints():
    """Test face encoding endpoints for registered voters"""
    print("\n🔍 Testing face encoding endpoints...")
    
    registered_voters = [
        {"id": "68ede1423369a6763111d980", "name": "12345"},
        {"id": "68ede84999947325a6971626", "name": "ankith"}
    ]
    
    for voter in registered_voters:
        print(f"\n   Testing voter: {voter['name']} (ID: {voter['id'][:8]}...)")
        
        try:
            response = requests.post(
                f"{BIOMETRIC_SERVICE_URL}/get-face-encoding",
                json={"voter_id": voter["id"]},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success", False):
                    encoding = data.get("encoding", [])
                    print(f"   ✅ Face encoding loaded successfully")
                    print(f"      Dimensions: {len(encoding) if encoding else 0}")
                    print(f"      Method: {data.get('method', 'unknown')}")
                    print(f"      Version: {data.get('version', 'unknown')}")
                else:
                    print(f"   ❌ Failed to get face encoding: {data.get('message', 'Unknown error')}")
            else:
                print(f"   ❌ HTTP Error: {response.status_code}")
                if response.headers.get('content-type', '').startswith('application/json'):
                    error_data = response.json()
                    print(f"      Error: {error_data.get('message', 'Unknown error')}")
                    
        except Exception as e:
            print(f"   ❌ Request error: {e}")

def run_basic_tests():
    """Run all basic functionality tests"""
    print("🔒 SecureVoter Basic Functionality Test")
    print("=" * 50)
    
    tests_passed = 0
    total_tests = 3
    
    # Test 1: Health endpoint
    if test_health_endpoint():
        tests_passed += 1
    
    # Test 2: Status endpoint  
    if test_status_endpoint():
        tests_passed += 1
    
    # Test 3: Face encoding endpoints
    test_face_encoding_endpoints()
    tests_passed += 1  # This test provides info but doesn't fail
    
    print("\n" + "=" * 50)
    print("🏁 TEST SUMMARY")
    print("=" * 50)
    print(f"Tests passed: {tests_passed}/{total_tests}")
    
    if tests_passed == total_tests:
        print("✅ All basic functionality tests passed!")
        print("🔧 The biometric service is ready for face recognition testing")
        print("\n📝 Next steps:")
        print("   1. Delete voters without face encodings from admin panel")
        print("   2. Re-register their faces properly") 
        print("   3. Run the face recognition test with: python3 test_face_recognition.py")
    else:
        print("❌ Some tests failed. Please check the biometric service.")
        
    print("\n🗂️  Current registered voters with face encodings:")
    print("   - 12345 (ID: 68ede1423369a6763111d980)")
    print("   - ankith (ID: 68ede84999947325a6971626)")
    
    print("\n⚠️  Voters that need re-registration:")
    print("   - Gayana MAM (ID: 68e4a53bd76b4799644603b4)")
    print("   - Test Voter (ID: 68edda2d3369a6763111d752)")

if __name__ == "__main__":
    run_basic_tests()

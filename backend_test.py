#!/usr/bin/env python3

import requests
import sys
import json
import base64
import io
from datetime import datetime
from PIL import Image

class SMCMSAPITester:
    def __init__(self, base_url="https://city-support.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tokens = {}  # Store tokens for different users
        self.users = {}   # Store user data
        self.complaints = []  # Store created complaints
        self.tests_run = 0
        self.tests_passed = 0

    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None, headers=None, form_data=False):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {}
        
        if not form_data and not files:
            test_headers['Content-Type'] = 'application/json'
        
        if headers:
            test_headers.update(headers)
        
        self.tests_run += 1
        self.log(f"🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                if files or form_data:
                    # For multipart/form-data, don't set Content-Type
                    response = requests.post(url, data=data, files=files, headers=test_headers)
                else:
                    response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PATCH':
                response = requests.patch(url, json=data, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                self.log(f"✅ {name} - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                self.log(f"❌ {name} - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    self.log(f"   Error: {error_detail}")
                except:
                    self.log(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            self.log(f"❌ {name} - Error: {str(e)}")
            return False, {}

    def create_test_image(self):
        """Create a simple test image in base64 format"""
        # Create a simple 100x100 test image with some visual features
        img = Image.new('RGB', (100, 100), color='white')
        
        # Add some visual features (colored rectangles)
        pixels = img.load()
        for i in range(20, 80):
            for j in range(20, 40):
                pixels[i, j] = (255, 0, 0)  # Red rectangle
        for i in range(20, 40):
            for j in range(60, 80):
                pixels[i, j] = (0, 255, 0)  # Green rectangle
        for i in range(60, 80):
            for j in range(60, 80):
                pixels[i, j] = (0, 0, 255)  # Blue rectangle
        
        # Convert to bytes
        img_buffer = io.BytesIO()
        img.save(img_buffer, format='JPEG')
        img_buffer.seek(0)
        
        return img_buffer

    def test_user_registration(self):
        """Test user registration for all roles"""
        roles = ['citizen', 'admin', 'department']
        
        for role in roles:
            user_data = {
                "email": f"test_{role}@example.com",
                "password": "TestPass123!",
                "name": f"Test {role.title()}",
                "role": role
            }
            
            success, response = self.run_test(
                f"Register {role}",
                "POST",
                "auth/register",
                200,
                data=user_data
            )
            
            if success and 'token' in response:
                self.tokens[role] = response['token']
                self.users[role] = response['user']
                self.log(f"   ✓ {role} registered with ID: {response['user']['id']}")
            else:
                self.log(f"   ✗ Failed to register {role}")
                return False
        
        return True

    def test_user_login(self):
        """Test user login"""
        for role in ['citizen', 'admin', 'department']:
            login_data = {
                "email": f"test_{role}@example.com",
                "password": "TestPass123!"
            }
            
            success, response = self.run_test(
                f"Login {role}",
                "POST",
                "auth/login",
                200,
                data=login_data
            )
            
            if success and 'token' in response:
                # Update token (in case it's different)
                self.tokens[role] = response['token']
                self.log(f"   ✓ {role} logged in successfully")
            else:
                return False
        
        return True

    def test_auth_me(self):
        """Test /auth/me endpoint"""
        for role in ['citizen', 'admin', 'department']:
            headers = {'Authorization': f'Bearer {self.tokens[role]}'}
            
            success, response = self.run_test(
                f"Get {role} profile",
                "GET",
                "auth/me",
                200,
                headers=headers
            )
            
            if not success:
                return False
        
        return True

    def test_complaint_creation(self):
        """Test complaint creation with image"""
        if 'citizen' not in self.tokens:
            self.log("❌ No citizen token available for complaint creation")
            return False
        
        # Test without image first
        form_data = {
            'title': 'Test Road Pothole',
            'description': 'There is a large pothole on Main Street causing damage to vehicles. The hole is approximately 2 feet wide and 6 inches deep.'
        }
        
        headers = {'Authorization': f'Bearer {self.tokens["citizen"]}'}
        
        success, response = self.run_test(
            "Create complaint (no image)",
            "POST",
            "complaints/create",
            200,
            data=form_data,
            headers=headers,
            form_data=True
        )
        
        if success and 'id' in response:
            self.complaints.append(response)
            self.log(f"   ✓ Complaint created with ID: {response['id']}")
            self.log(f"   ✓ AI classified as: {response.get('department', 'Unknown')} department")
        else:
            return False
        
        # Test with image
        test_image = self.create_test_image()
        
        form_data_with_image = {
            'title': 'Broken Streetlight with Photo',
            'description': 'The streetlight on Oak Avenue is not working. This creates a safety hazard for pedestrians at night.'
        }
        
        files = {'image': ('test_streetlight.jpg', test_image, 'image/jpeg')}
        
        success, response = self.run_test(
            "Create complaint (with image)",
            "POST",
            "complaints/create",
            200,
            data=form_data_with_image,
            files=files,
            headers=headers,
            form_data=True
        )
        
        if success and 'id' in response:
            self.complaints.append(response)
            self.log(f"   ✓ Complaint with image created with ID: {response['id']}")
            self.log(f"   ✓ AI classified as: {response.get('department', 'Unknown')} department")
            if response.get('image_id'):
                self.log(f"   ✓ Image stored with ID: {response['image_id']}")
        else:
            return False
        
        return True

    def test_complaint_retrieval(self):
        """Test complaint retrieval endpoints"""
        if not self.complaints:
            self.log("❌ No complaints available for testing retrieval")
            return False
        
        # Test citizen viewing their complaints
        headers = {'Authorization': f'Bearer {self.tokens["citizen"]}'}
        
        success, response = self.run_test(
            "Get citizen complaints",
            "GET",
            "complaints/mine",
            200,
            headers=headers
        )
        
        if success and isinstance(response, list):
            self.log(f"   ✓ Retrieved {len(response)} complaints for citizen")
        else:
            return False
        
        # Test admin viewing all complaints
        headers = {'Authorization': f'Bearer {self.tokens["admin"]}'}
        
        success, response = self.run_test(
            "Get all complaints (admin)",
            "GET",
            "complaints/all",
            200,
            headers=headers
        )
        
        if success and isinstance(response, list):
            self.log(f"   ✓ Admin retrieved {len(response)} total complaints")
        else:
            return False
        
        # Test specific complaint retrieval
        complaint_id = self.complaints[0]['id']
        
        success, response = self.run_test(
            "Get specific complaint",
            "GET",
            f"complaints/{complaint_id}",
            200,
            headers=headers
        )
        
        if success and response.get('id') == complaint_id:
            self.log(f"   ✓ Retrieved specific complaint: {complaint_id}")
        else:
            return False
        
        return True

    def test_complaint_assignment(self):
        """Test complaint assignment by admin"""
        if not self.complaints or 'admin' not in self.tokens:
            self.log("❌ No complaints or admin token available for assignment testing")
            return False
        
        complaint_id = self.complaints[0]['id']
        headers = {'Authorization': f'Bearer {self.tokens["admin"]}'}
        
        assign_data = {
            "department": "Road",
            "deadline": "2025-02-15"
        }
        
        success, response = self.run_test(
            "Assign complaint to department",
            "PATCH",
            f"complaints/{complaint_id}/assign",
            200,
            data=assign_data,
            headers=headers
        )
        
        if success:
            self.log(f"   ✓ Complaint {complaint_id} assigned to Road department")
        else:
            return False
        
        return True

    def test_complaint_status_update(self):
        """Test complaint status updates by department"""
        if not self.complaints or 'department' not in self.tokens:
            self.log("❌ No complaints or department token available for status update testing")
            return False
        
        complaint_id = self.complaints[0]['id']
        headers = {'Authorization': f'Bearer {self.tokens["department"]}'}
        
        # Update to in_progress
        status_data = {"status": "in_progress"}
        
        success, response = self.run_test(
            "Update complaint to in_progress",
            "PATCH",
            f"complaints/{complaint_id}/status",
            200,
            data=status_data,
            headers=headers
        )
        
        if not success:
            return False
        
        # Update to fixed
        status_data = {"status": "fixed"}
        
        success, response = self.run_test(
            "Update complaint to fixed",
            "PATCH",
            f"complaints/{complaint_id}/status",
            200,
            data=status_data,
            headers=headers
        )
        
        if success:
            self.log(f"   ✓ Complaint {complaint_id} marked as fixed")
        else:
            return False
        
        return True

    def test_image_retrieval(self):
        """Test image retrieval endpoint"""
        # Find a complaint with an image
        complaint_with_image = None
        for complaint in self.complaints:
            if complaint.get('image_id'):
                complaint_with_image = complaint
                break
        
        if not complaint_with_image:
            self.log("⚠️  No complaints with images to test image retrieval")
            return True  # Not a failure, just no images to test
        
        image_id = complaint_with_image['image_id']
        
        success, _ = self.run_test(
            "Retrieve complaint image",
            "GET",
            f"images/{image_id}",
            200
        )
        
        if success:
            self.log(f"   ✓ Image {image_id} retrieved successfully")
        
        return success

    def test_chatbot_queries(self):
        """Test chatbot functionality"""
        if not self.complaints or 'citizen' not in self.tokens:
            self.log("❌ No complaints or citizen token available for chatbot testing")
            return False
        
        complaint_id = self.complaints[0]['id']
        headers = {'Authorization': f'Bearer {self.tokens["citizen"]}'}
        
        query_types = ['department', 'status', 'time', 'upload']
        
        for query_type in query_types:
            query_data = {
                "complaint_id": complaint_id,
                "query_type": query_type
            }
            
            success, response = self.run_test(
                f"Chatbot query: {query_type}",
                "POST",
                "chatbot/query",
                200,
                data=query_data,
                headers=headers
            )
            
            if success and 'message' in response:
                self.log(f"   ✓ {query_type} query returned: {response['message'][:50]}...")
            else:
                return False
        
        return True

    def test_stats_endpoint(self):
        """Test statistics endpoint"""
        headers = {'Authorization': f'Bearer {self.tokens["admin"]}'}
        
        success, response = self.run_test(
            "Get statistics",
            "GET",
            "stats",
            200,
            headers=headers
        )
        
        if success and 'total' in response:
            self.log(f"   ✓ Stats retrieved - Total complaints: {response['total']}")
            self.log(f"   ✓ By status: {response.get('by_status', {})}")
            self.log(f"   ✓ By department: {response.get('by_department', {})}")
        else:
            return False
        
        return True

    def run_all_tests(self):
        """Run all API tests"""
        self.log("🚀 Starting SMCMS API Testing...")
        self.log(f"Backend URL: {self.base_url}")
        
        test_sequence = [
            ("User Registration", self.test_user_registration),
            ("User Login", self.test_user_login),
            ("Auth Profile", self.test_auth_me),
            ("Complaint Creation", self.test_complaint_creation),
            ("Complaint Retrieval", self.test_complaint_retrieval),
            ("Complaint Assignment", self.test_complaint_assignment),
            ("Status Updates", self.test_complaint_status_update),
            ("Image Retrieval", self.test_image_retrieval),
            ("Chatbot Queries", self.test_chatbot_queries),
            ("Statistics", self.test_stats_endpoint)
        ]
        
        failed_tests = []
        
        for test_name, test_func in test_sequence:
            self.log(f"\n📋 Running {test_name} tests...")
            try:
                if not test_func():
                    failed_tests.append(test_name)
                    self.log(f"❌ {test_name} tests failed")
                else:
                    self.log(f"✅ {test_name} tests passed")
            except Exception as e:
                failed_tests.append(test_name)
                self.log(f"❌ {test_name} tests failed with exception: {e}")
        
        # Print summary
        self.log(f"\n📊 Test Summary:")
        self.log(f"Tests passed: {self.tests_passed}/{self.tests_run}")
        self.log(f"Success rate: {(self.tests_passed/self.tests_run)*100:.1f}%")
        
        if failed_tests:
            self.log(f"❌ Failed test categories: {', '.join(failed_tests)}")
            return 1
        else:
            self.log("🎉 All tests passed!")
            return 0

def main():
    tester = SMCMSAPITester()
    return tester.run_all_tests()

if __name__ == "__main__":
    sys.exit(main())
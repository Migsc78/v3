import requests
import os
import sys

# Ensure we look for the file in the parent directory if running from backend/
# or current directory.

# Usage: python backend/test_api.py

url = "http://localhost:8000/analyze"
file_path = "SAMPLE_PASSPORT_VALID.jpg"

if not os.path.exists(file_path):
    # Try looking in parent directory? The CWD usually matters.
    # If script runs from root CWD...
    pass

if not os.path.exists(file_path):
    print(f"File not found: {os.path.abspath(file_path)}")
    sys.exit(1)

print(f"Testing OCR API with {file_path}...")
try:
    with open(file_path, 'rb') as f:
        files = {'file': f}
        response = requests.post(url, files=files)
        
    if response.status_code == 200:
        data = response.json()
        print("SUCCESS: API Responded")
        print("-" * 30)
        print(data.get('raw_text', ''))
        print("-" * 30)
    else:
        print(f"FAILED: Status {response.status_code}")
        print(response.text)
except Exception as e:
    print(f"ERROR: {e}")

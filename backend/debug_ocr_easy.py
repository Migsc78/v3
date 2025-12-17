import easyocr
import cv2
import os

print("Initializing EasyOCR...")
# gpu=False to be safe initially, but False implies CPU which works everywhere
reader = easyocr.Reader(['en'], gpu=False) 
print("EasyOCR Initialized.")

image_path = "debug_last_upload.jpg"

if not os.path.exists(image_path):
    print(f"File not found: {image_path}")
    exit(1)

print("Running OCR...")
# easyocr supports file path directly
result = reader.readtext(image_path)

print("OCR Finished.")
print("-" * 20)
for (bbox, text, prob) in result:
    print(f"Found: {text} (Conf: {prob:.2f})")
print("-" * 20)

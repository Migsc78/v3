import os
os.environ["FLAGS_use_mkldnn"] = "0"
os.environ["DN_ENABLE_ONEDNN"] = "0"

from paddleocr import PaddleOCR
import cv2

print("Initializing PaddleOCR...")
ocr = PaddleOCR(use_angle_cls=False, lang='en', enable_mkldnn=False)
print("PaddleOCR Initialized.")

image_path = "SAMPLE_PASSPORT_VALID.jpg"

if not os.path.exists(image_path):
    print(f"File not found: {image_path}")
    exit(1)

print(f"Reading {image_path}...")
img = cv2.imread(image_path)
if img is None:
    print("Failed to load image via cv2.imread")
    exit(1)

print(f"Image shape: {img.shape}")

print("Running OCR...")
result = ocr.ocr(img, cls=False)

print("OCR Finished.")
print("-" * 20)
print(result)
print("-" * 20)

if result and result[0]:
    for line in result[0]:
        print(f"Found: {line[1][0]} (Conf: {line[1][1]})")
else:
    print("No text found.")

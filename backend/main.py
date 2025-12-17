from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import easyocr
import numpy as np
import cv2
import io
from PIL import Image

app = FastAPI()

# Allow CORS for local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize EasyOCR
# gpu=False for compatibility, but if user has CUDA it can be enabled. 
# Keeping it CPU for safety as requested "fix it".
reader = easyocr.Reader(['en'], gpu=False)

@app.post("/analyze")
async def analyze_document(file: UploadFile = File(...)):
    try:
        # Read image
        contents = await file.read()
        
        # Save for debug
        import os
        cwd = os.getcwd()
        debug_path = os.path.join(cwd, "debug_last_upload.jpg")
        
        print(f"Server CWD: {cwd}", flush=True)
        print(f"Writing {len(contents)} bytes to {debug_path}", flush=True)
        
        with open(debug_path, "wb") as f:
            f.write(contents)
            
        # Decode using OpenCV
        nparr = np.frombuffer(contents, np.uint8)
        img_array = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img_array is None:
             print("Error: Could not decode image", flush=True)
             return {"error": "Image decode failed"}

        # Run OCR on the saved file
        print(f"Processing image file: {debug_path}", flush=True)
        result = reader.readtext(debug_path)
        # EasyOCR Result: [(bbox, text, conf), ...]
        
        print(f"OCR Raw Result: {result}", flush=True)
        
        raw_text = []
        structured_data = []
        
        for item in result:
            # item structure: [ [[x1,y1],[x2,y2],[x3,y3],[x4,y4]], 'text', confidence ]
            # EasyOCR returns numpy types which fail JSON serialization
            box_raw = item[0]
            text = item[1]
            score = item[2]
            
            # Convert box points to int
            box = [[int(p[0]), int(p[1])] for p in box_raw]
            
            raw_text.append(text)
            structured_data.append({
                "text": text,
                "confidence": float(score),
                "box": box
            })
            
        full_text = "\n".join(raw_text)
        print(f"Extraction successful. Text length: {len(full_text)}", flush=True)
        
        return {
            "raw_text": full_text,
            "lines": structured_data
        }
            
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"error": str(e)}

@app.get("/health")
def health_check():
    return {"status": "ok"}

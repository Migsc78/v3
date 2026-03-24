from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
import easyocr
import numpy as np
import cv2
import io
from PIL import Image
import fitz  # PyMuPDF
import os
import re
import pdfplumber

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
# gpu=False for compatibility. CPU for safety.
reader = easyocr.Reader(['en'], gpu=False)

def get_digital_text(contents: bytes) -> str:
    """Extracts native text from a digital PDF."""
    try:
        with pdfplumber.open(io.BytesIO(contents)) as pdf:
            text = ""
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
            return text.strip()
    except Exception as e:
        print(f"Digital extraction failed: {e}", flush=True)
        return ""

@app.post("/analyze")
async def analyze_document(
    file: UploadFile = File(...),
    doc_type: str = Form(None)
):
    try:
        print(f"Targeted analysis requested for: {doc_type}", flush=True)
        contents = await file.read()
        filename = file.filename
        content_type = file.content_type
        
        cwd = os.getcwd()
        debug_image_path = os.path.join(cwd, "debug_last_upload.jpg")
        mrz_debug_path = os.path.join(cwd, "debug_mrz_zone.jpg")

        is_passport = doc_type == "Passport"

        # 1. Hybrid Check: Try digital text first for non-passports
        digital_text = ""
        if (content_type == "application/pdf" or filename.lower().endswith(".pdf")) and not is_passport:
            print("Checking for digital text...", flush=True)
            digital_text = get_digital_text(contents)
            
            # If we found substantial text, we can skip OCR
            if len(digital_text) > 200:
                print(f"Found {len(digital_text)} chars of digital text. Using Hybrid Success.", flush=True)
                # Still need a preview image for the UI
                doc = fitz.open(stream=contents, filetype="pdf")
                page = doc[0]
                pix = page.get_pixmap(matrix=fitz.Matrix(2, 2)) # UI preview doesn't need 300dpi
                pix.save(debug_image_path)
                doc.close()
                
                # Run specialized extraction on digital text
                specialized_fields = run_specialized_extraction(digital_text, doc_type)
                
                return {
                    "raw_text": digital_text,
                    "is_optimized_mrz": False,
                    "is_digital": True,
                    "preview_image": contents_to_base64(debug_image_path),
                    "specialized_fields": specialized_fields
                }

        # 2. Fallback to High-Quality Rasterization / OCR
        if content_type == "application/pdf" or filename.lower().endswith(".pdf"):
            doc = fitz.open(stream=contents, filetype="pdf")
            if len(doc) == 0: return {"error": "Empty PDF"}
            page = doc[0]
            # Rasterize at 300 DPI (matrix=4.16) for OCR precision
            pix = page.get_pixmap(matrix=fitz.Matrix(4.16, 4.16), colorspace=fitz.csGRAY)
            pix.save(debug_image_path)
            doc.close()
            img = cv2.imread(debug_image_path)
        else:
            nparr = np.frombuffer(contents, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            cv2.imwrite(debug_image_path, img)

        if img is None:
            return {"error": "Image decode failed"}

        h, w = img.shape[:2]
        
        # 3. Passport MRZ Logic - OPTIMIZED: For passports, ONLY scan MRZ zone
        mrz_full_text = ""
        
        if is_passport:
            print("Passport detected - using rotation-aware MRZ path...", flush=True)
            
            best_mrz_text = ""
            best_rotation = 0
            best_score = -1
            best_mrz_gray = None
            best_img = img

            # Try to find the MRZ in 4 orientations
            for rot_angle in [0, 90, 180, 270]:
                curr_img = img
                if rot_angle == 90:
                    curr_img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
                elif rot_angle == 180:
                    curr_img = cv2.rotate(img, cv2.ROTATE_180)
                elif rot_angle == 270:
                    curr_img = cv2.rotate(img, cv2.ROTATE_90_COUNTERCLOCKWISE)

                curr_h, curr_w = curr_img.shape[:2]

                # Crop bottom 30% for MRZ in current orientation
                mrz_h_start = int(curr_h * 0.70)
                mrz_crop = curr_img[mrz_h_start:curr_h, 0:curr_w]
                
                # Resize to optimal width (1400px max)
                target_w = min(1400, curr_w)
                ratio = target_w / curr_w
                mrz_crop = cv2.resize(mrz_crop, (target_w, int(mrz_crop.shape[0] * ratio)), interpolation=cv2.INTER_CUBIC)
                
                # Convert to grayscale for better OCR
                mrz_gray = cv2.cvtColor(mrz_crop, cv2.COLOR_BGR2GRAY)
                
                # Run OCR. In EasyOCR, we can pass the numpy array directly.
                mrz_results = reader.readtext(mrz_gray)
                mrz_raw_text = [item[1] for item in mrz_results]
                mrz_text_candidate = "\n".join(mrz_raw_text).upper()
                
                # Score this candidate: MRZ lines usually have '<' chars
                score = mrz_text_candidate.count('<')
                if score > best_score:
                    best_score = score
                    best_mrz_text = mrz_text_candidate
                    best_rotation = rot_angle
                    best_mrz_gray = mrz_gray
                    best_img = curr_img
                
                print(f"Rotation {rot_angle}°: Score {score} (< count)", flush=True)
                
                # Break early if it looks like a very solid MRZ
                if score >= 10:
                    break

            print(f"Optimal rotation found: {best_rotation}° with score {best_score}", flush=True)
            
            # Save the correctly rotated best crop and best full image for debugging/preview
            if best_mrz_gray is not None:
                cv2.imwrite(mrz_debug_path, best_mrz_gray)
            cv2.imwrite(debug_image_path, best_img)
            
            mrz_full_text = best_mrz_text
            
            print(f"MRZ extraction complete. Found {len(mrz_full_text)} chars.", flush=True)
            
            # Return immediately - NO full page scan for passports!
            return {
                "raw_text": mrz_full_text,
                "is_optimized_mrz": True,
                "preview_image": contents_to_base64(debug_image_path)
            }
        
        # 4. For non-passport documents: Full Page Scan
        print("Non-passport document. Performing full page scan...", flush=True)
        full_results = reader.readtext(debug_image_path)
        full_raw_text = [item[1] for item in full_results]
        full_text = "\n".join(full_raw_text)
        
        specialized_fields = run_specialized_extraction(full_text, doc_type)

        return {
            "raw_text": full_text,
            "is_optimized_mrz": False,
            "preview_image": contents_to_base64(debug_image_path),
            "specialized_fields": specialized_fields
        }
            
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"error": str(e)}

def run_specialized_extraction(text: str, doc_type: str) -> dict:
    """Helper to run regex rules on extracted text."""
    fields = {}
    lower_text = text.lower()
    
    if doc_type in ["Insurance Policy", "Life Insurance", "Insurance"]:
        # Insurer
        known_insurers = ["coverwise", "aviva", "axa", "allianz", "bupa", "vitality", "legal & general", "prudential"]
        for insurer in known_insurers:
            if insurer in lower_text:
                fields["surname"] = insurer.title() # Using surname as "Insurer" in detail view
                break
        
        # Policy Number - look for explicit "Policy number:" pattern
        # First try specific pattern like "Policy number: 12345678"
        policy_match = re.search(r"policy\s*(?:no|number)[\s:.]+(\d{5,15})", text, re.I)
        if policy_match:
            fields["documentNumber"] = policy_match.group(1).strip()
        else:
            # Fallback: look for any alphanumeric code after policy-related keywords
            fallback_match = re.search(r"(?:ref|id|reference)[\s:.]*([A-Z0-9/-]{5,20})", text, re.I)
            if fallback_match:
                candidate = fallback_match.group(1).strip()
                if any(char.isdigit() for char in candidate):
                    fields["documentNumber"] = candidate
        
        # Dates (Start/Expiry)
        expiry_match = re.search(r"(?:expiry|expires|valid to|end date)[\s:.]*(\d{2}/\d{2}/\d{4})", text, re.I)
        if expiry_match: fields["expiryDate"] = expiry_match.group(1)
        
        # Priority: Commences/Start > Issue/Valid From
        start_match = re.search(r"(?:commences|start date|effective from)[\s:.]*(\d{2}/\d{2}/\d{4})", text, re.I)
        if start_match: 
            fields["issueDate"] = start_match.group(1)
        else:
            issue_match = re.search(r"(?:issue|valid from|date)[\s:.]*(\d{2}/\d{2}/\d{4})", text, re.I)
            if issue_match: fields["issueDate"] = issue_match.group(1)

        # Amount
        amount_match = re.search(r"(?:premium|total|paid|sum assured)[\s:.]*(?:£|\$|€)?\s*([\d,]+\.?\d*)", text, re.I)
        if amount_match: fields["metadata"] = {"amount": amount_match.group(1)}
        
    elif doc_type == "Will & Testament":
        name_match = re.search(r"(?:will|testament).?of[\s:.]*([A-Z\s]{5,30})", text, re.I)
        if name_match: fields["surname"] = name_match.group(1).strip()
    
    elif doc_type == "Pension Statement":
        ref_match = re.search(r"(?:reference|account|id)[\s:.]*([A-Z0-9]{6,15})", text, re.I)
        if ref_match: fields["documentNumber"] = ref_match.group(1)
        
    return fields

def contents_to_base64(path: str) -> str:
    import base64
    with open(path, "rb") as image_file:
        encoded_string = base64.b64encode(image_file.read()).decode('utf-8')
        return f"data:image/jpeg;base64,{encoded_string}"

@app.get("/health")
def health_check():
    return {"status": "ok"}

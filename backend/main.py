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
        
        # 3. Passport MRZ Logic (Guaranteed to stay perfect for ACTUAL passports)
        mrz_full_text = ""
        is_passport_mrz = False
        
        # ONLY run aggressive MRZ if user said "Passport" or left it empty
        if is_passport or doc_type is None:
            mrz_h_start = int(h * 0.7)
            mrz_crop = img[mrz_h_start:h, 0:w]
            target_w = 1400
            ratio = target_w / w
            mrz_crop = cv2.resize(mrz_crop, (target_w, int(mrz_crop.shape[0] * ratio)), interpolation=cv2.INTER_CUBIC)
            mrz_gray = cv2.cvtColor(mrz_crop, cv2.COLOR_BGR2GRAY)
            cv2.imwrite(mrz_debug_path, mrz_gray)
            
            mrz_results = reader.readtext(mrz_debug_path)
            mrz_raw_text = [item[1] for item in mrz_results]
            mrz_full_text = "\n".join(mrz_raw_text)
            
            # More strict check if NOT a passport to avoid false positives
            mrz_threshold = 20 if not is_passport else 10
            is_passport_mrz = "P<" in mrz_full_text or mrz_full_text.count("<") > mrz_threshold
            
            if is_passport_mrz and is_passport:
                print("Passport MRZ identified and extracted.", flush=True)
                return {
                    "raw_text": mrz_full_text,
                    "is_optimized_mrz": True,
                    "preview_image": contents_to_base64(debug_image_path)
                }

        # 4. Full Page Scan Fallback
        print("Performing full page high-res scan...", flush=True)
        full_results = reader.readtext(debug_image_path)
        full_raw_text = [item[1] for item in full_results]
        full_text = "\n".join(full_raw_text)
        
        total_text = mrz_full_text + "\n" + full_text
        specialized_fields = run_specialized_extraction(total_text, doc_type)

        return {
            "raw_text": total_text,
            "is_optimized_mrz": is_passport_mrz if is_passport else False, # Force false if not passport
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

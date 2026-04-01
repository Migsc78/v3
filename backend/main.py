from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from datetime import date, datetime
from difflib import SequenceMatcher
import easyocr
import numpy as np
import cv2
import io
from PIL import Image
import fitz  # PyMuPDF
import os
import re
import pdfplumber

try:
    from .extraction_schemas import (
        EvidenceSource,
        EvidenceSpan,
        ExtractedField,
        LifeInsuranceExtractionSchema,
        PassportExtractionSchema,
        PolicyStatus,
        WillExtractionSchema,
    )
except ImportError:
    from extraction_schemas import (
        EvidenceSource,
        EvidenceSpan,
        ExtractedField,
        LifeInsuranceExtractionSchema,
        PassportExtractionSchema,
        PolicyStatus,
        WillExtractionSchema,
    )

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


def normalize_spaces(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.replace("\n", " ").split())
    return cleaned or None


PASSPORT_NATIONALITY_LABELS = {
    "ZAF": "South Africa",
}


def normalize_passport_country_code(value: str | None) -> str | None:
    if not value:
        return None

    cleaned = re.sub(r"[^A-Z0-9]", "", value.upper())
    if len(cleaned) != 3:
        return cleaned or None

    substitutions = {
        "0": "O",
        "1": "I",
        "2": "Z",
        "5": "S",
        "6": "G",
        "8": "B",
    }
    normalized = "".join(substitutions.get(char, char) for char in cleaned)
    return normalized or None


def format_passport_nationality(value: str | None) -> str | None:
    normalized_code = normalize_passport_country_code(value)
    if not normalized_code:
        normalized_text = normalize_spaces(value)
        return normalized_text.title() if normalized_text else None
    return PASSPORT_NATIONALITY_LABELS.get(normalized_code, normalized_code)


def clean_place_of_birth(value: str | None, printed_sex: str | None = None) -> str | None:
    cleaned = normalize_spaces(value)
    if not cleaned:
        return None

    parts = cleaned.split()
    while parts and parts[0].upper() in {"M", "F", "X", printed_sex or ""}:
        parts.pop(0)

    cleaned = normalize_spaces(" ".join(parts))
    if not cleaned:
        return None

    normalized_code = normalize_passport_country_code(cleaned)
    if normalized_code and len(cleaned.split()) == 1:
        return normalized_code

    return cleaned


def parse_date_value(value: str | None):
    if not value:
        return None

    cleaned = value.strip()
    cleaned = re.sub(r"\s+", "", cleaned)
    cleaned = cleaned.replace(".", "/").replace("-", "/")

    for fmt in ("%d/%m/%Y", "%d/%m/%y", "%Y/%m/%d"):
        try:
            return datetime.strptime(cleaned, fmt).date()
        except ValueError:
            continue
    return None


def parse_mrz_date(value: str | None):
    if not value or not re.fullmatch(r"\d{6}", value):
        return None

    year = int(value[0:2])
    month = int(value[2:4])
    day = int(value[4:6])
    full_year = 1900 + year if year > 50 else 2000 + year

    try:
        return datetime(full_year, month, day).date()
    except ValueError:
        return None


def infer_month_from_token(token: str | None) -> int | None:
    if not token:
        return None

    cleaned = re.sub(r"[^A-Z]", "", token.upper())
    if not cleaned:
        return None

    month_aliases = {
        1: ["JAN"],
        2: ["FEB"],
        3: ["MAR", "MAA", "MRT"],
        4: ["APR", "AVR"],
        5: ["MAY", "MEI"],
        6: ["JUN"],
        7: ["JUL"],
        8: ["AUG"],
        9: ["SEP", "SEPT"],
        10: ["OCT", "OKT"],
        11: ["NOV"],
        12: ["DEC", "DEZ"],
    }

    for month, aliases in month_aliases.items():
        if any(alias in cleaned for alias in aliases):
            return month
    return None


def extract_date_candidates(text: str) -> list:
    candidates = []

    for match in re.finditer(r"\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b", text):
        parsed = parse_date_value(match.group(0))
        if parsed:
            candidates.append(parsed)

    compact_text = re.sub(r"[^\w]+", " ", text.upper())
    for day, month_token, year in re.findall(r"\b(\d{1,2})\s+([A-Z]{3,12})\s+(\d{4})\b", compact_text):
        month = infer_month_from_token(month_token)
        if not month:
            continue
        try:
            candidates.append(datetime(int(year), month, int(day)).date())
        except ValueError:
            continue

    unique_candidates = []
    seen = set()
    for candidate in candidates:
        if candidate not in seen:
            unique_candidates.append(candidate)
            seen.add(candidate)
    return unique_candidates


def normalize_label_key(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"[^a-z]", "", value.lower())


def token_matches_keyword(token: str, keyword: str) -> bool:
    token_key = normalize_label_key(token)
    keyword_key = normalize_label_key(keyword)
    if not token_key or not keyword_key:
        return False
    if min(len(token_key), len(keyword_key)) < 4:
        return token_key == keyword_key
    if keyword_key in token_key or token_key in keyword_key:
        return True
    return SequenceMatcher(None, token_key, keyword_key).ratio() >= 0.72


def build_ocr_rows(ocr_results: list) -> list[dict]:
    elements = []
    for result in ocr_results:
        if len(result) < 2:
            continue
        box, text = result[0], normalize_spaces(result[1])
        if not text:
            continue
        x_values = [float(point[0]) for point in box]
        y_values = [float(point[1]) for point in box]
        elements.append(
            {
                "text": text,
                "tokens": [normalize_label_key(part) for part in text.split() if normalize_label_key(part)],
                "x1": min(x_values),
                "x2": max(x_values),
                "y1": min(y_values),
                "y2": max(y_values),
                "cy": (min(y_values) + max(y_values)) / 2,
                "height": max(y_values) - min(y_values),
            }
        )

    if not elements:
        return []

    median_height = sorted(item["height"] for item in elements)[len(elements) // 2]
    y_threshold = max(10.0, median_height * 0.8)
    rows: list[dict] = []

    for element in sorted(elements, key=lambda item: item["cy"]):
        if not rows or abs(element["cy"] - rows[-1]["cy"]) > y_threshold:
            rows.append({"items": [element], "cy": element["cy"]})
        else:
            rows[-1]["items"].append(element)
            rows[-1]["cy"] = sum(item["cy"] for item in rows[-1]["items"]) / len(rows[-1]["items"])

    normalized_rows = []
    for row in rows:
        items = sorted(row["items"], key=lambda item: item["x1"])
        normalized_rows.append(
            {
                "items": items,
                "text": " ".join(item["text"] for item in items),
                "tokens": [token for item in items for token in item["tokens"]],
                "x1": min(item["x1"] for item in items),
                "x2": max(item["x2"] for item in items),
                "y1": min(item["y1"] for item in items),
                "y2": max(item["y2"] for item in items),
                "cy": row["cy"],
            }
        )
    return normalized_rows


def row_matches_keywords(row: dict, keywords: list[str], min_matches: int = 1) -> bool:
    matches = 0
    for keyword in keywords:
        if any(token_matches_keyword(token, keyword) for token in row["tokens"]):
            matches += 1
    return matches >= min_matches


def row_looks_like_label(row: dict) -> bool:
    label_keywords = [
        "nationality",
        "nationalite",
        "nacionalidade",
        "birth",
        "naissance",
        "nascimento",
        "issue",
        "delivrance",
        "authority",
        "autoridade",
        "autorite",
        "height",
        "taille",
        "lengte",
        "sex",
        "sexe",
        "sexo",
    ]
    return row_matches_keywords(row, label_keywords, min_matches=1)


def row_matches_any_keyword(row: dict, keywords: list[str]) -> bool:
    return any(any(token_matches_keyword(token, keyword) for token in row["tokens"]) for keyword in keywords)


def compact_row_tokens(row: dict) -> list[str]:
    return [token for token in row.get("tokens", []) if token]


def row_text_without_symbols(text: str) -> str:
    return normalize_spaces(re.sub(r"[^A-Za-z0-9 /&.'-]", " ", text)) or ""


def find_date_row_index(rows: list[dict], target_date) -> int:
    if not target_date:
        return -1

    target_variants = {
        target_date.strftime("%d/%m/%Y"),
        target_date.strftime("%d-%m-%Y"),
        target_date.strftime("%d.%m.%Y"),
    }
    target_year = str(target_date.year)

    for idx, row in enumerate(rows):
        row_text = row["text"]
        if any(variant in row_text for variant in target_variants):
            return idx
        parsed_candidates = extract_date_candidates(row_text)
        if any(candidate == target_date for candidate in parsed_candidates):
            return idx
        if target_year in row_text and len(row["tokens"]) <= 4 and any(token_matches_keyword(token, target_year) for token in row["tokens"] if token.isdigit()):
            return idx
    return -1


def find_value_rows_for_label(rows: list[dict], label_idx: int, max_rows: int = 3) -> list[dict]:
    if label_idx < 0 or label_idx >= len(rows):
        return []

    label_row = rows[label_idx]
    label_center = (label_row["x1"] + label_row["x2"]) / 2
    label_width = max(1.0, label_row["x2"] - label_row["x1"])
    x_tolerance = max(80.0, label_width * 0.6)
    candidates = []
    for row in rows[label_idx + 1 : label_idx + 1 + max_rows]:
        vertical_gap = row["y1"] - label_row["y2"]
        if vertical_gap > 90:
            break
        if row_looks_like_label(row):
            break
        overlap = min(label_row["x2"], row["x2"]) - max(label_row["x1"], row["x1"])
        close_x = abs(((row["x1"] + row["x2"]) / 2) - label_center) <= x_tolerance
        if overlap >= -10 or close_x:
            candidates.append(row)
    return candidates


def find_first_label_index(rows: list[dict], keyword_groups: list[tuple[list[str], int]], start_idx: int = 0) -> int:
    for idx in range(max(start_idx, 0), len(rows)):
        row = rows[idx]
        for keywords, min_matches in keyword_groups:
            if row_matches_keywords(row, keywords, min_matches=min_matches):
                return idx
    return -1


def extract_first_date_from_rows(rows: list[dict]) -> date | None:
    for row in rows:
        parsed = parse_date_value(row["text"])
        if parsed:
            return parsed
        candidates = extract_date_candidates(row["text"])
        if candidates:
            return candidates[0]
    return None


def merge_passport_details(primary: dict, secondary: dict) -> dict:
    merged = dict(primary)
    for key, value in secondary.items():
        if merged.get(key) is None and value is not None:
            merged[key] = value
    return merged


def run_passport_data_zone_ocr(img) -> tuple[str, list]:
    if img is None:
        return "", []

    img_h, img_w = img.shape[:2]
    top_cutoff = max(1, int(img_h * 0.78))
    cropped = img[0:top_cutoff, 0:img_w]

    target_w = min(1800, max(img_w * 2, 1200))
    scale = target_w / img_w
    resized = cv2.resize(
        cropped,
        (target_w, max(1, int(cropped.shape[0] * scale))),
        interpolation=cv2.INTER_CUBIC,
    )
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    results = reader.readtext(gray)
    text = "\n".join(item[1] for item in results)
    return text, results


def extract_code_or_word_from_rows(rows: list[dict], allowed_words: set[str] | None = None) -> str | None:
    for row in rows:
        clean_text = row_text_without_symbols(row["text"])
        if not clean_text:
            continue
        parts = clean_text.split()
        code_candidate = next((part for part in parts if re.fullmatch(r"[A-Z0-9]{3}", part)), None)
        if code_candidate:
            normalized_code = normalize_passport_country_code(code_candidate)
            if normalized_code:
                return normalized_code
        if allowed_words:
            for part in parts:
                if normalize_label_key(part) in allowed_words:
                    return part
        alpha_words = [part for part in parts if re.fullmatch(r"[A-Za-z]{4,24}", part)]
        if alpha_words:
            return alpha_words[0]
    return None


def extract_multiline_text_from_rows(rows: list[dict], max_words: int = 8) -> str | None:
    parts: list[str] = []
    for row in rows:
        clean = row_text_without_symbols(row["text"])
        if not clean:
            continue
        if row_looks_like_label({"tokens": [normalize_label_key(part) for part in clean.split()]}):
            break
        parts.append(clean)
        if sum(len(part.split()) for part in parts) >= max_words:
            break
    if not parts:
        return None
    return normalize_spaces(" ".join(parts))


def extract_passport_ocr_details(text: str, mrz_parsed: dict, ocr_results: list | None = None) -> dict:
    details = {}
    lines = [normalize_spaces(line) for line in text.splitlines()]
    lines = [line for line in lines if line]

    date_candidates = extract_date_candidates(text)
    date_of_birth = mrz_parsed.get("date_of_birth")
    expiry_date = mrz_parsed.get("expiry_date")

    issue_candidates = [
        candidate
        for candidate in date_candidates
        if candidate != date_of_birth and candidate != expiry_date and (expiry_date is None or candidate < expiry_date)
    ]
    if issue_candidates:
        details["issue_date"] = max(issue_candidates)

    authority_match = re.search(
        r"(?:authority|autorite|autoriteit|issuing authority)[\s:]+([A-Za-z .&-]{4,80}(?:\s+[A-Za-z .&-]{2,80})?)",
        text,
        re.I,
    )
    if authority_match:
        details["issuing_authority_text"] = normalize_spaces(authority_match.group(1))

    if ocr_results:
        rows = build_ocr_rows(ocr_results)
        birth_row_idx = find_date_row_index(rows, date_of_birth)
        issue_label_index = find_first_label_index(
            rows,
            [
                (["issue"], 1),
                (["delivrance"], 1),
                (["emissao"], 1),
                (["issued"], 1),
            ],
        )
        if issue_label_index >= 0:
            value_rows = find_value_rows_for_label(rows, issue_label_index, max_rows=3)
            issue_date = extract_first_date_from_rows(value_rows)
            if issue_date:
                details["issue_date"] = issue_date

        authority_label_index = find_first_label_index(
            rows,
            [
                (["authority"], 1),
                (["autoridade"], 1),
                (["autorite"], 1),
                (["autoriteit"], 1),
            ],
        )
        if authority_label_index >= 0:
            value_rows = find_value_rows_for_label(rows, authority_label_index, max_rows=3)
            authority_text = extract_multiline_text_from_rows(value_rows, max_words=10)
            if authority_text:
                details["issuing_authority_text"] = authority_text

        nationality_label_index = find_first_label_index(
            rows,
            [
                (["nationality"], 1),
                (["nationalite"], 1),
                (["nacionalidade"], 1),
                (["nationalitat"], 1),
            ],
        )
        if nationality_label_index >= 0:
            value_rows = find_value_rows_for_label(rows, nationality_label_index, max_rows=2)
            printed_nationality = extract_code_or_word_from_rows(
                value_rows,
                allowed_words={"portuguese", "portuguesa", "nederlandse", "french", "francaise", "spanish", "espanola", "south", "african"},
            )
            if printed_nationality:
                details["printed_nationality"] = format_passport_nationality(printed_nationality)

        place_label_index = find_first_label_index(
            rows,
            [
                (["place", "birth"], 2),
                (["lieu", "naissance"], 2),
                (["local", "nascimento"], 2),
                (["geboorteplaats"], 1),
            ],
            start_idx=birth_row_idx + 1 if birth_row_idx >= 0 else 0,
        )
        if place_label_index >= 0:
            value_rows = find_value_rows_for_label(rows, place_label_index, max_rows=3)
            birthplace = extract_multiline_text_from_rows(value_rows, max_words=6)
            cleaned_birthplace = clean_place_of_birth(birthplace, details.get("printed_sex"))
            if cleaned_birthplace:
                details["place_of_birth"] = cleaned_birthplace

        if "place_of_birth" not in details and birth_row_idx >= 0:
            stop_keywords = ["issue", "expiry", "authority", "height", "taille", "lengte", "sex", "nationality"]
            nearby_rows = []
            for row in rows[birth_row_idx + 1 : birth_row_idx + 5]:
                if row_matches_any_keyword(row, stop_keywords):
                    break
                if row_looks_like_label(row):
                    continue
                nearby_rows.append(row)
            birthplace = extract_multiline_text_from_rows(nearby_rows, max_words=4)
            if birthplace and not re.search(r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|maa|mei|okt)\b", birthplace.lower()):
                normalized_birthplace = clean_place_of_birth(birthplace, details.get("printed_sex"))
                if normalized_birthplace:
                    details["place_of_birth"] = normalized_birthplace

        sex_label_index = find_first_label_index(
            rows,
            [
                (["sex"], 1),
                (["sexe"], 1),
                (["sexo"], 1),
                (["geslacht"], 1),
            ],
        )
        if sex_label_index >= 0:
            value_rows = find_value_rows_for_label(rows, sex_label_index, max_rows=2)
            for row in value_rows:
                for part in row_text_without_symbols(row["text"]).split():
                    upper_part = part.upper()
                    if upper_part in {"M", "F", "X"}:
                        details["printed_sex"] = upper_part
                        break
                if details.get("printed_sex"):
                    break

        if details.get("issuing_authority_text") and details.get("printed_sex"):
            suffix = f" {details['printed_sex']}"
            if details["issuing_authority_text"].endswith(suffix):
                details["issuing_authority_text"] = details["issuing_authority_text"][: -len(suffix)].strip()

        if details.get("place_of_birth"):
            details["place_of_birth"] = clean_place_of_birth(details["place_of_birth"], details.get("printed_sex"))

    return details


def parse_money_value(value: str | None):
    if not value:
        return None
    cleaned = re.sub(r"[^0-9.]", "", value)
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def split_people(value: str | None) -> list[str] | None:
    if not value:
        return None
    parts = re.split(r",|;|\band\b", value, flags=re.I)
    cleaned = [normalize_spaces(part) for part in parts]
    cleaned = [part for part in cleaned if part]
    return cleaned or None


def normalize_insurance_type(text: str) -> str:
    lower_text = text.lower()
    if re.search(r"\b(life insurance|term life|whole life|universal life|death benefit|sum assured|lives assured|beneficiar)\b", lower_text):
        return "life"
    if re.search(r"\b(motor insurance|car insurance|vehicle insurance|named driver|third party|comprehensive cover)\b", lower_text):
        return "motor"
    if re.search(r"\b(travel insurance|trip cancellation|baggage cover|medical expenses abroad|single trip|annual multi.?trip)\b", lower_text):
        return "travel"
    if re.search(r"\b(home insurance|household insurance|buildings insurance|contents insurance)\b", lower_text):
        return "home"
    if re.search(r"\b(health insurance|private medical|medical insurance|hospital cover|healthcare plan)\b", lower_text):
        return "health"
    if re.search(r"\b(pet insurance|veterinary fees|vet fees)\b", lower_text):
        return "pet"
    return "other"


def extract_match_group(pattern: str, text: str, group: int = 1, flags: int = re.I) -> str | None:
    match = re.search(pattern, text, flags)
    if not match:
        return None
    return normalize_spaces(match.group(group))


def format_decimal_text(value: str | None) -> str | None:
    parsed = parse_money_value(value)
    if parsed is None:
        return normalize_spaces(value)
    return f"{parsed:,.2f}"


def extract_insurance_cover_summary(text: str, insurance_type: str) -> list[str]:
    lower_text = text.lower()
    summary: list[str] = []

    keyword_map = {
        "life": [
            ("death benefit", r"\bdeath benefit\b|\bsum assured\b"),
            ("terminal illness", r"\bterminal illness\b"),
            ("critical illness", r"\bcritical illness\b"),
            ("waiver of premium", r"\bwaiver of premium\b"),
        ],
        "motor": [
            ("comprehensive cover", r"\bcomprehensive\b"),
            ("third party liability", r"\bthird party\b"),
            ("windscreen cover", r"\bwindscreen\b"),
            ("breakdown cover", r"\bbreakdown\b"),
        ],
        "travel": [
            ("medical expenses", r"\bmedical expenses\b"),
            ("trip cancellation", r"\bcancell?ation\b"),
            ("baggage cover", r"\bbaggage\b"),
            ("personal liability", r"\bpersonal liability\b"),
        ],
        "home": [
            ("buildings cover", r"\bbuildings\b"),
            ("contents cover", r"\bcontents\b"),
            ("accidental damage", r"\baccidental damage\b"),
            ("personal possessions", r"\bpersonal possessions\b"),
        ],
        "health": [
            ("hospital cover", r"\bhospital\b"),
            ("outpatient cover", r"\boutpatient\b"),
            ("diagnostics", r"\bdiagnostic\b"),
            ("specialist treatment", r"\bspecialist\b"),
        ],
        "pet": [
            ("veterinary fees", r"\bveterinary fees\b|\bvet fees\b"),
            ("accident cover", r"\baccident\b"),
            ("illness cover", r"\billness\b"),
            ("third party liability", r"\bthird party liability\b"),
        ],
    }

    for label, pattern in keyword_map.get(insurance_type, []):
        if re.search(pattern, lower_text):
            summary.append(label)

    return summary[:4]


def extract_insurance_top_exclusions(text: str) -> list[str]:
    exclusions: list[str] = []
    explicit = re.search(r"(?:main\s+)?exclusions?[:\s]+(.{10,220})", text, re.I)
    if explicit:
        candidates = re.split(r"/|,|;|\n", explicit.group(1))
        exclusions.extend(normalize_spaces(candidate) for candidate in candidates if normalize_spaces(candidate))

    lower_text = text.lower()
    fallback_keywords = [
        ("pre-existing conditions", r"\bpre-existing conditions?\b"),
        ("wear and tear", r"\bwear and tear\b"),
        ("non-disclosure may affect claims", r"\bnon-?disclosure\b"),
        ("unattended baggage", r"\bunattended baggage\b"),
        ("driving other vehicles restrictions", r"\bdriving other cars\b"),
    ]
    for label, pattern in fallback_keywords:
        if re.search(pattern, lower_text):
            exclusions.append(label)

    deduped: list[str] = []
    seen = set()
    for item in exclusions:
        normalized = item.lower()
        if normalized in seen:
            continue
        seen.add(normalized)
        deduped.append(item)
    return deduped[:4]


def extract_insurance_summary_metadata(text: str) -> dict:
    insurance_type = normalize_insurance_type(text)
    lower_text = text.lower()

    known_insurers = [
        "Aviva",
        "AXA",
        "Allianz",
        "Bupa",
        "Vitality",
        "Legal & General",
        "Prudential",
        "Coverwise",
        "Admiral",
        "Direct Line",
        "LV=",
        "Zurich",
    ]

    insurer = extract_match_group(r"(?:insurer|provider|underwritten by|issued by)[:\s]+([A-Za-z&=\-' ]{2,80})", text)
    if not insurer:
        for known in known_insurers:
            if known.lower() in lower_text:
                insurer = known
                break

    product_name = (
        extract_match_group(r"(?:product name|plan name|scheme name|policy name)[:\s]+([A-Za-z0-9&()\/,\- '.]{3,80})", text)
        or extract_match_group(r"(?:policy type|product type)[:\s]+([A-Za-z0-9&()\/,\- '.]{3,80})", text)
    )
    policy_type = extract_match_group(r"(?:policy type|product type)[:\s]+([A-Za-z0-9&()\/,\- '.]{3,80})", text)
    policy_number = (
        extract_match_group(r"policy\s*(?:no|number)?[\s:#]+([A-Z0-9/-]{5,24})", text)
        or extract_match_group(r"(?:certificate|reference|account|member)\s*(?:no|number|id)?[\s:#]+([A-Z0-9/-]{5,24})", text)
    )
    policyholder = (
        extract_match_group(r"(?:policyholder|policy holder|policy owner|owner|member)[:\s]+([A-Za-z ,.'&-]{3,120})", text)
        or extract_match_group(r"(?:customer name|insured name)[:\s]+([A-Za-z ,.'&-]{3,120})", text)
    )
    insured_people = (
        split_people(extract_match_group(r"(?:lives assured|insured persons?|persons insured|travellers covered|named drivers)[:\s]+([A-Za-z0-9 ,.'&/-]{3,180})", text))
        or ([policyholder] if policyholder and insurance_type in {"life", "health", "travel"} else None)
    )
    beneficiaries = split_people(extract_match_group(r"(?:beneficiaries?|beneficiary)[:\s]+([A-Za-z0-9 ,.'&-]{3,180})", text))
    broker = extract_match_group(r"(?:broker|intermediary|agent|adviser)[:\s]+([A-Za-z0-9 ,.'&()-]{3,120})", text)

    premium_amount = format_decimal_text(extract_match_group(r"(?:premium(?: amount)?|total premium|premium due)[:\s]*(?:[£$€])?\s*([\d,]+(?:\.\d{1,2})?)", text))
    premium_frequency = extract_match_group(r"\b(monthly|quarterly|semi-annual|annual|single)\b", text)
    cover_limit = format_decimal_text(
        extract_match_group(r"(?:sum assured|sum insured|cover(?:age)? amount|coverage amount|limit of indemnity|death benefit)[:\s]*(?:[£$€])?\s*([\d,]+(?:\.\d{1,2})?)", text)
    )
    excess = format_decimal_text(
        extract_match_group(r"(?:policy excess|excess|deductible|co-?pay)[:\s]*(?:[£$€])?\s*([\d,]+(?:\.\d{1,2})?)", text)
    )

    effective_date = extract_match_group(r"(?:effective date|start date|commences?|cover from|valid from)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text)
    renewal_date = extract_match_group(r"(?:renewal date|renews on|renewable from)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text)
    expiry_date = extract_match_group(r"(?:expiry date|expires?|end date|valid to|valid until|term end date)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text)

    add_ons = split_people(
        extract_match_group(r"(?:riders?|selected riders?|optional extras?|add-?ons?)[:\s]+([A-Za-z0-9 ,.'&/-]{3,220})", text)
    )
    cover_summary = extract_insurance_cover_summary(text, insurance_type)
    top_exclusions = extract_insurance_top_exclusions(text)

    metadata = {
        "insuranceType": insurance_type,
        "insurer": insurer,
        "productName": product_name,
        "policyType": policy_type,
        "policyNumber": policy_number,
        "policyStatus": detect_policy_status(text).value,
        "policyholder": policyholder,
        "insuredPersons": insured_people,
        "beneficiaries": ", ".join(beneficiaries) if beneficiaries else None,
        "brokerOrIntermediary": broker,
        "premiumAmount": premium_amount,
        "premiumFrequency": premium_frequency.lower() if premium_frequency else None,
        "coverLimit": cover_limit,
        "excess": excess,
        "commencementDate": effective_date,
        "renewalDate": renewal_date,
        "expiryDate": expiry_date,
        "coverageType": insurance_type if insurance_type != "other" else None,
        "coverSummary": cover_summary or None,
        "topExclusions": top_exclusions or None,
        "addOnsOrRiders": add_ons,
    }

    return {key: value for key, value in metadata.items() if value not in (None, "", [])}


def make_field(value, confidence: float, source: EvidenceSource, evidence_text: str | None = None):
    evidence = []
    if evidence_text:
        evidence.append(EvidenceSpan(source=source, text=evidence_text, page=1))

    return ExtractedField(
        value=value,
        confidence=confidence if value is not None else 0.0,
        evidence=evidence,
    )


def parse_passport_mrz(text: str) -> dict:
    lines = []
    for line in text.splitlines():
        clean_line = re.sub(r"\s+", "", line).upper()
        if len(clean_line) >= 20 and (
            clean_line.startswith("P<")
            or "<<" in clean_line
            or re.match(r"^[A-Z0-9<]{20,}$", clean_line)
        ):
            lines.append(clean_line)

    if len(lines) < 2:
        return {}

    line1 = lines[-2]
    line2 = lines[-1]

    name_section = line1[5:] if len(line1) >= 6 else ""
    name_parts = name_section.split("<<")
    surname = normalize_spaces(name_parts[0].replace("<", " ")) if name_parts else None
    given_names = normalize_spaces(name_parts[1].replace("<", " ")) if len(name_parts) > 1 else None
    full_name = normalize_spaces(" ".join(part for part in [given_names, surname] if part))

    document_number = line2[0:9].replace("<", "") if len(line2) >= 9 else None
    nationality = normalize_passport_country_code(line2[10:13].replace("<", "")) if len(line2) >= 13 else None
    date_of_birth = parse_mrz_date(line2[13:19]) if len(line2) >= 19 else None
    sex = line2[20] if len(line2) >= 21 and line2[20] in {"M", "F", "X"} else None
    expiry_date = parse_mrz_date(line2[21:27]) if len(line2) >= 27 else None
    issuing_authority = line1[2:5].replace("<", "") if len(line1) >= 5 else None

    return {
        "full_name": full_name,
        "document_number": document_number or None,
        "nationality": nationality or None,
        "date_of_birth": date_of_birth,
        "expiry_date": expiry_date,
        "issuing_authority": issuing_authority or None,
        "sex": sex,
        "mrz_text": "\n".join([line1, line2]),
    }


def extract_passport_schema(
    text: str,
    ocr_results: list | None = None,
    passport_details: dict | None = None,
) -> PassportExtractionSchema:
    parsed = parse_passport_mrz(text)
    ocr_details = passport_details or extract_passport_ocr_details(text, parsed, ocr_results=ocr_results)
    evidence_text = parsed.get("mrz_text") or text

    return PassportExtractionSchema(
        full_name=make_field(parsed.get("full_name"), 0.96, EvidenceSource.MRZ, evidence_text),
        document_number=make_field(parsed.get("document_number"), 0.98, EvidenceSource.MRZ, evidence_text),
        nationality=make_field(
            parsed.get("nationality") or ocr_details.get("printed_nationality"),
            0.94 if parsed.get("nationality") else 0.7,
            EvidenceSource.MRZ if parsed.get("nationality") else EvidenceSource.OCR,
            evidence_text if parsed.get("nationality") else text,
        ),
        date_of_birth=make_field(parsed.get("date_of_birth"), 0.93, EvidenceSource.MRZ, evidence_text),
        issue_date=make_field(
            ocr_details.get("issue_date"),
            0.72,
            EvidenceSource.OCR,
            text if ocr_details.get("issue_date") else None,
        ),
        expiry_date=make_field(parsed.get("expiry_date"), 0.93, EvidenceSource.MRZ, evidence_text),
        issuing_authority=make_field(
            ocr_details.get("issuing_authority_text") or parsed.get("issuing_authority"),
            0.75 if ocr_details.get("issuing_authority_text") else 0.92,
            EvidenceSource.OCR if ocr_details.get("issuing_authority_text") else EvidenceSource.MRZ,
            text if ocr_details.get("issuing_authority_text") else evidence_text,
        ),
        sex=make_field(
            parsed.get("sex") or ocr_details.get("printed_sex"),
            0.9 if parsed.get("sex") else 0.62,
            EvidenceSource.MRZ if parsed.get("sex") else EvidenceSource.OCR,
            evidence_text if parsed.get("sex") else text,
        ) if (parsed.get("sex") or ocr_details.get("printed_sex")) else None,
        place_of_birth=make_field(
            ocr_details.get("place_of_birth"),
            0.68,
            EvidenceSource.OCR,
            text if ocr_details.get("place_of_birth") else None,
        ) if ocr_details.get("place_of_birth") else None,
    )


def extract_will_schema(text: str, source: EvidenceSource) -> WillExtractionSchema:
    testator_match = re.search(
        r"(?:last will and testament\s+of\s+me,?|this is the last will and testament of)\s+([A-Z][A-Za-z ,.'-]{3,80})",
        text,
        re.I,
    )
    execution_match = re.search(r"(?:dated|signed(?: this will)?(?: on)?)[\s:]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text, re.I)
    executor_match = re.search(r"(?:appoint|appoints|appointing)\s+(.+?)\s+(?:to be|as)\s+(?:the\s+)?executor", text, re.I | re.S)
    beneficiary_match = re.search(r"(?:beneficiaries?|beneficiary)[:\s]+(.+)", text, re.I)
    residue_match = re.search(r"((?:residuary|residue)[^.:\n]{0,200})", text, re.I)
    witness_match = re.search(r"(?:witness(?:es)?|witnessed by)[:\s]+(.+)", text, re.I)
    guardian_match = re.search(r"(?:guardian(?:s)?|appoint\s+.*?\s+guardian)[:\s]+(.+)", text, re.I)
    specific_gifts = re.findall(r"(?:i give|i leave)\s+(.+?)\s+to\s+.+?(?:\.|;)", text, re.I)

    return WillExtractionSchema(
        testator=make_field(
            normalize_spaces(testator_match.group(1)) if testator_match else None,
            0.76,
            source,
            testator_match.group(0) if testator_match else None,
        ),
        execution_date=make_field(
            parse_date_value(execution_match.group(1)) if execution_match else None,
            0.72,
            source,
            execution_match.group(0) if execution_match else None,
        ),
        executors=make_field(
            split_people(executor_match.group(1)) if executor_match else None,
            0.74,
            source,
            executor_match.group(0) if executor_match else None,
        ),
        substitute_executors=None,
        guardians=make_field(
            split_people(guardian_match.group(1)) if guardian_match else None,
            0.64,
            source,
            guardian_match.group(0) if guardian_match else None,
        ) if guardian_match else None,
        beneficiaries=make_field(
            split_people(beneficiary_match.group(1)) if beneficiary_match else None,
            0.68,
            source,
            beneficiary_match.group(0) if beneficiary_match else None,
        ),
        specific_gifts=make_field(
            [normalize_spaces(item) for item in specific_gifts if normalize_spaces(item)],
            0.65,
            source,
            specific_gifts[0] if specific_gifts else None,
        ) if specific_gifts else None,
        residue_clause=make_field(
            normalize_spaces(residue_match.group(1)) if residue_match else None,
            0.73,
            source,
            residue_match.group(0) if residue_match else None,
        ),
        witness_names=make_field(
            split_people(witness_match.group(1)) if witness_match else None,
            0.62,
            source,
            witness_match.group(0) if witness_match else None,
        ) if witness_match else None,
    )


def detect_policy_status(text: str) -> PolicyStatus:
    lower_text = text.lower()
    if "paid up" in lower_text:
        return PolicyStatus.PAID_UP
    if "lapsed" in lower_text:
        return PolicyStatus.LAPSED
    if "cancelled" in lower_text or "canceled" in lower_text:
        return PolicyStatus.CANCELLED
    if "pending" in lower_text:
        return PolicyStatus.PENDING
    if "active" in lower_text or "in force" in lower_text:
        return PolicyStatus.ACTIVE
    return PolicyStatus.UNKNOWN


def extract_life_insurance_schema(text: str, source: EvidenceSource) -> LifeInsuranceExtractionSchema:
    insurer_match = re.search(r"(?:insurer|insurance provider|issued by|underwritten by)[:\s]+([A-Za-z&\-' ]{2,80})", text, re.I)
    if not insurer_match:
        known_insurers = ["Aviva", "AXA", "Allianz", "Vitality", "Legal & General", "Prudential", "Coverwise"]
        for insurer in known_insurers:
            if insurer.lower() in text.lower():
                insurer_match = re.search(re.escape(insurer), text, re.I)
                break

    policy_match = re.search(r"policy\s*(?:no|number)?[\s:#]+([A-Z0-9/-]{5,24})", text, re.I)
    policy_type_match = re.search(r"(?:policy type)[:\s]+([A-Za-z -]{3,40})", text, re.I)
    if not policy_type_match:
        policy_type_match = re.search(r"\b(term|whole life|universal life|permanent)\b", text, re.I)
    owner_match = re.search(r"(?:policy owner|policyholder|owner)[:\s]+([A-Za-z ,.'-]{3,80})", text, re.I)
    assured_match = re.search(r"(?:lives assured|insured(?:'s)? name|insured person)[:\s]+([A-Za-z ,.'&-]{3,120})", text, re.I)
    beneficiary_match = re.search(r"(?:beneficiaries?|beneficiary)[:\s]+([A-Za-z0-9 ,.'&-]{3,160})", text, re.I)
    premium_match = re.search(r"(?:premium(?: amount)?)[:\s]*(?:[£$€])?\s*([\d,]+(?:\.\d{1,2})?)", text, re.I)
    frequency_match = re.search(r"\b(monthly|quarterly|semi-annual|annual|single)\b", text, re.I)
    sum_assured_match = re.search(r"(?:sum assured|death benefit|coverage amount)[:\s]*(?:[£$€])?\s*([\d,]+(?:\.\d{1,2})?)", text, re.I)
    effective_match = re.search(r"(?:effective date|start date|commences?)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text, re.I)
    renewal_match = re.search(r"(?:renewal date|renews on|renewable from)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text, re.I)
    term_end_match = re.search(r"(?:term end date|end date|expiry date)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})", text, re.I)
    riders_match = re.search(r"(?:riders?|selected riders?)[:\s]+([A-Za-z0-9 ,.'&-]{3,160})", text, re.I)
    status = detect_policy_status(text)

    return LifeInsuranceExtractionSchema(
        insurer=make_field(
            normalize_spaces(insurer_match.group(1) if insurer_match and insurer_match.lastindex else insurer_match.group(0) if insurer_match else None),
            0.78,
            source,
            insurer_match.group(0) if insurer_match else None,
        ),
        policy_number=make_field(
            policy_match.group(1) if policy_match else None,
            0.9,
            source,
            policy_match.group(0) if policy_match else None,
        ),
        policy_type=make_field(
            normalize_spaces(policy_type_match.group(1) if policy_type_match and policy_type_match.lastindex else policy_type_match.group(0) if policy_type_match else None),
            0.72,
            source,
            policy_type_match.group(0) if policy_type_match else None,
        ),
        policy_owner=make_field(
            normalize_spaces(owner_match.group(1)) if owner_match else None,
            0.74,
            source,
            owner_match.group(0) if owner_match else None,
        ),
        lives_assured=make_field(
            split_people(assured_match.group(1)) if assured_match else None,
            0.72,
            source,
            assured_match.group(0) if assured_match else None,
        ),
        beneficiaries=make_field(
            split_people(beneficiary_match.group(1)) if beneficiary_match else None,
            0.76,
            source,
            beneficiary_match.group(0) if beneficiary_match else None,
        ),
        premium_amount=make_field(
            parse_money_value(premium_match.group(1)) if premium_match else None,
            0.82,
            source,
            premium_match.group(0) if premium_match else None,
        ),
        premium_frequency=make_field(
            frequency_match.group(1).lower() if frequency_match else None,
            0.78,
            source,
            frequency_match.group(0) if frequency_match else None,
        ),
        sum_assured=make_field(
            parse_money_value(sum_assured_match.group(1)) if sum_assured_match else None,
            0.84,
            source,
            sum_assured_match.group(0) if sum_assured_match else None,
        ),
        effective_date=make_field(
            parse_date_value(effective_match.group(1)) if effective_match else None,
            0.8,
            source,
            effective_match.group(0) if effective_match else None,
        ),
        renewal_date=make_field(
            parse_date_value(renewal_match.group(1)) if renewal_match else None,
            0.72,
            source,
            renewal_match.group(0) if renewal_match else None,
        ) if renewal_match else None,
        status=make_field(
            status,
            0.7 if status != PolicyStatus.UNKNOWN else 0.35,
            source,
            status.value if status != PolicyStatus.UNKNOWN else None,
        ),
        riders=make_field(
            split_people(riders_match.group(1)) if riders_match else None,
            0.66,
            source,
            riders_match.group(0) if riders_match else None,
        ) if riders_match else None,
        term_end_date=make_field(
            parse_date_value(term_end_match.group(1)) if term_end_match else None,
            0.74,
            source,
            term_end_match.group(0) if term_end_match else None,
        ) if term_end_match else None,
    )


def build_extraction_schema(
    text: str,
    doc_type: str | None,
    source: EvidenceSource,
    ocr_results: list | None = None,
    passport_details: dict | None = None,
):
    try:
        if doc_type == "Passport":
            return extract_passport_schema(
                text,
                ocr_results=ocr_results,
                passport_details=passport_details,
            ).model_dump(mode="json")
        if doc_type == "Will & Testament":
            return extract_will_schema(text, source).model_dump(mode="json")
        if doc_type in ["Insurance Policy", "Life Insurance", "Insurance"]:
            return extract_life_insurance_schema(text, source).model_dump(mode="json")
    except Exception as exc:
        print(f"Schema extraction failed for {doc_type}: {exc}", flush=True)
    return None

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
                    "specialized_fields": specialized_fields,
                    "extraction_schema": build_extraction_schema(
                        digital_text, doc_type, EvidenceSource.DIGITAL_PDF
                    ),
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
        
        # 3. Passport MRZ Logic - Use MRZ plus full-page OCR for extra fields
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
            print("Running full-page OCR on rotated passport for non-MRZ fields...", flush=True)
            passport_results = reader.readtext(debug_image_path)
            passport_full_text = "\n".join(item[1] for item in passport_results)
            combined_passport_text = f"{passport_full_text}\n{mrz_full_text}".strip()
            passport_details = extract_passport_ocr_details(
                combined_passport_text,
                parse_passport_mrz(mrz_full_text),
                ocr_results=passport_results,
            )

            missing_printed_fields = any(
                passport_details.get(field_name) is None
                for field_name in ["place_of_birth", "issue_date", "issuing_authority_text"]
            )
            if missing_printed_fields:
                print("Running focused passport data-zone OCR fallback...", flush=True)
                zone_text, zone_results = run_passport_data_zone_ocr(best_img)
                if zone_results:
                    zone_details = extract_passport_ocr_details(
                        zone_text,
                        parse_passport_mrz(mrz_full_text),
                        ocr_results=zone_results,
                    )
                    passport_details = merge_passport_details(passport_details, zone_details)
                    combined_passport_text = f"{passport_full_text}\n{zone_text}\n{mrz_full_text}".strip()

            specialized_fields = run_specialized_extraction(
                combined_passport_text,
                doc_type,
                ocr_results=passport_results,
                passport_details=passport_details,
            )

            return {
                "raw_text": combined_passport_text,
                "is_optimized_mrz": True,
                "preview_image": contents_to_base64(debug_image_path),
                "specialized_fields": specialized_fields,
                "extraction_schema": build_extraction_schema(
                    combined_passport_text,
                    doc_type,
                    EvidenceSource.MRZ,
                    ocr_results=passport_results,
                    passport_details=passport_details,
                ),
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
            "specialized_fields": specialized_fields,
            "extraction_schema": build_extraction_schema(
                full_text, doc_type, EvidenceSource.OCR
            ),
        }
            
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"error": str(e)}

def run_specialized_extraction(
    text: str,
    doc_type: str,
    ocr_results: list | None = None,
    passport_details: dict | None = None,
) -> dict:
    """Helper to run regex rules on extracted text."""
    fields = {}
    lower_text = text.lower()
    
    if doc_type in ["Insurance Policy", "Life Insurance", "Insurance"]:
        insurance_metadata = extract_insurance_summary_metadata(text)
        if insurance_metadata.get("insurer"):
            fields["surname"] = insurance_metadata["insurer"]
        if insurance_metadata.get("policyholder"):
            fields["firstName"] = insurance_metadata["policyholder"]
        if insurance_metadata.get("productName"):
            fields["title"] = insurance_metadata["productName"]
        if insurance_metadata.get("policyNumber"):
            fields["documentNumber"] = insurance_metadata["policyNumber"]
        if insurance_metadata.get("commencementDate"):
            fields["issueDate"] = insurance_metadata["commencementDate"]
        expiry_date = insurance_metadata.get("renewalDate") or extract_match_group(
            r"(?:expiry date|expires?|end date|valid to|valid until|term end date)[:\s]+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})",
            text,
        )
        if expiry_date:
            fields["expiryDate"] = expiry_date
        fields["metadata"] = insurance_metadata
        return fields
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
        
    elif doc_type == "Passport":
        passport_fields = passport_details or extract_passport_ocr_details(
            text,
            parse_passport_mrz(text),
            ocr_results=ocr_results,
        )
        if passport_fields.get("issue_date"):
            fields["issueDate"] = passport_fields["issue_date"].strftime("%d/%m/%Y")
        if passport_fields.get("place_of_birth"):
            fields["placeOfBirth"] = passport_fields["place_of_birth"]
        if passport_fields.get("printed_nationality"):
            fields["nationality"] = format_passport_nationality(passport_fields["printed_nationality"])
        if passport_fields.get("printed_sex"):
            sex_map = {"M": "Male", "F": "Female", "X": "X"}
            fields["sex"] = sex_map.get(passport_fields["printed_sex"], passport_fields["printed_sex"])
        if passport_fields.get("issuing_authority_text"):
            fields["metadata"] = {"issuingAuthority": passport_fields["issuing_authority_text"]}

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

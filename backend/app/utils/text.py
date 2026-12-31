"""Text segmentation, script detection, and domain inference helpers."""

import re
from dataclasses import dataclass
from typing import List, Set

_TAMIL_RANGE = re.compile(r"[\u0B80-\u0BFF]")
_DEVANAGARI_RANGE = re.compile(r"[\u0900-\u097F]")
_WORD_RE = re.compile(r"[\w\u0900-\u097F\u0B80-\u0BFF]+", re.UNICODE)

# Basic English stopwords excluded from lexical support checks
_STOPWORDS: Set[str] = {
    "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "for", "from",
    "has", "have", "in", "into", "is", "it", "its", "may", "must", "need", "needs",
    "of", "on", "or", "our", "should", "so", "that", "the", "their", "them", "they",
    "this", "to", "us", "via", "want", "we", "will", "with", "would", "you", "your",
    "project", "client", "system", "page", "site", "app", "website", "users", "user",
    "requirement", "feature", "deliverable", "please", "also", "like", "make", "just",
}

DOMAIN_KEYWORDS = {
    "ecommerce": [
        "shop", "store", "cart", "checkout", "payment", "order", "bakery", "cake",
        "menu", "product", "catalog", "catalogue", "delivery", "pickup", "ecommerce",
        "e-commerce", "ஆர்டர்", "கடை", "பொருள்", "கட்டணம்", "दुकान", "ऑनलाइन स्टोर", "उत्पाद", "ऑर्डर",
    ],
    "restaurant_booking": [
        "restaurant", "table booking", "reservation", "dine-in", "menu", "kitchen",
        "seating", "cafe", "உணவகம்", "முன்பதிவு", "रेस्तरां", "टेबल बुकिंग",
    ],
    "education_platform": [
        "course", "student", "teacher", "lms", "quiz", "lesson", "classroom", "exam",
        "school", "college", "certificate", "enrollment", "மாணவர்", "பாடம்", "கல்லூரி",
        "छात्र", "कोर्स", "कॉलेज", "इवेंट", "कार्यक्रम",
    ],
    "portfolio": [
        "portfolio", "case study", "resume", "cv", "freelance", "designer",
        "photographer", "showcase", "gallery", "पोर्टफोलियो", "फोटोग्राफर",
    ],
    "inventory_management": [
        "inventory", "warehouse", "stock", "sku", "supplier", "barcode", "pos",
        "restock", "purchase order", "இருப்பு", "கிட்டங்கி", "इन्वेंटरी", "गोदाम", "स्टॉक",
    ],
    "mobile_app": [
        "mobile app", "android", "ios", "react native", "flutter", "play store",
        "app store", "push notification", "offline mode", "செயலி", "மொபைல்", "मोबाइल ऐप",
    ],
}


@dataclass(frozen=True)
class TextClause:
    text: str
    py_start: int
    py_end: int


def detect_language(text: str) -> str:
    has_tamil = bool(_TAMIL_RANGE.search(text))
    has_hindi = bool(_DEVANAGARI_RANGE.search(text))
    has_latin = bool(re.search(r"[A-Za-z]", text))
    if has_hindi and has_latin:
        return "hi-en"
    if has_hindi:
        return "hi"
    if has_tamil and has_latin:
        return "ta-en"
    if has_tamil:
        return "ta"
    return "en"


def infer_domain(text: str) -> str:
    lower = text.lower()
    scores = {}
    for domain, keywords in DOMAIN_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in lower)
        if hits > 0:
            scores[domain] = hits
    if not scores:
        return "general_software"
    # Distinguish restaurant_booking vs ecommerce cleanly when reservation words appear
    if "restaurant_booking" in scores and "ecommerce" in scores:
        if "table" in lower or "reservation" in lower or "dine" in lower or "உணவகம்" in lower:
            return "restaurant_booking"
    winner = max(scores, key=lambda key: scores[key])
    # Prevent hospital/clinic appointment requests from mapping to restaurant table booking
    if winner == "restaurant_booking" and re.search(
        r"\b(hospital|clinic|doctor|patient|healthcare|medical|dental)\b", lower
    ):
        return "general_software"
    return winner


def tokenize_content_words(text: str) -> Set[str]:
    return {
        tok.lower()
        for tok in _WORD_RE.findall(text)
        if len(tok) >= 3 and tok.lower() not in _STOPWORDS
    }


def segment_clauses(raw_text: str) -> List[TextClause]:
    """Split text into sentence/line clauses while preserving exact Python offsets.

    Never mutates raw_text; returns stripped slices with exact original indices.
    """
    clauses: List[TextClause] = []
    # Split on sentence-ending punctuation followed by whitespace/end, newlines, or semicolons.
    # Decimal dots inside numbers (e.g. "₹1.5 lakh", "99.9%", "v2.1") must NOT terminate a clause.
    pattern = re.compile(r"(?:[^\n.;!?]|\.(?=\d)|(?<=\d)\.(?=\d))+(?:[.!?]+(?=\s|$)|(?=[\n;]|$))")
    for match in pattern.finditer(raw_text):
        raw_seg = match.group(0)
        lstrip_len = len(raw_seg) - len(raw_seg.lstrip())
        rstrip_len = len(raw_seg) - len(raw_seg.rstrip())
        start = match.start() + lstrip_len
        end = match.end() - rstrip_len
        if end > start:
            text = raw_text[start:end]
            # Strip bullet markers only from leading display offset
            bullet_match = re.match(r"^(?:[-*•]+|\d+[.)])\s+", text)
            if bullet_match:
                start += bullet_match.end()
                text = raw_text[start:end]
            if len(text.strip()) >= 8:
                clauses.append(TextClause(text=text, py_start=start, py_end=end))
    return clauses

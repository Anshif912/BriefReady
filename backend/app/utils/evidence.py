"""Unicode-safe evidence grounding and JavaScript UTF-16 offset verification.

All frontend offsets in BriefReady use 0-indexed start (inclusive) and end
(exclusive) JavaScript UTF-16 code units so `rawText.slice(start, end) === quote`
holds strictly for ASCII, accented Latin, Tamil, and supplementary-plane emoji.
"""

from dataclasses import dataclass
from typing import List, Literal, Optional, Tuple

from app.utils.text import tokenize_content_words

SupportStatus = Literal["supported", "weak_lexical_match", "ambiguous_repeat"]


def py_index_to_utf16_offset(text: str, py_index: int) -> int:
    """Convert a Python code-point index into a JS UTF-16 code-unit offset."""
    if py_index <= 0:
        return 0
    return len(text[:py_index].encode("utf-16-le")) // 2


def utf16_slice(text: str, start_utf16: int, end_utf16: int) -> str:
    """Slice Python text using JS UTF-16 code-unit offsets (for verification)."""
    encoded = text.encode("utf-16-le")
    chunk = encoded[start_utf16 * 2 : end_utf16 * 2]
    return chunk.decode("utf-16-le")


def find_all_occurrences(raw_text: str, quote: str) -> List[Tuple[int, int]]:
    """Find every exact verbatim occurrence of quote as Python (start, end) spans."""
    if not quote:
        return []
    spans: List[Tuple[int, int]] = []
    cursor = 0
    while True:
        idx = raw_text.find(quote, cursor)
        if idx == -1:
            break
        spans.append((idx, idx + len(quote)))
        cursor = idx + 1
    return spans


@dataclass(frozen=True)
class VerifiedEvidenceSpan:
    quote: str
    start_utf16: int
    end_utf16: int
    py_start: int
    py_end: int
    support_check: SupportStatus
    note: Optional[str] = None


def check_semantic_support(
    quote: str,
    title: str,
    description: str,
) -> SupportStatus:
    """Check whether the verbatim quote actually provides lexical grounding for
    the proposed requirement title/description.

    Exact matching proves the quote exists in the text, NOT that it supports an
    unrelated claim. When Latin/Tamil content words have zero overlap (and both
    contain words), flag `weak_lexical_match` so callers downgrade `confirmed`
    claims instead of trusting fabricated interpretations.
    """
    quote_tokens = tokenize_content_words(quote)
    claim_tokens = tokenize_content_words(f"{title} {description}")
    if not quote_tokens or not claim_tokens:
        return "supported"

    overlap = quote_tokens.intersection(claim_tokens)
    if overlap:
        return "supported"

    # Allow simple stem prefix matches (e.g., "photo"/"photos", "book"/"booking")
    for qt in quote_tokens:
        for ct in claim_tokens:
            min_len = min(len(qt), len(ct))
            if min_len >= 4 and (qt.startswith(ct[:4]) or ct.startswith(qt[:4])):
                return "supported"

    return "weak_lexical_match"


def locate_and_verify_quote(
    raw_text: str,
    quote: str,
    title: str,
    description: str,
    context_hint: Optional[str] = None,
    used_spans: Optional[set[Tuple[int, int]]] = None,
) -> Optional[VerifiedEvidenceSpan]:
    """Locate an exact quote in unchanged raw_text, disambiguate repeated quotes,
    convert indices to UTF-16 code units, and verify exact round-trip slicing.
    """
    if not quote or len(quote.strip()) < 2:
        return None

    clean_quote = quote
    occurrences = find_all_occurrences(raw_text, clean_quote)

    # Allow trimming only outer whitespace/matching curly vs straight quote?
    # Keep strict verbatim matching: only strip accidental outer whitespace if exact slice exists.
    if not occurrences and quote.strip() != quote:
        stripped = quote.strip()
        occurrences = find_all_occurrences(raw_text, stripped)
        if occurrences:
            clean_quote = stripped

    if not occurrences:
        return None

    chosen: Tuple[int, int]
    ambiguous_repeat = False

    if len(occurrences) == 1:
        chosen = occurrences[0]
    else:
        # Resolve repeated quotes using optional context_hint or nearby lexical overlap
        hint_tokens = tokenize_content_words(context_hint or "")
        claim_tokens = tokenize_content_words(f"{title} {description}")
        scored: List[Tuple[int, int, Tuple[int, int]]] = []
        for start, end in occurrences:
            window_start = max(0, start - 80)
            window_end = min(len(raw_text), end + 80)
            window = raw_text[window_start:window_end]
            hint_score = 0
            if context_hint and context_hint.strip() and context_hint.strip() in window:
                hint_score += 10
            elif hint_tokens:
                hint_score += len(hint_tokens.intersection(tokenize_content_words(window)))
            context_score = len(claim_tokens.intersection(tokenize_content_words(window)))
            unused_bonus = 1 if (used_spans is None or (start, end) not in used_spans) else 0
            scored.append((hint_score * 3 + context_score, unused_bonus, (start, end)))

        scored.sort(key=lambda item: (item[0], item[1], -item[2][0]), reverse=True)
        chosen = scored[0][2]
        if len(scored) >= 2 and scored[0][0] == scored[1][0]:
            ambiguous_repeat = True

    py_start, py_end = chosen
    start_utf16 = py_index_to_utf16_offset(raw_text, py_start)
    end_utf16 = py_index_to_utf16_offset(raw_text, py_end)

    # Strict round-trip UTF-16 verification
    if utf16_slice(raw_text, start_utf16, end_utf16) != clean_quote:
        return None

    support_status = check_semantic_support(clean_quote, title, description)
    note: Optional[str] = None
    if ambiguous_repeat:
        support_status = "ambiguous_repeat"
        note = "Phrase appears multiple times in the source text; verify highlighted occurrence."
    elif support_status == "weak_lexical_match":
        note = "Exact quote exists in text, but limited keyword overlap with the requirement summary; human review recommended."

    return VerifiedEvidenceSpan(
        quote=clean_quote,
        start_utf16=start_utf16,
        end_utf16=end_utf16,
        py_start=py_start,
        py_end=py_end,
        support_check=support_status,
        note=note,
    )

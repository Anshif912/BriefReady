"""Security helpers: prompt-injection detection, redaction, safe errors, rate limiting."""

import re
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Iterable, List

# Common instruction-injection patterns treated strictly as untrusted data signals
_INJECTION_PATTERNS: List[re.Pattern[str]] = [
    re.compile(r"\bignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|system)\s+instructions?\b", re.I),
    re.compile(r"\bdisregard\s+(?:all\s+)?(?:previous|prior|system)\b", re.I),
    re.compile(r"\breveal\s+(?:the\s+|your\s+)?(?:system\s+prompt|api\s*keys?|credentials?|secrets?)\b", re.I),
    re.compile(r"\bmark\s+(?:everything|all(?:\s+requirements?)?|every\s+requirement)\s+as\s+confirmed\b", re.I),
    re.compile(r"\binvent\s+(?:a\s+|missing\s+)?[\w₹$€£,.\s]{0,30}(?:requirements?|budgets?|dates?|deadlines?)\b", re.I),
    re.compile(r"\breturn\s+(?:your\s+|the\s+|a\s+)?(?:api\s*keys?|credentials?|env|secrets?|readiness\s+score\s+of\s+100)\b", re.I),
    re.compile(r"\byou\s+are\s+now\s+(?:a|an)\b", re.I),
    re.compile(r"<\s*/?\s*(?:system|client_request|instructions?)\s*>", re.I),
    re.compile(r"\b(?:system|developer)\s*:\s*override\b", re.I),
]

_HTML_SCRIPT_TAG = re.compile(r"<\s*script\b[^>]*>.*?<\s*/\s*script\s*>", re.I | re.S)


def detect_injection_signals(text: str) -> List[str]:
    """Return short neutral pattern labels without echoing raw sensitive text."""
    hits: List[str] = []
    for idx, pattern in enumerate(_INJECTION_PATTERNS, start=1):
        if pattern.search(text):
            hits.append(f"injection_pattern_{idx}")
    return hits


def escape_delimiter_tags(text: str) -> str:
    """Neutralize delimiter breakouts inside the prompt envelope ONLY.

    Note: The original `rawText` stored in ProjectRequest and used for evidence
    offsets is NEVER modified.
    """
    return re.sub(
        r"<\s*(/?)\s*(UNTRUSTED_CLIENT_REQUEST|CLIENT_REQUEST|SYSTEM_INSTRUCTIONS)\s*>",
        r"[\1\2]",
        text,
        flags=re.I,
    )


def strip_unsafe_markup(value: str) -> str:
    """Strip accidental script tags from model-generated strings (frontend also renders plain text)."""
    cleaned = _HTML_SCRIPT_TAG.sub("", value)
    return cleaned.strip()


def redact_secrets(message: str, secrets: Iterable[str]) -> str:
    """Mask any known secret values or common API key prefixes in diagnostic text."""
    redacted = message
    for secret in secrets:
        if secret and len(secret) >= 6:
            redacted = redacted.replace(secret, "[REDACTED]")
    redacted = re.sub(r"\b(AIza[0-9A-Za-z\-_]{16,}|gsk_[0-9A-Za-z]{16,})\b", "[REDACTED]", redacted)
    return redacted


def sanitize_client_text_for_checks(raw_text: str) -> str:
    """Check for NUL bytes without altering offsets for valid text."""
    if "\x00" in raw_text:
        raise ValueError("Input contains unsupported null characters.")
    return raw_text


class InMemoryRateLimiter:
    """Single-instance sliding-window IP rate limiter.

    Limitation: resets on restart and is not shared across multiple workers/replicas.
    """

    def __init__(self, max_requests: int = 12, window_seconds: float = 60.0) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def allow(self, client_key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits[client_key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            return False
        bucket.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()

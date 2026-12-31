"""Deterministic Word Error Rate (WER) & critical-token preservation evaluator.

Used strictly for transparent VoiceTrace evaluation against manually reviewed
human reference transcripts — never generates fabricated scores.
"""

import re
from dataclasses import dataclass
from typing import Dict, List

_TOKEN_CLEAN_RE = re.compile(r"[^\w₹$€£]+", re.UNICODE)
_NUMBER_RE = re.compile(r"(?:[₹$€£]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\b)")
_NEGATION_RE = re.compile(r"\b(?:no|not|never|without|exclude[ds]?|don'?t|do not|cannot|won'?t)\b", re.I)


def normalize_for_wer(text: str) -> List[str]:
    """Lowercase, strip non-word punctuation (keeping currency symbols), collapse whitespace."""
    cleaned = _TOKEN_CLEAN_RE.sub(" ", text.lower())
    return [tok for tok in cleaned.split() if tok]


@dataclass(frozen=True)
class WERResult:
    reference_words: int
    substitutions: int
    deletions: int
    insertions: int
    wer: float
    preserved_numbers: Dict[str, bool]
    preserved_negations: int
    reference_negations: int


def compute_wer(reference: str, hypothesis: str) -> WERResult:
    """Compute exact Levenshtein word-level edit breakdown: WER = (S + D + I) / N."""
    ref = normalize_for_wer(reference)
    hyp = normalize_for_wer(hypothesis)
    n, m = len(ref), len(hyp)

    if n == 0:
        return WERResult(
            reference_words=0,
            substitutions=0,
            deletions=0,
            insertions=m,
            wer=0.0 if m == 0 else float(m),
            preserved_numbers={},
            preserved_negations=0,
            reference_negations=0,
        )

    # DP table storing (cost, subs, dels, ins)
    dp: List[List[tuple[int, int, int, int]]] = [
        [(0, 0, 0, 0)] * (m + 1) for _ in range(n + 1)
    ]
    for i in range(1, n + 1):
        dp[i][0] = (i, 0, i, 0)
    for j in range(1, m + 1):
        dp[0][j] = (j, 0, 0, j)

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if ref[i - 1] == hyp[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                sub = dp[i - 1][j - 1]
                dele = dp[i - 1][j]
                ins = dp[i][j - 1]
                candidates = [
                    (sub[0] + 1, sub[1] + 1, sub[2], sub[3]),
                    (dele[0] + 1, dele[1], dele[2] + 1, dele[3]),
                    (ins[0] + 1, ins[1], ins[2], ins[3] + 1),
                ]
                dp[i][j] = min(candidates, key=lambda t: t[0])

    _, subs, dels, ins = dp[n][m]
    wer = (subs + dels + ins) / n

    ref_nums = {x.replace(" ", "").replace(",", "") for x in _NUMBER_RE.findall(reference)}
    hyp_norm = hypothesis.replace(" ", "").replace(",", "")
    preserved_nums = {num: (num in hyp_norm) for num in sorted(ref_nums)}

    ref_neg = len(_NEGATION_RE.findall(reference))
    hyp_neg = len(_NEGATION_RE.findall(hypothesis))

    return WERResult(
        reference_words=n,
        substitutions=subs,
        deletions=dels,
        insertions=ins,
        wer=round(wer, 4),
        preserved_numbers=preserved_nums,
        preserved_negations=min(ref_neg, hyp_neg),
        reference_negations=ref_neg,
    )

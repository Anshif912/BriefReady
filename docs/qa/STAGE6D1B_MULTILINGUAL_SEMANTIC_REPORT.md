# Stage 6D.1B — Multilingual Semantic & Cross-Script Verification Report

**Branch:** `develop/v2` · **Date:** 2026-12-31

## 1. Multi-Layer Architecture (`backend/app/utils/multilingual_verify.py`)

- **Layer A (Exact source verification):** Strict verbatim UTF-16 offset round-trip (`locate_and_verify_quote`); failed Layer A can **never** be overridden by AI.
- **Layer C (Deterministic concept + negation guard):** EN/HI/TA/Hinglish/Tanglish glossary + explicit negation polarity check (`नहीं`, `தேவையில்லை`, `do not`, `excluded`, `not required`, etc.). Fixed false negation conflict on `"without creating an account"` (Guest checkout).
- **Layer D (Batched bounded semantic verifier):** Single batched Gemini call (≤ 20 items, `12s` timeout) invoked *only* for cross-script `weak_lexical_match` candidates.
- **Layer E (Conservative classification):** Promotes only when Layer D returns `supported` AND Layer C finds zero negation conflicts; otherwise retains `unclear` for human review.

## 2. Before vs After Live Measurement (`ML-02` Hindi vs `ML-01` English)

| Metric | Stage 6C (`ML-02` HI) | Stage 6D.1B (`ML-02` HI) | Reference (`ML-01` EN) |
|---|---|---|---|
| Domain | `ecommerce` | `ecommerce` | `ecommerce` |
| Exact UTF-16 quotes | `7/7` | `7/7` | `7/7` |
| Confirmed / Unclear / Missing | `2 / 5 / 2` | **`3 / 4 / 2`** | `3 / 3 / 4` |
| Project Readiness Score (PRS) | `24` | **`34`** | `35` |
| `R-01` (Devanagari online store) | `weak_lexical_match` (downgraded) | **Confirmed (`layer_d_batched+supported_concept`)** | Confirmed |
| `R-04` (`गेस्ट चेकआउट`) | `weak_lexical_match` | Caught false `"without"` conflict → fixed in `multilingual_verify.py` & regression-tested | Confirmed |
| Translated HI `"To be confirmed"` | Left English (`"To be confirmed"`) | **`"पुष्टि शेष"`** (live-verified `fallback=False`) | `"To be confirmed"` |

## 3. Adversarial Negation Tests

- `"हमें मोबाइल ऐप नहीं चाहिए।"` vs `"Mobile app required"` → **`negation_conflict`** (blocked from confirmation).
- `"हमें मोबाइल ऐप नहीं चाहिए।"` vs `"Mobile app excluded"` → **`supported_concept`**.
- `"மொபைல் செயலி தேவையில்லை."` vs `"Mobile app required"` → **`negation_conflict`** (blocked from confirmation).
- `"மொபைல் செயலி தேவையில்லை."` vs `"Mobile app excluded"` → **`supported_concept`**.
- `"गेस्ट चेकआउट"` vs `"Customers complete purchases without creating an account."` → **`supported_concept`**.

## 4. Residual Limitations

- Pure Devanagari quotes whose verifier call fails or returns `insufficient_evidence` stay conservatively `unclear` for human review (no false confirmation).
- Full EN/HI/TA parallel trio re-measurement will run again during Stage 6D.2 / 6E.

# BriefReady Stage 6C — Multilingual Architecture & Verification Report

**Branch:** `develop/v2`
**Date:** 2026-12-31
**Target languages:** English (`en`, default), Hindi (`hi`), Tamil (`ta`), plus mixed-language requests (`hi-en` Hinglish, `ta-en` Tanglish).

## 1. Architecture Summary

Three independent language controls are exposed in the header `LanguageSelector` popover (and inline input hint on `/request` + brief output language on `/brief`):

1. **Interface language (`en` / `hi` / `ta`):** Zero-dependency static typed dictionaries in `frontend/src/i18n/{en,hi,ta}.ts` with runtime English fallback and dev-mode missing-key warnings. Switching interface language persists only the 2-letter code (`briefready_ui_lang`), updates `<html lang="...">`, **never calls any AI endpoint**, and **never modifies requirements, weights, dependencies, PRS, or RRPA**.
2. **Input language hint (`auto` / `en` / `hi` / `hi-en` / `ta` / `ta-en`):** Optional hint forwarded in `POST /api/v1/analyze` (`inputLanguage`) while keeping `projectRequest.rawText` verbatim and computing UTF-16 code-unit offsets on the backend.
3. **Brief output language (`en` / `hi` / `ta`):** Explicit user-triggered `POST /api/v1/translate` (`backend/app/services/translation_service.py`) using task-specific Gemini credentials (falling back to primary Gemini → Groq → untranslated canonical passthrough). Results are cached per session in `BriefPage.tsx` and keep canonical IDs, statuses, evidence quotes, weights, dependencies, and readiness scores completely separate and immutable.

### Typography & PDF Script Support

- `frontend/index.html` loads `Manrope`, `Newsreader`, `Noto Sans Devanagari`, and `Noto Sans Tamil`.
- `frontend/src/styles/index.css` declares `--font-sans` and `--font-serif` with both Indic script fallbacks so Devanagari matras, Tamil pulli/conjuncts, Latin text, `₹`, and color emoji render cleanly on screen and in A4 print PDFs.
- `BriefPage.tsx` defaults **"Original client request (verbatim source)"** appendix **ON** whenever `rawText` contains Devanagari (`\u0900-\u097F`) or Tamil (`\u0B80-\u0BFF`) characters.

## 2. Live Multilingual Support Matrix (Measured, Not Claimed Universal)

| Test Case | Language | Provider / Latency | Domain | UTF-16 Exact Quotes | PRS (Actual / Manual Expected) | Notes |
|---|---|---|---|---|---|---|
| `ML-01` | English (`en`) | `gemini` (`gemini-3.5-flash-lite`), `6,958 ms` | `ecommerce` | `7/7` | `35 / 35` (exact) | `slot_capacity_leak=False`; mobile app excluded (`excl=True`) |
| `ML-02` | Hindi (`hi`) | `gemini` (`gemini-3.5-flash-lite`), `6,819 ms` | `ecommerce` | `7/7` | `24 / 24` (exact) | Pure Devanagari quotes conservatively flagged `weak_lexical_match` (only `300` & `Razorpay` stayed `confirmed`) — honest safety guard |
| `ML-06` | Tamil + English (`ta-en`) | `gemini` (`gemini-3.5-flash-lite`), `6,116 ms` | `education_platform` | `7/7` (incl. `😊`) | `54 / 54` (exact) | `missing_budget_gap=True` despite `₹100` fee; `inv_leak=False`; bilingual `w=4`; QR excluded |
| `ML-02 → hi` | Hindi translation | `gemini`, `5,651 ms`, `fallback=False` | — | IDs preserved | Immutable | Preserved `300`, `1.5`, `Razorpay`; `"To be confirmed"` remained conservative |
| `ML-06 → ta` | Tamil translation | `gemini`, `5,659 ms`, `fallback=False` | — | IDs preserved | Immutable | Preserved `100`, `2027`, `QR`; natural Tamil phrasing |

## 3. Multilingual Dataset Coverage (`15` Fixtures)

[multilingual_eval_dataset.json](file:///C:/BriefReady/backend/tests/fixtures/multilingual_eval_dataset.json) covers `ML-01`–`ML-15`: EN/HI/TA parallel trio, Hindi clinic booking, Hinglish restaurant booking, Hindi event registration, Tanglish inventory management, multilingual portfolio, multi-amount finances (`₹100`, `₹50`, `2%`, `₹1,200`, `₹80`, undecided build budget), mandatory bilingual + WCAG 2.1 AA + RBAC, explicit exclusions, conflicting requirements, relative deadlines, Devanagari combining marks + Tamil + emoji UTF-16 round-trips, and recalculation invariance.

**Scope note:** All 15 cases are verified in deterministic offline tests (UTF-16 offsets, language detection, domain classification, financial parsing, importance weights); live Gemini calls were intentionally limited to 3 extraction calls + 2 translation calls (`5` total) to conserve free-tier quota.

## 4. A4 PDF Visual Inspection (Edge + PyMuPDF `fitz`)

| PDF Artifact | Pages | Extracted Chars / Page | Blank Pages | Visual Inspection (`read_file` PNGs) |
|---|---|---|---|---|
| `brief_en_ml01.pdf` | 4 | `[1034, 1170, 1509, 994]` | No | Crisp serif/sans, clean spacing, olive/sage badges, zero chrome |
| `brief_hi_ml02.pdf` | 4 | `[813, 965, 1244, 1039]` | No | Crisp Devanagari matras (`प्रोजेक्ट विनिर्देश फ़ोलियो`, `पुष्ट स्रोत`, `₹1.5 लाख`), zero tofu, verbatim Hindi appendix on p4 |
| `brief_ta_ml06.pdf` | 4 | `[1137, 996, 1335, 955]` | No | Crisp Tamil glyphs (`தமிழ் நிகழ்வு பதிவு`, `உறுதிப்படுத்தப்பட்ட ஆதாரம்`, `₹100`), color `😊`, verbatim Tamil appendix on p4 |

**Visual defect found & fixed during inspection:** `Project objectives` bullets and `Deliverables checklist` labels still showed English titles in the first HI/TA PDF pass. Fixed in `BriefPage.tsx` by looking up `reqTranslationMap` for both lists while keeping canonical requirement IDs and checkboxes intact.

## 5. Known Multilingual Limitations

1. **Cross-script lexical overlap:** When Gemini produces English summaries for pure Hindi/Tamil quotes, `evidence.py`'s lexical check flags those quotes as `weak_lexical_match` and keeps them `unclear` for human review. (Safe, conservative, avoids silent false confirmations, but lowers initial PRS on pure non-Latin requests compared to English equivalents.)
2. **Translator proper-noun/status handling:** On `ML-02 → hi`, `"To be confirmed"` and the English fixture title `"Hindi e-commerce (parallel trio)"` were kept in English. Future prompt tuning can explicitly map `"To be confirmed"` to `"पुष्टि शेष"` / `"உறுதிப்படுத்தப்பட வேண்டும்"`.
3. **Hindi/Tamil domain keyword coverage:** Core financial, clinic, restaurant, event, and e-commerce terms are supported in `text.py` and `financial.py`, while niche regional slang and arbitrary Indic scripts (Telugu, Malayalam, Kannada, Bengali) are not yet validated.
4. **Live Groq multilingual check:** Not repeated in Stage 6C to conserve quotas; verified via mocked fallback tests and `v1.0.0` production baseline.

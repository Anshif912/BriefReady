# Stage 6E — Multilingual Verification Report (EN / HI / TA)

**Date:** December 31, 2026  
**Branch:** `develop/v2`

## 1. Live Extraction & Cross-Script Evidence Parity (Bounded Smoke)

| Language Input | Provider / Model | Latency | Req Count | Confirmed | Excluded | PRS | Exact UTF-16 Quotes | Layer D Verdicts | Domain |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| **English** (`SC-A` furniture store) | `gemini` (`gemini-3.5-flash-lite`) | `7,625 ms` | `13` | `4` | `1` | `37` | **`7/7`** | — *(same-script)* | `ecommerce` |
| **Hindi** (clinic booking, 5 depts) | `gemini` (`gemini-3.5-flash-lite`) | `10,688 ms` | `8` | `2` | `1` | `26` | **`5/5`** | `["contradicted","supported","supported"]` | `general_software` *(no restaurant leakage!)* |
| **Tamil-English** (college event, `₹100`, `😊`) | `gemini` (`gemini-3.5-flash-lite`) | `4,655 ms` | `10` | `4` | `0` | `38` | **`6/6`** | — | `education_platform` |

*PRS differs naturally across requests because the three scenarios cover distinct domains and specificity levels — scores are NOT forced equal across languages.*

## 2. Live Brief Output Translation & Uncertainty Prefixes

| Target | Provider | Latency | Fallback? | Translated Uncertainty Prefix |
|---|---|---:|---|---|
| **Hindi (`hi`)** | `gemini` | `3,436 ms` | **`false`** | **`"पुष्टि शेष"`** (verified live) |
| **Tamil (`ta`)** | `gemini` | `6,438 ms` | **`false`** | **`"உறுதிப்படுத்தப்பட வேண்டும்"`** (verified live) |

## 3. UI Localization, Accessibility & Zero-AI Guarantee
- Static zero-dependency dictionaries (`frontend/src/i18n/{en,hi,ta}.ts`) cover navigation, errors, empty states, Recommend, What-If Lab, ScopeGuard, VoiceTrace English-only notice, and uncertainty labels.
- **Stage 6E update (`en.ts`):** Updated `voice.englishOnlyNotice` to state **`(real human accent evaluation pending)`** rather than claiming accents are already validated.
- Playwright `multilingual.spec.ts` passed on **both Chrome & Edge**: zero AI calls on EN/HI/TA UI switches, zero horizontal overflow across Hindi/Tamil layouts, zero serious/critical `axe-core` violations, verbatim non-English source appendix preserved.
- **Speech recognition boundary:** VoiceTrace supports **English speech (`en`) ONLY**. Hindi, Tamil, Hinglish, and Tanglish remain text-only workflows.
- **Residual P2 (`BLK-04`):** When the external Layer D semantic verifier is unavailable or ambiguous, cross-script Devanagari/Tamil quotes remain conservatively `unclear` pending human review (zero false confirmations).

# BriefReady v2.0 — Typography System

**Status:** Stage 6E.1 Refined Specification (`develop/v2`)  
**Families Retained:** `Newsreader` (editorial serif, optical size `6..72`, `400/500/600`) + `Manrope` (humanist UI sans, `400/500/600`) + `Noto Sans Devanagari` (`400/500/600`) + `Noto Sans Tamil` (`400/500/600`).

## 1. Script-Aware Optical Rules

- **Latin (`html[lang="en"]`):**
  - Display serif headlines (`Newsreader`) use restrained negative tracking (`-0.028em` hero, `-0.015em` page titles) and tight editorial leading (`1.04–1.18`).
  - Body/UI text (`Manrope`) strictly keeps `letter-spacing: 0` (never negative tracking below `16px`).
- **Indic Scripts (`html[lang="hi"]`, `html[lang="ta"]`):**
  - **`letter-spacing: 0 !important`** on ALL headings and UI labels — Latin negative tracking breaks ligatures/vowel signs in Devanagari and Tamil.
  - Tamil polysyllabic display titles use calibrated fluid scaling (`clamp(1.55rem, 2.8vw, 2.5rem)`) and generous leading (`1.32`) with `overflow-wrap: break-word` (eliminates the mid-word break `கோரிக்கைகளிலி / ருந்து` observed in the Stage 6E.1 baseline screenshot).
  - Hindi headings use `line-height: 1.32` to protect matras and top shirorekha clearance.

## 2. Type Scale

| Role | Family | Size | Line Height | Weight | Tracking (Latin) |
|---|---|---|---|---|---|
| Hero Headline (EN) | `Newsreader` | `clamp(2.35rem, 4.5vw, 3.85rem)` | `1.04` | `500` | `-0.028em` |
| Hero Headline (HI) | `Newsreader` / `Noto Sans Devanagari` | `clamp(1.8rem, 3.3vw, 2.95rem)` | `1.28` | `500` | `0` |
| Hero Headline (TA) | `Newsreader` / `Noto Sans Tamil` | `clamp(1.55rem, 2.75vw, 2.45rem)` | `1.34` | `500` | `0` |
| Page Title | `Newsreader` | `clamp(1.7rem, 2.4vw, 2.15rem)` | `1.18` | `500` | `-0.015em` |
| Document Heading | `Newsreader` | `20px–22px` | `1.26` | `500` | `-0.01em` |
| Verbatim Source Quote | `Newsreader` | `14px–14.5px` | `1.68` | `400` | `0` |
| Section Heading | `Manrope` | `15px–16px` | `1.38` | `600` | `0` |
| Body / Reading Copy | `Manrope` | `14.5px–15.5px` | `1.62–1.68` | `400` | `0` |
| Controls / Nav | `Manrope` | `13px–14px` | `1.4` | `500` | `0` |
| Secondary / Meta | `Manrope` | `12px–13px` | `1.45` | `400–500` | `0` |
| Analytical Numerals | `Manrope` (`tabular-nums`) | `26px–44px` | `1.02` | `500–600` | `-0.01em` |

## 3. Formatting Standards
- **Sentence case everywhere** — zero all-caps widely tracked section eyebrows.
- **Unicode mathematical subscripts** (`sᵢ = 1`, `sᵢ = 0`, `wᵢ`) in UI prose instead of raw ASCII underscores (`s_i`).
- **Tabular numerals (`tabular-nums`)** on all PRS scores, RRPA/ReRPA ranks, MRG/DUC metrics, SCE/DBR readouts, UTF-16 offsets, audio timestamps, and version IDs.
- **Reading measure:** Prose capped at `34rem–42rem` (~65–72 chars/line).

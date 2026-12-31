# BriefReady — Design System & Visual Direction

Established using **UI/UX Pro Max** (editorial minimalism, WCAG 2.1/2.2 contrast and focus rules, resilient compact UI) and prepared for post-build **Unslop** nine-pass auditing.

## 1. Creative Direction

- **Product:** BriefReady reviews incomplete client requests and links requirements verbatim to source evidence.
- **Character:** Editorial, grounded, exacting, calm.
- **World:** Archival drafting desk — pale linen paper, botanical olive ink, sage margin tints, and numbered specification folios.
- **Rich Moments:**
  1. Landing screen live editorial split-folio preview linking a real ambiguous client quote to an extracted requirement card.
  2. Split-view Requirement Review workspace with verbatim offset highlights, paired with the BriefReady Resolve dependency graph.
- **Signature Detail:** Folio section numerals (`R-01`, `Q-01`, `0–42`) with quiet hairline evidence underlines on source-linked phrases.

## 2. Colour Palette (Fixed Brand Tokens)

| Role | Token | Hex | Contrast Notes |
|---|---|---|---|
| Primary Olive | `--color-olive` | `#3D4B2D` | 9.1:1 vs `#FFFFFF`, 8.4:1 vs `#F5F7EF` |
| Primary Olive Hover | `--color-olive-hover` | `#313D24` | Darker state on press/hover |
| Pale Cream Canvas | `--color-cream` | `#F5F7EF` | Primary app background |
| Soft Sage Surface | `--color-sage` | `#DCE5D3` | Selected rows, active evidence tint, calm highlights |
| Soft Sage Muted | `--color-sage-soft` | `#EBF0E6` | Subtle table headers and quiet wells |
| Deep Ink | `--color-ink` | `#20291B` | 14.0:1 vs `#F5F7EF`, 15.2:1 vs `#FFFFFF` |
| Secondary Text | `--color-ink-secondary` | `#46523D` | 7.5:1 vs `#F5F7EF` |
| Muted Text | `--color-ink-muted` | `#5B6652` | 5.5:1 vs `#F5F7EF` (WCAG AA compliant) |
| Paper White | `--color-surface` | `#FFFFFF` | Document sheets and primary cards |
| Hairline Border | `--color-border` | `#D5DDD0` | Subtle olive-derived neutral divider |
| Strong Border | `--color-border-strong` | `#BAC5B2` | Inputs, buttons, interactive outlines |

### Restrained Semantic Status Colours

Status is **never** communicated by colour alone — every status badge combines a Lucide icon (`CheckCircle2`, `AlertTriangle`, `CircleSlash` / `FileQuestion`) + text label + restrained border/surface tint.

| Status | Ink | Surface | Border | Contrast (Ink on Surface) |
|---|---|---|---|---|
| **Confirmed** | `#254D2F` | `#E4EFE6` | `#B8CEBC` | ~8.5:1 |
| **Unclear** | `#75490C` | `#FBF1DC` | `#E0C796` | ~6.6:1 |
| **Missing** | `#842922` | `#F9E8E6` | `#DCBAB5` | ~6.7:1 |
| **To be confirmed (brief field)** | `#75490C` | `#FBF1DC` | `#E0C796` | ~6.6:1 |

### Source Evidence Highlight Tokens

- **Confirmed phrase (resting):** subtle bottom underline `#6A8F6E`, hover tint `#E8F1E8`.
- **Confirmed phrase (active/selected):** fill `#DCE5D3`, bottom border `2px solid #254D2F`.
- **Unclear / ambiguous phrase (resting):** subtle dashed bottom underline `#B78637`, hover tint `#FAF0D7`.
- **Unclear / ambiguous phrase (active/selected):** fill `#F5E2B8`, bottom border `2px solid #75490C`.

## 3. Typography (Strictly 2 Font Families)

1. **Editorial Serif:** `Newsreader` (Google Fonts, optical size 6..72, weights `400`, `500`, `600`, upright only — no italic emphasis). Reserved for the landing hero headline, major page titles, brief document title, and brand wordmark.
2. **Interface Sans-Serif:** `Manrope` (Google Fonts, weights `400`, `500`, `600`, `font-variant-numeric: tabular-nums` for scores, counts, offsets, priority ranks, and IDs). Used across navigation, body copy, labels, requirement cards, forms, tables, and controls.

### Scale

| Use | Family | Size | Line Height | Weight | Tracking |
|---|---|---|---|---|---|
| Hero Headline | Newsreader | `clamp(2.25rem, 4.4vw, 3.625rem)` | `1.06` | `500` | `-0.02em` |
| Page Title | Newsreader | `clamp(1.75rem, 2.6vw, 2.125rem)` | `1.15` | `500` | `-0.015em` |
| Document Heading | Newsreader | `1.375rem` (22px) | `1.25` | `500` | `-0.01em` |
| Section Heading | Manrope | `1rem` (16px) | `1.4` | `600` | `0` |
| Body / Reading Copy | Manrope | `0.9375rem` (15px) | `1.6` | `400` | `0` |
| Dense UI / Controls | Manrope | `0.875rem` (14px) | `1.45` | `500` | `0` |
| Secondary / Meta | Manrope | `0.8125rem` (13px) | `1.45` | `400` | `0` |
| Small Label / Status | Manrope | `0.75rem` (12px) | `1.35` | `500` | `0.01em` |

Sentence case is used everywhere; avoid uppercase widely tracked labels and never use negative tracking below `16px`.

## 4. Spacing, Radii, Elevation & Motion

- **Grid:** Strict 4px scale (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`).
- **Radii:**
  - Tags / badges / small chips: `4px`–`6px`
  - Controls / inputs / buttons: `8px`
  - Cards: `10px`
  - Main panels / document sheet: `12px`
- **Elevation:** Flat hairline borders (`1px solid #D5DDD0`) by default; subtle neutral shadow only on popovers or raised document folio (`0 1px 2px rgba(32, 41, 27, 0.05)`). Zero glows, zero glassmorphism, zero hue gradients.
- **Motion:** Single curve `cubic-bezier(0.22, 1, 0.36, 1)`. Transitions target `color`, `background-color`, `border-color`, `opacity`, and `transform` only (`150ms` hover/press, `220ms` drawer/panel). Respect `@media (prefers-reduced-motion: reduce)`.
- **Focus States:** `:focus-visible` uses a crisp `2px solid #3D4B2D` outline with `2px` offset. Sticky headers use `scroll-padding-top` so keyboard focus is never obscured (WCAG 2.2 AA).

## 5. Brand Mark (Original SVG)

A minimal geometric mark rendered in flat `#3D4B2D`: a crisp vertical document page with a folded top-right corner, two horizontal requirement bars, and a verified corner check bracket anchored to the lower-left bar — uniting *project document*, *evidence verification*, and *clarity*. No sparkles, gradients, or rounded orbs.

## 6. Anti-Patterns Explicitly Avoided

- No purple/blue gradients, glowing orbs, or glassmorphism.
- No decorative emojis in navigation, labels, badges, or headings.
- No fake statistics, testimonials, or customer logos.
- No chatbot bubble layout for the request workspace.
- No fabricated quotes on `Missing` requirements.
- Single icon set (`lucide-react`), consistent `16px`/`18px` sizing and `1.75` stroke weight.
- Safe text rendering only (zero `dangerouslySetInnerHTML`).

## 7. Responsive Breakpoints

- **Mobile (`375px`):** Single column stack, compact hamburger drawer navigation, tabbed Original Request / Requirements switcher on the Review screen so neither pane clips or overflows horizontally.
- **Tablet (`768px`):** Balanced 2-column grids where appropriate; full-width review split or stacked toggle; horizontal scroll containment on wide graphs with readable list alternative.
- **Desktop (`1024px`–`1440px+`):** Persistent 6-stage stepper header, asymmetric hero split, sticky left original-request document paired with scrollable right requirements panel (`minmax(0, 1fr)` grid tracks to avoid overflow).

## 8. Print / PDF Styling

`@media print` hides navigation chrome, buttons, and filter bars, renders `#FFFFFF` background with `#20291B` ink, preserves `"To be confirmed"` tags with borders, avoids splitting cards across page breaks (`break-inside: avoid`), and prints the final Project Brief cleanly as a standalone folio.

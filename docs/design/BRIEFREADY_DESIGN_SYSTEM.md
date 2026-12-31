# BriefReady v2.0 — Design System Specification

**Status:** Stage 6E.1 Refined Design System (`develop/v2`)  
**Guidance Applied:** `ui-ux-pro-max` (editorial minimalism, WCAG 2.1/2.2 contrast, balanced headings, reduced motion) + `unslop` (Damir Sokolovsky, CC BY 4.0 — 9-pass craft refinement)

## 1. Creative Direction (Five-Line BriefReady Anchor)

- **Product:** BriefReady verifies incomplete or ambiguous client software requests against verbatim source evidence before teams commit to scope, deadlines, or budgets.
- **Character:** Editorial, exacting, calm, grounded.
- **World:** Archival drafting desk — pale linen cream canvas (`#F5F7EF`), crisp specification paper (`#FFFFFF`), botanical olive ink (`#3D4B2D`), sage margin wells (`#DCE5D3`), hairline ledger rules (`#D5DDD0`).
- **Signature Moments:**
  1. Interactive split-folio landing preview linking verbatim client phrases to structured requirement rows, paired with the hairline-divided five-module capability ledger.
  2. Split-view Requirement Review verbatim quote folio paired with the balanced NetworkX dependency map.
- **Signature Detail:** Folio reference numerals (`R-01`, `Q-R-06`, `offsets 303–371`, `V1 → V2`) in tabular figures paired with olive hairline underlines strictly on source-linked phrases.

## 2. Semantic Color Tokens

### Brand & Surface Ramp (Fixed Identity)

| Role | Token | Hex | Usage |
|---|---|---|---|
| Page canvas | `--color-cream` | `#F5F7EF` | Primary viewport background |
| Primary sheet | `--color-surface` | `#FFFFFF` | Document folios, inputs, active cards |
| Quiet well | `--color-sage-soft` | `#EBF0E6` | Active nav, subtle headers, metadata wells |
| Margin tint | `--color-sage` | `#DCE5D3` | Active evidence highlight, active step |
| Primary ink | `--color-ink` | `#20291B` | Titles, body emphasis, primary values (~14:1 on cream) |
| Secondary ink | `--color-ink-secondary` | `#46523D` | Prose, descriptions (~7.5:1 on cream) |
| Muted ink | `--color-ink-muted` | `#5B6652` | Offsets, IDs, captions (~5.5:1 on cream, WCAG AA) |
| Hairline border | `--color-border` | `#D5DDD0` | Ledger dividers, quiet card outlines |
| Strong border | `--color-border-strong` | `#BAC5B2` | Interactive controls, folio sheets |
| Primary accent | `--color-olive` | `#3D4B2D` | Primary actions, active indicator, focus rings |
| Accent hover | `--color-olive-hover` | `#313D24` | Primary hover state |
| Accent active | `--color-olive-active` | `#27311C` | Primary press state |

### Semantic Status & Domain Roles

| Meaning | Ink | Surface | Border | Rule |
|---|---|---|---|---|
| **Confirmed** | `#254D2F` | `#E4EFE6` | `#B8CEBC` | Always paired with icon + text |
| **Unclear / To be confirmed** | `#75490C` | `#FBF1DC` | `#E0C796` | Dashed underline on source phrases |
| **Missing / Critical blocker** | `#842922` | `#F9E8E6` | `#DCBAB5` | Never invents source quotes |
| **Excluded / Optional** | `#46523D` | `#F5F7EF` | `#BAC5B2` | Dashed outline; outside PRS |
| **Hypothetical (What-If)** | `#3D4B2D` | `#EBF0E6` | `#3D4B2D/45` | Dashed border; distinct from actual PRS |

### Explicitly Forbidden Patterns
- Zero purple/indigo/blue gradients, gradient text, radial glow blobs, glassmorphism, or neon borders.
- Zero emoji icons in navigation, labels, badges, or headings.
- Single icon family (`lucide-react`), consistent `strokeWidth={1.65–1.75}`, zero sparkle (`Sparkles`) icons for AI actions.

## 3. Spacing, Radii & Elevation Discipline
- **4px spacing grid:** `4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`.
- **Flat-first hierarchy:** Use ledger hairlines (`border-b`) and whitespace before adding nested bordered cards inside cards (applied across `BriefPage`, `RequirementCard`, `RecommendationsPage`, and `LandingPage`).
- **Nested radii:** Badges `5–6px`, controls/inputs/buttons `8px`, cards `10px`, main sheets/folios `12px`.
- **Neutral elevation only:** `--shadow-sheet` (`0 1px 2px rgba(32, 41, 27, 0.05)`) and `--shadow-popover` (`0 8px 24px rgba(32, 41, 27, 0.08)`).
- **Print / PDF:** `@media print` forces pure `#FFFFFF` surface, `#20291B` ink, `opacity: 1 !important`, `transform: none !important`, and hides all navigation/interactive chrome.

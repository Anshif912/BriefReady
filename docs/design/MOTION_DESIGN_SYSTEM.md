# BriefReady v2.0 — Motion Design System

**Status:** Stage 6E.1 Refined Specification (`develop/v2`)  
**Implementation:** Pure lightweight CSS transitions & keyframes in `frontend/src/styles/index.css` (**zero added animation bundle weight**).

## 1. Principles
- **Restrained & purposeful:** Motion communicates hierarchy, continuity, and state transitions — never decorative loops or attention traps.
- **Compositor-only properties:** Animate `transform`, `opacity`, `color`, `background-color`, and `border-color` strictly. Never animate `width`, `height`, `top`, `left`, margins, or large blurs, and avoid `transition-all`.
- **Immediately usable & fail-safe:** Hero controls and links remain clickable from frame 0; content stays readable if animations are paused or disabled.
- **Zero fake telemetry:** Never animate scores from invented starting numbers or simulate fake AI progress bars.

## 2. Motion Tokens

| Token | Value | Purpose |
|---|---|---|
| `--ease-editorial` | `cubic-bezier(0.22, 1, 0.36, 1)` | Single calm ease-out curve across the entire app |
| `--duration-fast` | `140ms` | Hover, press (`scale(0.98)`), toggle feedback |
| `--duration-std` | `200ms` | Menus, popovers, inline expansion, active nav hairline |
| `--duration-enter` | `300ms` | Route-view arrival & workspace state reveal (`8px` rise) |
| `--duration-hero` | `400ms` | First-load landing choreography (`10px` rise, `50ms` stagger, ≤ 5 steps) |

## 3. Applied Choreography
1. **Landing First-Load Entry (`hero-enter`):**
   - Headline (`0ms`) → supporting copy (`50ms`) → CTAs (`105ms`) → trust strip (`155ms`) → live `ProductPreview` folio (`120ms`, `9px` settle). Uses **frame-0 `opacity: 1` + compositor `transform: translateY(9px → 0)`** so WCAG AA contrast (`>= 4.5:1`) and instant LCP hold from the very first painted frame (eliminating mid-fade contrast dips caught by `axe-core`).
2. **Workspace Route Transitions (`route-enter`):**
   - Keyed inner wrapper `<div key={pathname} className="route-enter">` inside `<main>` (`opacity: 0.96 → 1`, `translateY(5px → 0)`, `250ms`). **`WorkspaceProvider`, `Header`, and `Footer` never remount** — preserving all drafts, form values, scenarios, snapshots, and revision IDs.
3. **Active Navigation Indicator:**
   - Crisp `2px` solid olive bottom hairline beneath the active primary nav link using `transform: scaleX(...)` transition (`180ms`).
4. **Loading Skeletons:**
   - Layout-matched quiet neutral placeholders (`RouteLoadingFallback`) without distracting strobe/bounce; strictly zero `animate-pulse` on decorative cards.
5. **Reduced Motion & Print Overrides:**
   - `@media (prefers-reduced-motion: reduce)` collapses all animation & transition durations to `0.01ms` and disables smooth scroll.
   - `@media print` forces `opacity: 1 !important; transform: none !important; animation: none !important;` so no print/PDF page ever renders hidden or mid-transition text.

# 04b — src/styles.css (global styles)

Audited: 2026-10-10 | File: src/styles.css (6 KB)

---

## CSS-01 — P1 — No safe-area, overscroll, tap-highlight or touch-action rules (web layer is desktop-style)
- Missing in `@layer base`: `padding: env(safe-area-inset-*)` tokens, `overscroll-behavior: none` on html/body, `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation` on buttons (removes 300 ms tap delay / accidental double-tap zoom), `user-select: none` on controls/HUD, `-webkit-touch-callout: none`.
- Effect on Android WebView: grey tap flashes on every button, edge glow/rubber-band when dragging panels, long-press text selection popping up on HUD numbers, double-tap-zoom on the map UI.
- Fix: add to base layer:
  ```css
  :root{--sat:env(safe-area-inset-top,0px);--sar:env(safe-area-inset-right,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px);--tap:48px}
  html,body{height:100%;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}
  button,[role=button],a,select,input{touch-action:manipulation}
  .no-select{user-select:none;-webkit-touch-callout:none}
  ```
- Status: OPEN

## CSS-02 — P1 — `100%` / viewport height strategy not WebView-safe
- `html, body, #root { height: 100% }` — there is no `#root` element in TanStack Start (React renders into `<body>`); several components use `min-h-screen` (= 100vh) which on Android includes/excludes system bars inconsistently and ignores soft keyboard.
- Fix: use `100dvh` (`h-dvh`, `min-h-dvh` in Tailwind 4) everywhere; remove `#root`.
- Status: OPEN

## CSS-03 — P1 — Map tooltips designed for mouse hover (unusable on touch)
- `.leaflet-tooltip.custom-tooltip { pointer-events:auto !important }` with comment "Enable mouse hover & scrolling inside the tooltip!" and padding 0 (rich cards inside).
- Problem: Leaflet tooltips open on `mouseover`; on touch devices they open only after a tap in some versions and vanish on next tap, and you cannot scroll inside. Any information shown only in tooltips (airport weather cards, etc.) is hard/impossible to read on tablets/phones.
- Fix: Replace hover tooltips with tap-to-open bottom sheet / popup (`Popup`) or a side "Details" panel. Verify usage in MapShell (07).
- Status: OPEN — NEEDS-VERIFY in 07

## CSS-04 — P1 — Zoom controls and map UI far below touch size
- `.leaflet-control-zoom a` default is 30x30 px; custom attribution text 10px.
- Fix: `.leaflet-control-zoom a{width:48px;height:48px;line-height:48px;font-size:22px}`; hide zoom buttons on touch (pinch is the norm) or move to safe location; keep attribution legible (>=11px) but collapsed.
- Status: OPEN

## CSS-05 — P1 — Expensive effects that will drain battery / cause jank on Android
- `.marker-pulse` animates `box-shadow` infinitely (repaint every frame, per marker; 20+ airport markers on screen).
- `.gibs-hazardous-clouds { filter:url(#cbtcu-filter); animation: cbtcu-pulse infinite }` and `.gibs-remove-black { filter:url(#gibs-remove-black-filter) }` — SVG filters applied to full-screen satellite tile layers are among the slowest operations in Android WebView (CPU rasterisation, no GPU). Will drop to a few FPS on mid-range tablets. If the `<filter>` element with that id is not present in the DOM the effect silently does nothing (NEEDS-VERIFY where filters are defined).
- Fix: Animate `transform`/`opacity` only (pseudo-element ring that scales), stop animations when tab hidden or when >10 markers; replace SVG filter with canvas pre-processing once per tile (tile `createTile` hook) or server/CSS-free approach (e.g. use GIBS layer variants that already have transparent background — `Transparent` imagery layers) and make hazard pulse optional (battery-saver).
- Status: OPEN

## CSS-06 — P2 — No `prefers-reduced-motion`, no night/red cockpit mode, no brightness theme
- Only one dark theme; `.dark` block is a dead duplicate (`@custom-variant dark` unused). Aviation tablets need: Day / Night / Red (NVG-friendly) themes and a dim slider; pure white text `oklch(0.96)` is too bright for night flying.
- Fix: Theme tokens `[data-theme=day|night|red]`; respect `prefers-reduced-motion: reduce` (disable pulses/animate-in).
- Status: OPEN

## CSS-07 — P2 — Overuse of `!important` for Leaflet theming
- ~20 `!important` declarations (zoom, attribution, popup, tooltip). Fragile; will fight with any future component styling.
- Fix: Scope via `.sky-map .leaflet-…` selectors with sufficient specificity; remove `!important`.
- Status: OPEN

## CSS-08 — P2 — Both `leaflet.css` and `maplibre-gl.css` imported globally (all routes incl. settings)
- Costs bytes on every load; see CFG-11 about dropping one engine.
- Status: OPEN

## CSS-09 — P3 — `.panel-scroll` styles only `::-webkit-scrollbar` 6px thumb; there is no `scrollbar-none` utility defined here although `settings.tsx` uses `scrollbar-none` (Tailwind 4 has none) → the settings tab strip shows an ugly scrollbar on Android WebView
- Fix: define `.scrollbar-none{scrollbar-width:none}.scrollbar-none::-webkit-scrollbar{display:none}` or use `[&::-webkit-scrollbar]:hidden`.
- Status: OPEN (closes SHELL-19)

## CSS-10 — P3 — Hard-coded brand-ish colours inside Leaflet overrides (oklch literals repeated) instead of tokens
- Status: OPEN

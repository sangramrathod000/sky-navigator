# 10 — MOBILE UX / DESIGN SYSTEM

Audited: 2026-10-10 (session 3) | Files read in full: components/ui/DraggablePanel.tsx, ui/button.tsx, ui/input.tsx, hooks/use-mobile.tsx, hooks/useMeasurementUnits.ts. Cross-file observations come from the panels audited in 08a-08d (those files are the evidence for the "app-wide" items). IDs: `UX-xx`.
Limit: the Filesystem tool only matches file NAMES, so "is shadcn component X used anywhere" could not be grepped (marked NEEDS-VERIFY). The shadcn files (47 files, ~160 KB) are generated library code and were not reviewed line by line.

## UX-01 — P1-SAFETY — A saved panel position can park a panel permanently off-screen
- `DraggablePanel` keeps `position` as a CSS `translate(x,y)` OFFSET from wherever the panel's own CSS anchors it (e.g. `bottom: stripOffset + 12`). The clamp is `±(window size - 40)` on that offset, not on the real on-screen rect (the `rect/halfWidth/halfHeight/minVisible` code computes values and never uses them), so a panel can be dragged almost one full screen away. The offset is saved per `id` in localStorage and restored on every start - same value in portrait/landscape and on a different device size, and not re-validated against the current viewport or `stripOffset`.
- Recovery is a double-click on the 12 px handle ("Double-click to reset"), which is itself off-screen, and double-tap on touch is unreliable. Panels affected include `selected-point-info` (winds at aircraft) and `map-legend`; a crew member can lose the in-flight wind panel with no way back except clearing app data.
- Fix: clamp using `getBoundingClientRect()` against the viewport (keep >= 48 px of handle visible), re-clamp on `resize`/orientation change, key saved state by orientation, add a visible "reset panels" action in settings/menu.
- Status: OPEN

## UX-02 — P1 — Fixed pixel height with `overflow-hidden` clips content (no scroll)
- When `defaultWidth` is given, `size` becomes `{width, height: defaultHeight || 300}` and the content wrapper is `overflow-hidden min-h-0`. The winds table in the selected-point panel (7+ altitude rows) can exceed 300 px (cap `maxHeight` 400) and is cut off, with no scrollbar. The clipped size is persisted. Max sizes (600 x 800 px) exceed a 360 x 640 dp phone screen.
- Fix: content wrapper `overflow-auto`, height `auto` with `max-height: calc(100dvh - safe-area - 96px)`, don't persist size on phones.
- Status: OPEN

## UX-03 — P1 — Handles are too small for touch; dragging is only from a 12 px strip
- Drag handle `h-3` (12 px), resize grip 16 x 16 px with an 8 px icon at 40 % opacity; guideline is >= 44-48 dp. In a vibrating cockpit the panels cannot be moved/resized reliably. Resize `onTouchStart` calls `preventDefault()` inside React's passive touch listener (ignored + console warning); window `touchmove` is added with `{passive:false}` correctly.
- Fix: 40-48 px grab bar, or bottom-sheet pattern on phones (snap points: peek/half/full) instead of free-floating panels.
- Status: OPEN

## UX-04 — P2 — Performance and listener hygiene in DraggablePanel
- `localStorage.setItem` runs inside a `useEffect` on every `position` change = a synchronous storage write at pointer-move rate (~60/s) while dragging, plus a full re-render of the panel's children (winds/legend) per move; use a ref + `requestAnimationFrame` for the transform and save on drag end.
- Unmount cleanup effect has `[]` deps, so it removes the listener functions from the FIRST render; listeners registered by a later render's closures are not removed if the panel unmounts mid-drag (leak + `setState` on unmounted component).
- `useState` initialisers read localStorage in render: SSR/client mismatch (hydration warning) and `transition` reads `dragStartRef.current` during render. `pointerEvents: "all"` is an SVG-only value (no effect on HTML). Unused prop `hasHeaderDragOnly`; comments like "premium feature".
- Status: OPEN

## UX-05 — P1 — Touch-target sizes and type scale are below Android guidance across the app
- Design tokens: `Button` default `h-9` (36 px), `sm` 32 px, `icon` 36 px; `Input` `h-9`. In the panels most controls are smaller (`h-7` 28 px inputs, `h-5`/`p-1` 20 px icon buttons, 4 px sliders) and a lot of text is `text-[9px]`/`[10px]`/`[11px]` (e.g. FlightPlanPanel, AircraftParametersPanel, FlightParamStrip). Android font-scale settings and sunlight glare make 9-11 px unreadable; adjacent destructive buttons (delete/clear) sit 20 px apart (FPS-21).
- Fix: define tokens `--tap: 48px`, min text 12 px (14 px for flight data), enlarge `Button` sizes and add a `touch` variant; no destructive control within 8 px of a frequent one.
- Status: OPEN

## UX-06 — P1 — Breakpoint logic treats a phone in landscape as a desktop
- `useIsMobile()` = `window.innerWidth < 768` (first render returns `false` then flips: flash/hydration). A phone in landscape is ~800-930 px wide -> "desktop" layout: `w-[320px]` left sidebar + `w-[340px]` flight-plan aside + fixed panels leave a ~150-250 px strip of map. Cockpit tablets are usually landscape; phones are used landscape on yokes/kneeboards.
- Fix: layout by available size/orientation and pointer type (`(pointer: coarse)`, `max-height`), single place for panel docking rules (e.g. side panel becomes a sheet when map width < 480 px).
- Status: OPEN

## UX-07 — P1 — Too many overlapping floating layers during flight, no collision management
- In flight the map can carry at once: layer panel, selected-point/winds panel, legend, cache button, ProximityPanel, FlightParamStrip, InFlightWeatherPanel, DirectTo popup, LiveFlightHUD/ActualFlightHUD, offline banner and the 3-dot menu. Each is positioned independently (`bottom: stripOffset + n`, absolute px, draggable); only the strip height is shared (`stripOffset`). On a 360 x 640 screen they overlap and hide the map and each other.
- Fix: one overlay manager/layout (docked regions: top status, bottom strip, one expandable side/bottom sheet), priority rules (alerts > flight data > weather > legend), persistent "hide secondary panels" toggle.
- Status: OPEN

## UX-08 — P1 — Hand-rolled modals bypass the shadcn Dialog/Sheet/Drawer (no focus, Esc, back button, keyboard handling)
- Aircraft modal, marker modal (FlightPlanPanel, FPS-14), GPS consent (WeatherApp) and others are `createPortal(<div class="fixed inset-0 ...">)`. None has a focus trap, `role="dialog"`/`aria-modal`, Esc or backdrop close, scroll lock, or Android back-button handling (NEEDS-VERIFY there is a Capacitor `App.backButton` listener at all - on a WebView the default back action exits/leaves the screen while a modal is open). `fixed inset-0` + soft keyboard: without `interactive-widget=resizes-content`/Capacitor Keyboard resize, the keyboard covers lower fields in the marker modal. The library already ships `ui/dialog.tsx`, `ui/sheet.tsx`, `ui/drawer.tsx` (vaul) designed for this.
- Fix: replace with `Dialog` (desktop) / `Drawer` (mobile), add a back-button handler that closes the top layer first.
- Status: OPEN

## UX-09 — P1 — A unit system exists but the panels do not use it
- `useMeasurementUnits` offers height (ft/m), fuel (gal/ltr/kg), speed (kts/kmh/mph), weight (lbs/kg), temp (C/F), persisted in `measurement-units`, but: it has no visibility/distance/pressure/wind-speed(m/s) units; defaults are `fuel: "gal"`, `weight: "lbs"` (India ops normally use kg/litres); WeatherApp and FlightPlanPanel print hard-coded units (WA-14: ft + m + km + mi mixed; FPS-24: "gal"); NEEDS-VERIFY which components read the hook (AircraftParametersPanel has its own factors, APP-04/06).
- Implementation issues: `updateUnits` calls `localStorage.setItem` and `window.dispatchEvent` INSIDE the `setUnits` updater (side effects in a state updater run twice in StrictMode and can trigger other components' setState during render); initialiser reads localStorage (hydration mismatch); the `storage` listener merges unvalidated JSON.
- Fix: central `formatValue(kind, value, units)` helpers returning "--" for missing, used by every panel; India-friendly defaults (kg/L, ft, kt, hPa, km, UTC).
- Status: OPEN

## UX-10 — P2 — z-index scale is ad hoc
- Values seen: 50 (search results), 1000 (header, Leaflet's own controls reach ~1000), 1100 (menu button), 2000 (offline banner, aircraft/marker modals, DraggablePanel resize grip), 2500 (GPS consent). A modal at 2000 and the pulsing offline banner at 2000 tie; panels created with a transform form their own stacking context, so the "z-[2000]" inside them does not compete globally, making ordering hard to reason about.
- Fix: named scale in `styles.css` (map 0-400, panels 500, strip 600, menus 700, modal 800, toast 900, blocking alert 1000).
- Status: OPEN

## UX-11 — P2 — Accessibility
- Many icon-only buttons rely on `title=` (hover only; no tooltip on touch, no accessible name for TalkBack): close, pencil, arrows, trash, paperclip, menu. Status is carried by colour alone (CB tiles, fuel tick, POI chips, VFR/IFR badges). No `prefers-reduced-motion` handling (`animate-pulse` offline banner, `animate-bounce/pulse` in the simulator panel). Pinch-zoom/font scaling behaviour with `h-screen` fixed layouts not verified.
- Fix: `aria-label` on every icon button, text/shape + colour for status, reduced-motion media query.
- Status: OPEN

## UX-12 — P2 — Night / glare modes
- Colour tokens are custom (`aviation`, `severe`, `india-green`, `saffron`), but there is no red/low-brightness "night vision" mode and no true high-contrast mode (see 04b for the light default theme). Left sidebar mixes `bg-panel` with `bg-slate-600` and `text-slate-400 font-serif font-thin` (WA-13).
- Fix: three themes (day, dusk/dark, night-red) driven by one token set and a quick toggle on the main screen.
- Status: OPEN

## UX-13 — P3 — Polish
- Persistent `animate-pulse` on the offline banner; `title` tooltips like "Double-click to reset panel position & size" are meaningless on touch; emoji used as icons (🌡 💨 💧 📊 ☁ 👁 🌊 📥 🎚) render differently per Android vendor; `MapLegend` button text "🎚 Legend".
- Status: OPEN

---
## SUMMARY (13 findings): top = UX-01 (panel can be lost off-screen permanently), UX-05/06/07 (target size, landscape-phone layout, overlay overload), UX-08 (no back-button/focus handling in modals), UX-09 (unit system exists but unused).
NEXT: 99_MASTER_FIX_LIST.md (all IDs, de-duplicated, ordered: P0-SAFETY -> P0 -> P1 -> P2 -> P3, with dependency groups).

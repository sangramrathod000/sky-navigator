# Map Layer Consolidation & Safe Area Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consolidate all map and weather layers, legend, offline cache, and hazards into a single unified "Layers" tab in `MapSettingsPanel` ("Map"), eliminate mobile overlapping widgets by enforcing the single-overlay rule and mobile bottom sheet, and make the app fully safe-area inset aware on modern Android (API 36 / Android 15+) and edge devices.

---

## Global Constraints
- Work ONLY in `src/` and `docs/`. Strictly do NOT touch `android/`, `dist/`, `node_modules/`.
- Additive, surgical changes. Reuse existing patterns. No refactors, no reformatting, no unrelated fixes.
- No new npm dependencies. No hardcoded keys. Storage access always in try/catch.
- Phase-gated: complete each phase, verify evidence, then proceed. If a gate fails, STOP and report.
- Safe-area rule: always use `var(--safe-area-inset-X, env(safe-area-inset-X, 0px))`.

---

## Edge Cases to Handle & Verify
- Old localStorage prefs without `showPointInfo` / `showLegend`: default safely to `showPointInfo: true`, `showLegend: false`.
- RainViewer radar/satellite not ready: rows disabled with "loading..." as today.
- No route (< 2 waypoints): Obstructions toggle displays hint "Needs a route with 2+ waypoints", but preserves real toggle state.
- Point info off while point selected: point selection and map marker still work; only the info panel/pill is hidden.
- Old saved `trilok.layersCollapsed` value: ignored; no floating layers button/panel renders.
- API-key settings modal opened from Layers tab: opens above the bottom sheet (z-index >= 100).
- Flight active: bottom strip + `InFlightWeatherPanel` + zoom controls respect safe insets without overlapping.
- Header hidden: root adds `--sat` padding so the 3-dot menu and map controls stay below the status bar.
- Landscape with side cutout: left/right insets apply and update dynamically on orientation change.
- Keyboard open: sheet stays usable with `dvh` max-heights.
- Desktop (>= 768px): remains `DraggablePanel`, layout unchanged except widgets consolidated into Map -> Layers.

---

## Implementation Phases

### Phase 0: Evidence Gathering (Pre-flight checks, no code changes)
- [x] **Step 0.1: Run app in browser emulation at 390x844**
  - Open `http://localhost:8080/aviation` at 390x844.
  - Open Layers panel, select a point, enable legend.
  - Screenshot and catalog every overlapping pair of components.
- [x] **Step 0.2: Audit src/ for fixed/absolute edge positioning and insets**
  - Search for `fixed`, `absolute`, `top-`, `bottom-`, `left-`, `right-`, `100vh`, `100dvh`, `env(safe-area`, `--sat`, `--sab`, `--sal`, `--sar`.
  - Document file:line, anchor edge, and whether an inset is needed.
- [x] **Step 0.3: Audit StatusBar usage**
  - Search `src/` for `@capacitor/status-bar` / `StatusBar`.
  - Document findings without modifying them.
- [x] **Gate 0 Verification: Present findings a, b, and c.**

---

### Phase 1: Safe-Area Foundation
- [x] **Step 1.1: Redefine CSS variables in `src/styles.css`**
  - Set `--sat`, `--sab`, `--sal`, `--sar` to `var(--safe-area-inset-X, env(safe-area-inset-X, 0px))`.
- [x] **Step 1.2: Create `src/lib/weather/safeArea.ts`**
  - Implement `useSafeAreaInsets()` using a hidden fixed probe element; re-measure on resize, orientationchange, visualViewport resize; SSR safe.
- [x] **Step 1.3: Update root wrapper and header in `src/components/weather/WeatherApp.tsx`**
  - Add `padding-left: var(--sal)`, `padding-right: var(--sar)`, `padding-bottom: var(--sab)`.
  - Add `padding-top: var(--sat)` ONLY when `!headerOpen`. When `headerOpen`, header uses `var(--sat)`.
- [x] **Step 1.4: Update fixed-position edge elements**
  - `InFlightWeatherPanel`, `AlertsBottomSheet`, `NO WIND DATA` banner, and bottom controls to respect safe insets.
- [x] **Step 1.5: Update `DraggablePanel.tsx` viewport clamping**
  - Clamp bounds using `Math.max(8, inset + 8)` on each edge.
- [x] **Gate 1 Verification: `npm run typecheck` passes with 0 errors; simulate insets in browser and capture screenshot.**

---

### Phase 2: Preferences & Map "Layers" Tab
- [x] **Step 2.1: Extend `AviationMapPrefs` & defaults in `src/lib/weather/mapPreferences.ts`**
  - Add `showPointInfo: boolean` (default `true`) and `showLegend: boolean` (default `false`).
- [x] **Step 2.2: Add `embedded` mode to `WeatherLayerPanel.tsx`**
  - Add `embedded?: boolean` prop that renders the style grid + weather overlays + GIBS sliders directly without `DraggablePanel` and collapsed pill.
- [x] **Step 2.3: Wire custom event for Offline Cache modal**
  - Dispatch `"skyNav.cache.open"` CustomEvent when "Offline cache…" is clicked. Update `OfflineCacheWidget.tsx` to listen for it.
- [x] **Step 2.4: Implement "Layers" tab in `MapSettingsPanel.tsx`**
  - Add first tab "Layers" with Base map, Weather overlays, Hazards (Obstructions toggle with 2+ waypoint hint), Info panels (Point info & Winds, Legend toggles), Tools (Offline cache button).
  - Pass required props from `WeatherApp.tsx`.
- [x] **Step 2.5: Persist `showObstructions` with `usePersistedState` in `WeatherApp.tsx`**
- [x] **Gate 2 Verification: `npm run typecheck` passes with 0 errors; screenshot of Layers tab on desktop.**

---

### Phase 3: Remove Floating Widgets & Enforce Mobile Rules
- [x] **Step 3.1: Remove floating layer button/panel, legend button, and cache button from map**
  - Remove floating `<WeatherLayerPanel>` trigger from bottom-left.
  - Remove floating Legend trigger button from bottom-right.
  - Remove floating Cache button from bottom-right.
- [x] **Step 3.2: Connect `showPointInfo` and `showLegend` in `WeatherApp.tsx`**
  - Only render point info panel / pill when `showPointInfo` is true.
  - Only render Legend modal / popup when `showLegend` is true.
- [x] **Step 3.3: Implement Mobile Single-Overlay Rule (`useIsMobile`)**
  - When mobile (< 768px) and any major panel is open, hide point info and legend.
  - On mobile, default point info to collapsed pill; expanded is compact card (max-height 45dvh, width calc(100vw - 24px)).
- [x] **Gate 3 Verification: `npm run typecheck` passes; screenshots at 390x844 showing zero overlapping components.**

---

### Phase 4: Mobile Bottom Sheet for Map Panel
- [x] **Step 4.1: Render `MapSettingsPanel` as bottom sheet on mobile (< 768px)**
  - Full width, max-height 70dvh, rounded top corners, internal scrolling, padding-bottom = `var(--sab)`.
  - Disable drag/resize handles on mobile. Preserve `DraggablePanel` on desktop (>= 768px).
- [x] **Gate 4 Verification: `npm run typecheck` passes; screenshot of bottom sheet at 390x844 and 844x390 landscape.**

---

### Phase 5: Final Verification & Smoke Test
- [x] **Step 5.1: Run `npm run typecheck` and `npm run build` (both 0 errors)**
- [x] **Step 5.2: Browser checks at 390x844 with simulated safe-area insets:**
  - Insets: top 32px, bottom 24px, left/right 0px.
  - Header below status bar; bottom controls above nav bar.
  - Map -> Layers controls (basemap, weather overlays, GIBS opacity, clear overlays).
  - Obstructions toggle sync (Map, Flight Plan, HUD).
  - Point info & winds toggle and Legend toggle.
  - Single-overlay rule on major panel open/close.
  - Rotation to 844x390 landscape.
  - Header hidden mode with 3-dot menu.
  - Desktop layout check (>= 1100px).
  - Smoke test: drawing tools, flight plan, simulation, HUDs.

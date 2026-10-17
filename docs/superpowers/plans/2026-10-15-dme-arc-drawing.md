# DME Arc Tool for Drawings & Bounds Implementation Plan (Amended)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "DME Arc" tool to Drawings & Bounds in Sky Navigator, allowing flight crews to build, preview, and save precision aviation DME arcs around VORs, airports, marked waypoints, route waypoints, and custom coordinates with spokes, midpoint labels, and detailed tooltips.

**Amended Architecture (Gate 0 Resolved):**
1. Pure flight math functions in `src/lib/weather/flightMath.ts`: `normBearing`, `magToTrue`, `arcSweepDeg`, `computeArcPoints`, `arcLengthNm`.
2. Reference picker & "By points" search: uses existing `AVIATION_STATIONS`, `customMarkers` (Marked Waypoints including kind "fix"), `routeWaypoints`, and custom coordinates. Shows helpful hint when search returns 0 results. No external navaid store or feed scraping.
3. Additive `DrawingShape` extension in `src/components/weather/MapShell.tsx`: support `type: "arc"` with custom rendering (polyline, spokes, midpoint label, tooltip) and live dashed `ArcPreviewLayer`.
4. Dedicated builder `src/components/weather/DmeArcBuilder.tsx` mounted inside `src/components/weather/DrawingsPanel.tsx` under a two-pill switch "Radial Line | DME Arc", supporting "By radials" and "By points".
5. Integration with `MarkedItemsPanel.tsx` (Areas tab) and existing drawing list, persistence, focus, edit, recolor, and delete operations.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Leaflet / react-leaflet, Lucide icons. Work strictly in `src/`, `scripts/`, `docs/`.

---

## Global Constraints
- Additive, surgical changes. Reuse existing patterns.
- Do NOT refactor or reformat unrelated code, including Radial Line tool and `handleCreateLine`.
- No new npm dependencies. No hardcoded keys. External failures fail silently.
- Phase-gated: complete each phase, verify evidence, then proceed.

---

### Phase 0: Evidence Gathering (Pre-flight checks)
- [x] **Step 0.1: Run curl for Mumbai navaids from aviationweather.gov**
  - Result: Returned empty collection (`features: []`). AWC navaid feed returns empty worldwide.
  - Plan amended: Dropped navaidStore, relying on airports, marked waypoints (kind "fix"), and route waypoints.
- [x] **Step 0.2: Audit all uses of `DrawingShape`, `"skyNavigator_drawings"`, and `.type ===` in `src/`**
  - Audited and documented all touch points in MapShell, DrawingsPanel, MarkedItemsPanel, WeatherApp.

---

### Phase 1: Math Utilities & Verification Test
- [x] **Step 1.1: Implement math utilities in `src/lib/weather/flightMath.ts`**
  - `normBearing(x)`
  - `magToTrue(magDeg, p)`
  - `arcSweepDeg(startTrue, endTrue, dir)`
  - `computeArcPoints(center, radiusNm, startTrue, endTrue, dir)`
  - `arcLengthNm(radiusNm, sweepDeg)`
  - Keep `src/lib/weather/flightMath.ts` 100% import-free.
- [x] **Step 1.2: Create test script `scripts/test_dme_arc_math.mts`**
  - Assert distance accuracy for $r \in \{0.5, 15, 100\}$ ($<0.01\text{ nm}$).
  - Assert start/end radial bearings within $0.05^\circ$.
  - Assert sweep calculations ($090\to 180$, $350\to 010$, equal radials, etc.).
  - Assert polyline length within $0.2\%$ of $r \cdot \text{sweep}$.
  - Assert point count $2 \le n \le 721$.
  - Assert normalisation and magnetic variation.
  - Assert monotonic radial progression for CW arcs.
- [x] **Step 1.3: Run verification test and pass Gate 1**

---

### Phase 2: Data Model & Map Rendering
- [x] **Step 2.1: Extend `DrawingShape` type in `src/components/weather/MapShell.tsx`**
  - Add `"arc"` to `type` union.
  - Add optional `arc` metadata interface.
- [x] **Step 2.2: Update `getShapeCenter` in `MapShell.tsx`**
  - Return `shape.center ?? shape.points[0]` for arcs.
- [x] **Step 2.3: Implement Arc Rendering in `MapShell.tsx`**
  - Polyline in selected color/weight.
  - Optional radial spokes from center to start/end points.
  - Midpoint label with divIcon (e.g. `BBB 15 DME`).
  - Add label class `.custom-arc-label-div` to `isRotated` counter-rotate selector list.
  - Comprehensive tooltip.
- [x] **Step 2.4: Implement `ArcPreviewLayer` in `MapShell.tsx`**
  - Listen for `skyNav.map.arcPreview` CustomEvents.
  - Render dashed preview polyline and spoke lines.
- [x] **Step 2.5: Verify Gate 2 (`npm run typecheck` passes with 0 errors)**

---

### Phase 3: DME Arc Builder Component & DrawingsPanel Integration
- [x] **Step 3.1: Create `src/components/weather/DmeArcBuilder.tsx`**
  - Reuses reference picker (VOR/fix via Marked Waypoints, airport via Db search, route WP, custom coords).
  - DME distance (nm) input with validation and range warnings.
  - Mode toggle: "By radials" vs "By points".
  - "By radials": start radial, end radial, unit (°M / °T), direction (CW / CCW).
  - "By points": search over airports (`AVIATION_STATIONS`), `customMarkers`, and `routeWaypoints` matching ident/name with kind tag and lat/lon at 2 dp. "Use start point's distance" helper.
  - Live summary line (DME, radials, sweep, length, true radials).
  - Dispatches `skyNav.map.arcPreview` CustomEvent on every form change; clears on unmount/cancel.
  - Handles Create / Update / Cancel (with edit hiding / restoring).
- [x] **Step 3.2: Update `src/components/weather/DrawingsPanel.tsx`**
  - Add pill switch: "Radial Line | DME Arc" inside Tools tab.
  - Mount `DmeArcBuilder` when "DME Arc" is selected.
  - Show zero-result hint: "VOR/fix not listed? Add it once in Marked Items -> Waypoints (kind: fix) from AIP coordinates, then pick it under Waypoints."
  - Handle arc edit routing without setting `drawingMode` (keep builder visible and prefilled).
  - Update list tab display for arcs: type "DME Arc", detail "15 nm · 90°".
- [x] **Step 3.3: Verify Gate 3 (`npm run typecheck` passes)**

---

### Phase 4: Marked Items & List Label Integration
- [x] **Step 4.1: Update `src/components/weather/MarkedItemsPanel.tsx`**
  - In Areas tab, render arc chips as `${d.radius ?? 15} DME arc · ${d.arc?.sweepDeg ? Math.round(d.arc.sweepDeg) : 0}°`.
  - Ensure focus / fit bounds work seamlessly for arc shapes.
- [x] **Step 4.2: Verify Gate 4 (`npm run typecheck` passes)**

---

### Phase 5: Final Verification & Browser Checks
- [x] **Step 5.1: Run `npm run typecheck` and `npm run build` (0 errors required)**
- [x] **Step 5.2: Browser subagent testing against http://localhost:8080/aviation**
  - Test 1: Reference = airport (VIDP / VABB), DME 15, radials 090 -> 180 in °T, CW. South-east quadrant created and verified in My Drawings.
  - Test 2: Same but CCW: 270° sweep across the long way round; amber warning visible for large sweep.
  - Test 3: 350 -> 010 CW: continuous arc across north verified.
  - Test 4: Hide/show, rename, recolor, delete, and persistence across localStorage verified.
  - Test 5: Edit: form prefilled with arc parameters, live preview displayed, cancel/update verified.
  - Test 6: Marked Items -> Areas shows the correct arc chip; Fit works.
  - Test 7: Heading-up orientation: `.custom-arc-label-div` counter-rotates and stays upright.
  - Test 8: Regression check: Pen, Mark Area, Triangle, Circle and Radial Line tools unaffected.
  - Test 9: Close panel / switch tabs: preview cleanly clears.
  - Test 10: Marked Waypoint (kind "fix", ident BBB) reference creation and arc generation verified with live spokes.
  - Test 11: Custom coordinates reference input verified.

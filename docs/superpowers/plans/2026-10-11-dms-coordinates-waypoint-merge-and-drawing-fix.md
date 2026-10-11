# DMS Coordinates, Waypoint Modal Unification & Drawing Blur Bug Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement aviation-standard DMS (Degrees, Minutes, Seconds) coordinate formatting and input across the app, merge the rich waypoint marking modal across FlightPlanPanel and MarkedItemsPanel, and fix the Drawings & Bounds map blur/click-blocking bug.

**Architecture:** 
1. Add robust bidirectional DMS math utilities (format, parse, split, dmsToDecimal) in `src/lib/weather/flightMath.ts`.
2. Create a reusable `CoordinateInputDMS` component that defaults to DMS entry with Degrees, Minutes, Seconds, and Hemisphere selectors.
3. Extract the comprehensive `CustomMarkerModal` from `FlightPlanPanel.tsx` into a reusable component shared by both `FlightPlanPanel` and `MarkedItemsPanel`, removing the fragmented inline creator in `MarkedItemsPanel`.
4. Update coordinate displays across `MarkedItemsPanel` and `FlightPlanPanel` to show DMS coordinates natively.
5. Eliminate the intrusive `fixed inset-0 bg-black/30 backdrop-blur-[1px]` backdrop over the map for `DrawingsPanel` in `WeatherApp.tsx` so the map remains clear and interactive while drawing.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Leaflet / MapLibre, Lucide icons.

---

## Global Constraints
- Coordinate displays must show standard aviation DMS (e.g. `19°13'23.0"N 072°56'56.7"E`).
- Default coordinate input mode must be DMS, with decimal toggle available.
- Drawing tool panel must NOT blur or block click interaction with the map.
- Both `FlightPlanPanel` and `MarkedItemsPanel` must share the same `customMarkers` state and storage key (`skyNavigator_customMarkers`).
- No new external npm dependencies.

---

### Task 1: Add Bidirectional DMS Coordinate Utilities & Verification Script

**Files:**
- Modify: `src/lib/weather/flightMath.ts`
- Create test: `scripts/test_dms_math.cjs`

**Interfaces:**
- Produces:
  - `formatDMS(val: number, isLat: boolean, includeSecDecimals?: boolean): string`
  - `toDMSPair(lat: number, lon: number): string`
  - `splitDMS(val: number, isLat: boolean): { deg: number; min: number; sec: number; hemi: "N" | "S" | "E" | "W" }`
  - `dmsToDecimal(deg: number, min: number, sec: number, hemi: string): number`
  - `parseDMSString(input: string, isLat: boolean): number | null`

- [ ] **Step 1: Implement DMS utility functions in `src/lib/weather/flightMath.ts`**
  Add `formatDMS`, `toDMSPair`, `splitDMS`, `dmsToDecimal`, and `parseDMSString`.

- [ ] **Step 2: Create runnable test script `scripts/test_dms_math.cjs`**
  Verify positive and negative latitude/longitude, rounding, zero edge cases, and round-trip conversion (DD -> DMS -> DD).

- [ ] **Step 3: Run the test script and verify 100% pass**
  Run: `node scripts/test_dms_math.cjs`

---

### Task 2: Create Reusable `CoordinateInputDMS` Component

**Files:**
- Create: `src/components/weather/CoordinateInputDMS.tsx`

**Interfaces:**
- Props:
  - `lat: number`
  - `lon: number`
  - `onChange: (lat: number, lon: number) => void`
  - `disabled?: boolean`
  - `defaultMode?: "dms" | "decimal"` (defaults to `"dms"`)

- [ ] **Step 1: Build `CoordinateInputDMS.tsx`**
  - Implement DMS inputs for Latitude (`[Deg 0-90°] [Min 0-59′] [Sec 0-59.9″] [N/S]`)
  - Implement DMS inputs for Longitude (`[Deg 0-180°] [Min 0-59′] [Sec 0-59.9″] [E/W]`)
  - Include format toggle (`DMS` vs `Decimal`) with clean pill switcher
  - Show live decimal equivalent preview in DMS mode and live DMS preview in Decimal mode
  - Handle invalid inputs safely with instant feedback

---

### Task 3: Extract and Unify `CustomMarkerModal`

**Files:**
- Create: `src/components/weather/CustomMarkerModal.tsx`
- Modify: `src/components/weather/FlightPlanPanel.tsx`
- Modify: `src/components/weather/MarkedItemsPanel.tsx`

**Interfaces:**
- `CustomMarkerModal`:
  - `isOpen: boolean`
  - `onClose: () => void`
  - `marker: CustomMarker | null`
  - `isEditing: boolean`
  - `onSave: (marker: CustomMarker, addToRoute?: boolean) => void`
  - `onDelete?: (markerId: string) => void`
  - `currentPosition?: { lat: number; lon: number } | null`
  - `routeWaypoints?: FpWaypoint[]`
  - `customMarkers?: CustomMarker[]`

- [ ] **Step 1: Extract modal from `FlightPlanPanel.tsx` into `CustomMarkerModal.tsx`**
  - Integrate `CoordinateInputDMS` as the primary coordinate editor
  - Maintain all rich features: Direct Coords, Range & Bearing reference mode, Helipad approach/takeoff headings, surface type, auto-elevation, pilot notes
  
- [ ] **Step 2: Refactor `FlightPlanPanel.tsx` to use `CustomMarkerModal`**
  - Replace inline portal modal with `<CustomMarkerModal ... />`
  - Verify waypoint creation and edit from `FlightPlanPanel` still work seamlessly

- [ ] **Step 3: Update `MarkedItemsPanel.tsx` to use `CustomMarkerModal` and display DMS**
  - Remove barebones inline `Create Custom Waypoint` form
  - Hook `+ New` button and item edit button to open `CustomMarkerModal`
  - Display all coordinates in `MarkedItemsPanel` (Waypoints tab, Routes tab, Areas tab) in clean DMS format using `formatDMS` / `toDMSPair`

---

### Task 4: Fix Drawings & Bounds Map Blur and Click Interception Bug

**Files:**
- Modify: `src/components/weather/WeatherApp.tsx`
- Modify: `src/components/weather/DrawingsPanel.tsx`

**Root Cause:**
- `WeatherApp.tsx` placed `<div className="fixed inset-0 z-[1050] bg-black/30 backdrop-blur-[1px]" onClick={() => setDrawingsOpen(false)} />` behind `DrawingsPanel`.
- This causes the map to be blurred out and eats user click events aimed at drawing shapes on the map canvas.

- [ ] **Step 1: Remove full-screen blur backdrop from `drawingsOpen` in `WeatherApp.tsx`**
  Remove the `fixed inset-0 bg-black/30 backdrop-blur-[1px]` overlay element when rendering `DrawingsPanel`.

- [ ] **Step 2: Verify `DrawingsPanel.tsx` styling and map interaction**
  - Ensure `DrawingsPanel` remains a clean right-anchored floating drawer/panel with its own close `X` button and `Escape` key dismissal.
  - Verify map surface pointer events are active and uninhibited when drawing tools (Pen, Mark Area, Triangle, Circle) are selected.

---

### Task 5: Verification and Quality Gate

- [ ] **Step 1: Run TypeScript Typecheck**
  `npm run typecheck` (`tsc --noEmit`) to verify 0 type errors.

- [ ] **Step 2: Run Production Build**
  `npm run build` to verify SSR and client bundles compile cleanly.

- [ ] **Step 3: Browser Verification via browser_subagent**
  - Navigate to `http://localhost:8080/aviation`
  - Test opening `Drawings & Bounds`: confirm map is NOT blurred out and drawing mode allows map interaction.
  - Test opening `Marked Items` -> `Waypoints` -> `+ New`: confirm the unified rich modal opens with DMS coordinate fields.
  - Test entering DMS coordinates (e.g., `19°13'26"N 072°56'57"E`), save waypoint, and verify it appears with DMS coordinates in the list and centers on the map.

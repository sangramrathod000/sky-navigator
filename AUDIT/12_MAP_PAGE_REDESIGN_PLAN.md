# 12 — MAP PAGE REDESIGN PLAN (Android-First Architecture)

**Author:** Senior Android Product Engineer & Aviation UX Designer  
**Scope:** Architecture spec, Layer Registry schema, UX wireframes, phased implementation plan (Phases 0–7), test matrix, and owner decisions.

---

## Part 1: Architecture & UI Specification (Task B)

### 1.1 Screen Layout & Safe-Area Architecture
- **Safe Area Insets (API 35/36 Enforced Edge-to-Edge):**
  - Root container enforces `--safe-area-inset-*` CSS variables derived from Capacitor Android insets:
    ```css
    :root {
      --sat: env(safe-area-inset-top, 0px);
      --sab: env(safe-area-inset-bottom, 0px);
      --sal: env(safe-area-inset-left, 0px);
      --sar: env(safe-area-inset-right, 0px);
    }
    ```
  - Top App Bar height: `calc(48px + var(--sat))`, with `padding-top: var(--sat)`.
  - Bottom controls: anchored with `margin-bottom: var(--sab)`.
  - Landscape horizontal insets: `padding-left: var(--sal)` and `padding-right: var(--sar)` to clear camera cutouts.

### 1.2 Top App Bar Structure (Max 5 Actions + Overflow)
1. **Navigation / Drawer Toggle** (48×48 dp) — Opens mode selector or main navigation.
2. **Title & Active Route Indicator** — *"Trilok: VABB → VAPO"* with connection/sync dot.
3. **Hazard Alert Chip (SIGMETs / Warnings)** — Displays count and highest severity: e.g. `[🔴 3 TS]`. Tapping opens the Alerts Bottom Sheet.
4. **GPS Status Button** — Satellites / Accuracy indicator (`[🛰 8m]`). Tap triggers recenter.
5. **Overflow Action Menu (⋮)** — Access to Settings, Manuals, Offline Cache, Help.

### 1.3 Floating Action Bar (Right Thumb Zone)
- Single vertical column docked at right screen margin (`bottom: calc(16px + var(--sab))`, `right: calc(16px + var(--sar))`):
  - **Layers FAB** (56×56 dp) — Primary button with active layers count badge.
  - **Weather Details FAB** (48×48 dp) — Toggles point weather / winds aloft sheet.
  - **Direct-To / Flight Plan FAB** (48×48 dp) — Quick flight plan / direct-to panel.
  - **Map Centering FAB** (48×48 dp) — Locks map to current GPS position & track.
- Replaces the scattered buttons (`Cache`, `Legend`, `Sidebar`, `Zoom`) with a unified thumb-accessible stack.

### 1.4 Unified z-Index Hierarchy
```
z-0:    Base Map Tiles (Leaflet / MapLibre)
z-100:  Vector Layers, Airspace Polygons, Route Polyline
z-200:  Weather Tile Overlays (Radar, Satellite, Wind Flow)
z-300:  Markers (Airports, Obstructions, Waypoints, Cities)
z-400:  Aircraft Position & Accuracy Ring
z-500:  Persistent Map Status Strip & Thumb FAB Column
z-600:  Flight Parameter Strip (Docked at bottom)
z-700:  Top App Bar (Fixed)
z-800:  Standard Bottom Sheet / Persistent Inspector
z-900:  Modal Bottom Sheet (Layers, Alerts, Waypoint Editor)
z-1000: Android System Alerts, Toasts, Snackbars
```

### 1.5 Back Navigation & Overlay Stack
- Centralized `OverlayStackManager` listening to `@capacitor/app` `backButton`:
  - When back is pressed:
    1. If a modal sheet is open (e.g. Layers Sheet, Alerts Sheet) → **Close modal sheet**.
    2. Else if a map inspector/drawer is open (e.g. Airport Briefing) → **Close inspector**.
    3. Else if an active waypoint/route selection is active → **Deselect point**.
    4. Else if camera is panned away from aircraft in flight mode → **Recenter on aircraft**.
    5. Else → **Show exit confirmation snackbar** (*"Press back again to exit"*).

---

## 2. Alerts Bottom Sheet Specification (Replaces S1)

### 2.1 Trigger & Entry
- Top app bar displays a compact alert pill:
  - 0 Active: Hidden or quiet outline `[✓ No Hazards]`.
  - Active Hazards: Pulsing amber/red pill: `[🔴 3 SIGMETs]`.
- Tapping opens the **Alerts Bottom Sheet** (Snap points: Peek 25%, Half 50%, Full 90%).

### 2.2 Deduplication & Grouping Engine
- SIGMETs from NOAA AWC are grouped by:
  `Hazard Type + FIR + Validity Time Range`
- 10 duplicate polygon fragments for Chennai FIR Thunderstorms collapse into:
  - **Header:** `VOMF Chennai FIR — Severe Convection / Embedded Thunderstorms`
  - **Validity:** `Valid: 15/10/2026 15:15 UTC (20:45 IST) to 18:20 UTC (23:50 IST)` (Both Zulu and IST clearly labeled).
  - **Status:** `Active · Updated 12m ago`.
  - **Spatial Intersection:** Tagged with `[On Route]` (intersects active corridor), `[In Viewport]`, or `[Off Route]`.

### 2.3 Actions
- **Highlight on Map:** Centers and flashes the polygon boundary on the map.
- **Filter Tabs:** `All Hazards (10)` | `Route Only (2)` | `In View (4)`.
- **Dismiss Alert:** Hides alert badge until a new SIGMET series ID is received.
- **Footer:** Permanent note: *"Official source: NOAA AWC / IMD. Verify with AIS India briefing before departure."*

---

---

## 3. Unified Layer Manager & Provider Center (Replaces S5 & S6)

### 3.1 Single Unified Map & API Control Center (Layers Bottom Sheet)
The **Map & Layers Bottom Sheet** (opened via the primary 56dp Layers FAB) acts as the single, exhaustive command center controlling all base maps, weather overlays, and aviation APIs. No option is split between Settings and Map:

#### A. Map Styles & Basemap Providers
- **OpenFreeMap Liberty (Default Vector):** Keyless, crisp vector rendering on 120Hz screens, 0 key required.
- **Esri World Imagery (Satellite):** Keyless high-resolution aerial imagery, 0 key required.
- **Esri World Topo / Hillshade:** Keyless contour & terrain relief for mountainous/Himalayan flying.
- **OpenStreetMap Standard:** Keyless fall-back basemap.
- **CARTO Basemaps (Voyager, Positron, Dark Matter):** Explicitly flagged as requiring an API key. Includes inline key entry, validation test button, and fallback warning.
- **MapTiler / Stadia / Thunderforest:** Key-required custom basemaps with inline key input and validation.
- **Night-Red & High-Contrast Sunlight Modes:** Instant toggle for cockpit night ops and bright sunlight kneeboard use.

#### B. Weather APIs & Overlays
- **Open-Meteo GFS/ECMWF API (Model Weather):** Controls Surface Winds, Winds Aloft (FL050–FL300), Cloud Cover, Temperature, and Barometric Pressure. Free, keyless, with refresh interval display.
- **RainViewer Radar API (Observed Weather):** Live precipitation radar reflectivity loop with color-scale legend and timestamp scrub bar. Free, keyless.
- **NASA GIBS Satellite API (Observed Weather):** MODIS/VIIRS infrared and true-color satellite imagery passes with timestamp age badge. Free, keyless.
- **OpenWeatherMap 2.5/3.0 API:** Weather tile overlays (Precipitation, Wind, Clouds, Pressure). Displays inline OWM API Key field, status test button (`Test Key`), and save directly to native Capacitor Preferences.
- **IMD Bulletins & Warnings API:** Regional convective/cyclone weather alerts for Indian subcontinent FIRs.

#### C. Aviation APIs & Tactical Overlays
- **NOAA AWC International SIGMETs API (`isigmet`):** Live convective and severe hazard polygons, deduplicated by FIR/phenomenon, with route intersection calculation.
- **NOAA AWC METAR & TAF API:** Airport weather observations, raw METAR view, and flight category badges (VFR, MVFR, IFR, LIFR).
- **OpenAIP & National Airspace API:** Controlled airspaces (CTR, TMA, Restricted/Danger areas), Navaids (VOR, DME, NDB), and reporting waypoints. Includes optional OpenAIP key input and status testing.
- **Open-Elevation & Terrain Obstacles API:** Spot elevations, maximum elevation figures (MEF), antenna/mast obstacles, and route elevation profile.
- **Ground & Marine APIs:** City weather observations and coastal sea-state/wave height buoys (INCOIS).
- **User Tactical Overlays:** Custom markers, saved flight tracks, tactical drawings, and active flight route.

### 3.2 Row Structure, Toggle Switches & Inline Key Validation
Each layer row in the control center features an uncrowded, standard Material-3 row layout:
- **Enable/Disable Master Switch:** Instant toggle controlling map render visibility.
- **Layer Title & Classification Badge:** `[OBSERVED]`, `[MODEL]`, `[SATELLITE]`, or `[STATIC]`.
- **Live Health Status Dot:**
  - 🟢 **OK:** Active, tiles/data receiving updates.
  - 🟡 **Stale / Cached:** Data age exceeds refresh cadence; displaying timestamped cache.
  - 🔴 **Key Missing / Invalid:** Clear inline call-to-action to enter or fix the API key.
  - ⚪ **Offline:** Device disconnected from network; cached tiles/data shown if available.
- **Timestamp & Data Age:** Shows exact observation or model run time (e.g., *"Obs: 15/10 09:30Z (22m ago)"*).
- **Opacity Slider:** 0% to 100% slider, collapsible under row when layer is enabled.
- **Inline API Key & Test Controls:**
  - If a layer requires an API key (e.g. OpenWeatherMap, MapTiler, OpenAIP), the row expands to show:
    `[ Input API Key ] [ Test Key ] [ Get Key ↗ ]`
  - Validates key against provider endpoint on-device. On success, persists to native `Capacitor Preferences` and immediately hydrates the layer.

### 3.3 Strict Android Non-Overlap Layout Guarantee
To eliminate the layout collisions identified in S5 and UX-07 where floating buttons, chips, and panels overlap:
1. **Single Floating Action Column (Thumb Zone):**
   - All floating buttons previously scattered across top-left, bottom-left, and bottom-right (`SidebarToggle`, `wind chip`, `Layers`, `Legend`, `Cache`, Leaflet `+/-`) are **completely removed from the map viewport**.
   - Consolidated into a single vertical FAB column anchored at the right margin (`right: calc(16px + var(--sar))`, `bottom: calc(16px + var(--sab))`).
   - Fixed vertical stack with `gap: 8px` and minimum 48×48 dp touch targets.
2. **Single-Active-Sheet Coordination (No Overlapping Sheets):**
   - Only ONE modal bottom sheet (Layers, Alerts, or Waypoint Editor) can be open at any time.
   - Opening the Layers Sheet automatically closes or collapses any open inspector.
   - The sheet animates over the map with a backdrop scrim (`z-index: 900`), preventing interaction with underlying map elements.
3. **Dedicated Screen Edge Inset Geometry:**
   - **Top:** Top App Bar pinned to `height: calc(48px + var(--sat))` with `padding-top: var(--sat)`. The map canvas starts strictly below the Top App Bar.
   - **Bottom:** Flight Param Strip / HUD docked at `bottom: var(--sab)`. The FAB column sits strictly above the Param Strip (`bottom: calc(64px + var(--sab))`) so they never touch.
   - **Sides:** Safe-area horizontal insets (`--sal`, `--sar`) protect against punch-hole cameras and curved displays in both portrait and landscape.

---

## 4. Typed Layer Registry Schema

```typescript
export type LayerKind = "OBSERVED" | "MODEL" | "SATELLITE" | "STATIC" | "USER_DATA";
export type LayerGroup = "basemap" | "weather_observed" | "weather_model" | "aviation" | "ground_marine" | "user";
export type LayerHealthStatus = "ok" | "loading" | "stale" | "offline_available" | "offline_unavailable" | "key_missing" | "key_invalid" | "error";

export interface LayerLegendStop {
  value: string;
  color: string;
  label?: string;
}

export interface LayerRegistryEntry {
  id: string;
  name: string;
  group: LayerGroup;
  kind: LayerKind;
  sourceName: string;
  sourceUrl?: string;
  requiresKey?: "owm" | "openaip" | "google" | "custom";
  keySettingKey?: string;
  keyDocUrl?: string;
  minZoom: number;
  maxZoom: number;
  defaultOpacity: number;
  attribution: string;
  refreshIntervalMinutes?: number;
  offlineSupported: boolean;
  offlineCacheBudgetMb?: number;
  legend?: {
    unit: string;
    stops: LayerLegendStop[];
  };
  safetyDisclaimer?: string;
  renderType: "raster_tile" | "vector_tile" | "geojson" | "canvas_markers";
}

export interface ActiveLayerState {
  enabled: boolean;
  opacity: number;
  health: LayerHealthStatus;
  lastUpdatedUtc?: string;
  errorMessage?: string;
}

export type LayerRegistry = Record<string, LayerRegistryEntry>;
```

---

## 5. Basemap Strategy & Automated Failover

### 5.1 Primary Production Basemaps
1. **OpenFreeMap Liberty (Default Vector):** Free, vector-based, sharp on 120Hz tablet screens, zero API key requirement.
2. **Esri World Imagery (Satellite):** Free high-resolution aerial imagery, no API key required, compliant with standard Esri attribution.
3. **Esri Topo / World Hillshade:** Excellent terrain contours for Himalayan operations, unauthenticated.
4. **Cockpit Night-Red Mode:** Inverted low-lumen vector palette preserving pilot night vision.
5. **High-Contrast Sunlight Mode:** Black roads and high-saturation terrain shading designed for direct sunlight on cockpit kneeboards.

### 5.2 Automatic 401/403/429 Fallback Engine
- When a tile layer encounters HTTP 401 (Unauthorized), 403 (Forbidden), or 429 (Rate Limit):
  1. The layer health switches to `key_invalid` or `error`.
  2. MapShell displays a non-blocking snackbar: *"CARTO Basemap authentication failed. Switched to OpenFreeMap Liberty."*
  3. The basemap automatically falls back to the local default without user disruption.

---

## 6. City & Airport Marker Declutter Engine (Replaces S4)

### 6.1 Zoom-Tiered Density Gating
- Cities and stations are partitioned into 3 hierarchy tiers:
  - **Tier 1 (National Hubs, 8 cities):** Delhi, Mumbai, Bangalore, Kolkata, Chennai, Hyderabad, Ahmedabad, Guwahati. Rendered at **Zoom 4+**.
  - **Tier 2 (Regional Capitals / Large Cities, 16 cities):** Pune, Jaipur, Lucknow, Chandigarh, Bhopal, Patna, Kochi, Srinagar, etc. Rendered at **Zoom 7+**.
  - **Tier 3 (Local Cities / Towns, 16+ cities):** Shimla, Amritsar, Dehradun, Agra, Vadodara, Nashik, etc. Rendered at **Zoom 9+**.

### 6.2 Greedy Collision Avoidance (Bounding Box Culling)
- Before rendering markers on pan/zoom, the engine computes 2D pixel bounding boxes:
  - High-priority markers claim their pixel rect (`[x - 30, y - 15, x + 30, y + 15]`).
  - Overlapping lower-priority markers are suppressed from the active render list.
- Hard marker budget: **Maximum 18 active city markers** visible in the viewport at any single time.

### 6.3 Adaptive Visual Density
- **Compact Badge (Low Zoom):** 24×24 dp circular badge showing temperature integer with color-coded ring (`32°`).
- **Full Card (High Zoom or Tap):** Expands on tap or zoom ≥10 to show city name, wind speed, and weather condition.

---

## 7. Responsive Docking & Window Size Classes (A4)

```
+-----------------------------------------------------------------------------------+
| Window Class            | Screen Width  | Map UI Docking Strategy                 |
+-----------------------------------------------------------------------------------+
| Compact (Phone Port.)   | < 600 dp      | Fullscreen Map. Top App Bar (48dp).     |
|                         |               | Floating FAB Stack (Right).             |
|                         |               | All Panels = Bottom Sheets (Peek/Modal).|
+-----------------------------------------------------------------------------------+
| Medium (Phone Land.)    | 600–839 dp    | Landscape Map. Top Bar compressed (40dp)|
|                         | (Height <500) | Bottom bar moves to Left/Right Edge.    |
|                         |               | Flight HUD = Side Drawer (Width 280dp). |
+-----------------------------------------------------------------------------------+
| Expanded (Tablet Land.) | >= 840 dp     | Multi-pane: Map Center.                 |
|                         |               | Flight Plan & HUD = Docked Side Sheet.  |
|                         |               | Right-side Quick Control Rail.          |
+-----------------------------------------------------------------------------------+
```

---

## 8. ASCII Wireframes

### 8.1 Phone Portrait (Default Map View)
```
+-------------------------------------------------------------+
| [=] Trilok: VABB -> VAPO              [🔴 3 TS] [🛰 8m] [⋮] |  <- Top Bar (pt: safe-area)
+-------------------------------------------------------------+
|                                                             |
|   (Airspace / FIR Boundary)                                 |
|                                     [ ✈ GPS TRK 112° ]      |
|                                                             |
|           [32°] Mumbai                                      |
|                                       +------------------+  |
|                                       | [≡] Layers (4)   |  |  <- Thumb FABs
|               (Route Leg)             | [💨] Winds Aloft |  |     (48-56dp)
|                                       | [✈] Direct-To    |  |
|                         [30°] Pune    | [⊕] Center       |  |
|                                       +------------------+  |
|                                                             |
+-------------------------------------------------------------+
|  VGS: 125 kt  |  TRK: 112°  |  ALT: 3,500 ft WGS84  |  ETE: 32m |  <- Bottom Strip
+-------------------------------------------------------------+
```

### 8.2 Phone Portrait with Alerts Bottom Sheet Opened
```
+-------------------------------------------------------------+
| [=] Trilok: VABB -> VAPO              [🔴 3 TS] [🛰 8m] [⋮] |
+-------------------------------------------------------------+
|                     (Dimmed Map Background)                 |
|                                                             |
|  +=======================================================+  |
|  |                     === (Drag Handle)                 |  |
|  | ACTIVE HAZARDS & SIGMETS                       [✕]    |  |
|  | Filter: [*All (3)*]  [On Route (1)]  [In View (2)]    |  |
|  +-------------------------------------------------------+  |
|  | 🔴 VOMF CHENNAI FIR — Embedded Thunderstorms          |  |
|  |    Valid: 15:15Z (20:45 IST) to 18:20Z (23:50 IST)    |  |
|  |    Intersects Route corridor at waypoint KADAL.       |  |
|  |    [Show on Map]  [Dismiss Alert]                     |  |
|  +-------------------------------------------------------+  |
|  | 🟠 VABF MUMBAI FIR — Moderate Turbulence FL180–FL260   |  |
|  |    Valid: 14:00Z to 17:30Z                            |  |
|  |    [Show on Map]  [Dismiss Alert]                     |  |
|  +-------------------------------------------------------+  |
|  | Official briefing: NOAA AWC / IMD. Verify before flight |  |
|  +=======================================================+  |
```

### 8.3 Tablet Landscape (Xiaomi Pad in Cockpit Mount)
```
+-------------------------------------------------------------------------------------------------+
| [=] Trilok Flight Intelligence  | Active Plan: VABB - VAPO (Leg 1/3)     [🔴 2] [🛰 6m] [Dark] [⋮] |
+-----------------------------------+-------------------------------------------------------------+
|  FLIGHT PLAN & TELEMETRY          |  MOVING MAP DISPLAY                                         |
|  -------------------------------  |                                                             |
|  WP1: VABB CSIA (DEP)  14:00Z     |                                                             |
|  WP2: KADAL Fix        14:18Z     |             (Airway W12)            +--------------------+  |
|  WP3: VAPO Pune (ARR)  14:42Z     |                                     | [≡] Layers         |  |
|                                   |     VABB [32°]                      | [🌧] Radar          |  |
|  ALT: 4,500 ft  |  GS: 120 kt     |          \                          | [💨] Winds Aloft   |  |
|  TRK: 115°      |  MSA: 4,200 ft  |           \                         | [🛰] Sat Snapshot  |  |
|  FUEL: NO DATA  |  OAT: +24°C     |            \                        | [⊕] Recenter       |  |
|  -------------------------------  |             \  KADAL                +--------------------+  |
|  [ + Add Waypoint ] [ Direct-To ] |              \                                              |
|  [ Weather Briefing Document ]    |               *-----> VAPO [29°]                            |
+-----------------------------------+-------------------------------------------------------------+
| STATUS: GPS Fix High Accuracy (4m) | Offline Cache: Valid (Saved 2h ago) | Tiles: OpenFreeMap OK |
+-------------------------------------------------------------------------------------------------+
```

---

## Part 2: Phased Execution Plan (Task C)

### Phase 0: Prerequisites & Hotfixes
- **Scope:** Clean baseline, edge-to-edge status bar fix, and default basemap repair.
- **Files to Modify:**
  - `src/components/weather/WeatherApp.tsx` (Add `pt-[env(safe-area-inset-top)]` to `<header>`).
  - `src/lib/weather/mapStyles.ts` (Set `DEFAULT_MAP_STYLE_ID = "openfreemap-liberty"` or `"esri-topo"`).
  - `src/styles.css` (Inject safe-area fallback rules).
- **Acceptance Criteria:**
  - Header icons completely clear of Android status bar clock and battery icons on device.
  - App opens without the CARTO *"API KEY REQUIRED"* watermark.
- **Effort:** S | **Findings Closed:** MAPUX-02, MAPUX-03.

### Phase 1: Alerts Bottom Sheet & Deduplication
- **Scope:** Remove S1 permanent text block; build deduplication engine and bottom sheet.
- **Files to Create/Modify:**
  - Create: `src/components/weather/AlertsBottomSheet.tsx`.
  - Modify: `src/components/weather/WeatherApp.tsx` (Remove lines 1564–1578, add top alert pill).
  - Modify: `src/lib/weather/aviation.functions.ts` (Implement grouping & FIR deduplication).
- **Acceptance Criteria:**
  - Top 1/3 of map is reclaimed.
  - Alert pill accurately displays hazard count and opens clean bottom sheet.
  - Timestamps show both UTC and IST.
- **Effort:** M | **Findings Closed:** MAPUX-01.

### Phase 2: Layer Registry & Central Provider Sheet
- **Scope:** Unified layer management with inline API key entry and real-time health checks.
- **Files to Create/Modify:**
  - Create: `src/lib/weather/layerRegistry.ts` (Typed schema and initial registry).
  - Create: `src/components/weather/LayersBottomSheet.tsx` (Unified control center).
  - Modify: `src/components/weather/WeatherLayerPanel.tsx` (Deprecate floating panel).
  - Modify: `src/components/weather/WeatherApp.tsx` (Attach Layers FAB).
- **Acceptance Criteria:**
  - Single sheet controls all base maps and overlays.
  - Keys can be entered, tested, and stored directly from the map page into Capacitor Preferences.
- **Effort:** L | **Findings Closed:** MAPUX-05, MAPUX-06.

### Phase 3: Basemaps, Tile Fallbacks & Cockpit Modes
- **Scope:** High-contrast daylight mode, cockpit night-red mode, and tile failover engine.
- **Files to Modify:**
  - `src/lib/weather/mapStyles.ts` (Prune dead Google tiles; add Night-Red and Sunlight High-Contrast).
  - `src/components/weather/MapShell.tsx` (Tile error event listeners for 401/403/429 fallback).
- **Acceptance Criteria:**
  - Tile error triggers automated switch to fallback basemap with brief snackbar.
  - Night mode renders low-lumen red scheme with no white screen flashes.
- **Effort:** M | **Findings Closed:** MAPUX-13.

### Phase 4: Marker Decluttering Engine
- **Scope:** Bounding-box collision detection and zoom-tiered rendering for cities and airports.
- **Files to Create/Modify:**
  - Create: `src/lib/weather/markerDeclutter.ts` (Collision engine).
  - Modify: `src/components/weather/MapShell.tsx` (Replace inline city mapping with declutter hook).
- **Acceptance Criteria:**
  - Maximum 18 city markers rendered simultaneously in Ground mode.
  - Zero overlapping chips in Northern India or Maharashtra at any zoom.
- **Effort:** M | **Findings Closed:** MAPUX-04, MAPUX-12, MAPUX-15.

### Phase 5: Navigation, Overlay Stack & Touch Targets
- **Scope:** Centralized Android back-button management and 48 dp touch target compliance.
- **Files to Create/Modify:**
  - Create: `src/lib/navigation/overlayStack.ts` (LIFO back button stack).
  - Modify: `src/components/weather/WeatherApp.tsx` (Register App backButton listener).
  - Modify: `src/components/ui/button.tsx` and map overlay controls (Ensure ≥48 dp targets).
- **Acceptance Criteria:**
  - Android system back closes open sheets in reverse order before leaving the map.
  - All interactive buttons pass 48×48 dp touch target verification.
- **Effort:** M | **Findings Closed:** MAPUX-07, MAPUX-08, MAPUX-14.

### Phase 6: Offline Engine & Status Strip
- **Scope:** Route corridor caching, tile-term compliance, and map health status strip.
- **Files to Modify:**
  - `src/components/weather/WeatherApp.tsx` (One-line status strip).
  - `src/lib/offline/routeCache.ts` (Corridor caching optimization).
  - `android/app/src/main/AndroidManifest.xml` (Prune unneeded permissions).
- **Acceptance Criteria:**
  - Manifest contains only verified foreground permissions.
  - Offline status bar clearly informs pilot of data age and cached bounds.
- **Effort:** M | **Findings Closed:** MAPUX-10.

### Phase 7: Performance, Polish & Release Hygiene
- **Scope:** Leaflet canvas rendering, memory leak review, and production build checks.
- **Files to Modify:**
  - `src/components/weather/MapShell.tsx` (`preferCanvas: true`).
  - `android/app/build.gradle` (Minification and signing rules).
- **Acceptance Criteria:**
  - Pan/zoom runs smoothly at 60–120 fps on Android tablet.
  - Clean typecheck and production APK build pass.
- **Effort:** S | **Findings Closed:** MAPUX-11, MAPUX-16.

---

## Part 3: Test Matrix & Definition of Done

### 3.1 Device & Configuration Matrix
1. **Phone Portrait (360×800 dp, Android API 36):** Safe-area insets, top bar clearance, single-column FAB stack, bottom sheet half-peek.
2. **Phone Landscape (800×360 dp):** Layout switch to side sheet; verify map is not vertically squashed.
3. **Tablet Landscape (1280×800 dp, Xiaomi Pad 6):** Dual-pane layout; docked flight plan panel; right thumb action rail.
4. **Font Scaling (130% & 200% Android System Setting):** Text scales without clipping or overlapping buttons.
5. **Dark Mode & Night Mode:** No white background flashes on tile loads or panel opening.
6. **Network Cut:** Toggle Airplane mode; verify offline strip appears and cached route data renders without error.

### 3.2 Definition of Done
1. `npm run typecheck` (`tsc --noEmit`) passes with 0 errors.
2. `npm run build` succeeds cleanly in client-side SPA mode.
3. `npx cap sync android` copies updated assets into `android/app/src/main/assets/public`.
4. `./gradlew.bat assembleDebug` succeeds.
5. Physical device verification confirms all closed MAPUX findings.

---

## Part 4: Owner Decisions (Task D)

Please confirm your preference on these 8 design decisions (recommended defaults listed first):

1. **Default Basemap:**
   - *(Recommended)* **OpenFreeMap Liberty (Vector)** + **Esri Satellite** — 100% free, sharp on 120Hz screens, zero API key required, no watermark.
   - *Option B:* Keep CARTO and require pilots to enter a free personal CARTO API key.
2. **Map Engine Architecture:**
   - *(Recommended)* **Leaflet (with `preferCanvas: true`)** — Mature, stable in React 19, low memory overhead.
   - *Option B:* Migrate entirely to MapLibre GL for all vector rendering (drops Leaflet).
3. **Default Aviation Units:**
   - *(Recommended)* **Aviation Standard for India:** Altitude in **Feet (ft)**, Airspeed in **Knots (kt)**, Pressure in **hPa**, Visibility in **Kilometers (km)**, Fuel in **Liters/Kg**, Runway distance in **Meters (m)**.
   - *Option B:* Mixed US units (Gallons, Miles).
4. **Ground Weather City Density:**
   - *(Recommended)* **Max 15–18 cities on screen**, dynamically filtered by metro tier and zoom level.
   - *Option B:* Show all 40 cities with simple text clustering.
5. **SIGMET Alert Dismissal in Flight:**
   - *(Recommended)* **Allow temporary dismissal** of alert badge for 30 minutes or until a new SIGMET revision arrives (badge remains accessible in menu).
   - *Option B:* Keep persistent compact warning chip in top bar at all times.
6. **Background Location Permission:**
   - *(Recommended)* **Remove `ACCESS_BACKGROUND_LOCATION`** from AndroidManifest. Track position while app is active on screen; lock screen with KeepAwake instead of background service to comply with Google Play policies.
   - *Option B:* Implement a full native Android Foreground Service with ongoing notification.
7. **Minimum Android Version Support:**
   - *(Recommended)* **minSdk 24 (Android 7.0+)**, targeting SDK 36 (Android 16).
   - *Option B:* Raise minSdk to 28 (Android 9.0+).
8. **Push / Local Notifications:**
   - *(Recommended)* **Local Notifications only** for critical weather changes and route hazard alerts while app is running.
   - *Option B:* Disable all notification requests completely.

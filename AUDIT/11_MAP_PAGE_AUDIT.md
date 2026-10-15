# 11 — MAP PAGE AUDIT (Android-First, Outdoor & Cockpit Usability)

**Audited:** 2026-10-15  
**Reviewers:** Senior Android Product Engineer, Mobile UX Designer, Aviation Software Safety Reviewer  
**Scope:** Map page architecture, UI layout, layer inventory, base maps, hardware/platform constraints, cockpit usability, and defects observed on physical Android hardware.

---

## 1. Prerequisites & Environment Status

| Check | Result | Evidence / Details |
|---|---|---|
| **Git Branch** | `audit-fixes` | Up to date with `origin/audit-fixes`. Clean working tree for tracked files. |
| **Typecheck** | **0 errors (PASS)** | `npm run typecheck` (`tsc --noEmit`) exited with code 0. |
| **Build Target** | Client-side SPA | `vite.config.ts` built with `nitro: false`, outputs to `dist/client` and `dist/server`. |
| **Android Wrapper** | Capacitor 8.3.4 | AGP 8.13.0, Java 21, minSdk 24, compileSdk 36, targetSdk 36. |
| **Device Testbed** | Android Phone & Xiaomi Pad (API 36) | Enforced edge-to-edge, touch-only, high-glare outdoor/cockpit environments. |

---

## 2. Base Maps Inventory (`src/lib/weather/mapStyles.ts`)

| Style ID | Label / Kind | Provider & URL Pattern | Key Requirement & Terms (Oct 2026) | Offline Cacheable? | Status & Operational Impact |
|---|---|---|---|---|---|
| `carto-voyager` *(Default)* | Voyager (Raster) | CARTO: `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png` | **API Key Mandatory** since 2024–2025 (`?key=...`). Free tier requires registration (5M tiles/mo non-comm, 1M comm). | **No** (Terms forbid bulk caching) | **BROKEN (S3)**: Displays giant repeating watermark *"API KEY REQUIRED carto.com/basemaps/apikey"*. As app default, ruins initial UX. |
| `carto-positron` | Light (Raster) | CARTO: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png` | **API Key Mandatory** (`?key=...`). | **No** | **BROKEN**: Watermarked with API key requirement. |
| `carto-dark` | Dark (Raster) | CARTO: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png` | **API Key Mandatory** (`?key=...`). | **No** | **BROKEN**: Watermarked with API key requirement. |
| `openstreetmap` | Street (Raster) | OSM: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` | **No key**, but strict Tile Usage Policy: requires valid HTTP `User-Agent`, forbids heavy/app distribution; WebView sends `origin: https://localhost` without custom UA. | **Strictly Forbidden** | **RISKY**: IP throttling/blacklisting risk by OSM Foundation if used as primary mobile basemap. |
| `otm` | Terrain (Raster) | OpenTopoMap: `https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png` | **No key**, volunteer-funded server. Rate limits and frequent timeouts during high traffic. | **Strictly Forbidden** | **FRAGILE**: High latency in India; prone to 504 gateway timeouts in flight. |
| `esri-satellite` | Satellite (Raster) | Esri ArcGIS: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` | **No key required** for basic tile access. Free with required attribution: *"Esri, Maxar, Earthstar Geographics"*. | **No** (Licensed imagery) | **WORKING**: Clear satellite imagery, high operational value for terrain and visual landmarks. |
| `esri-natgeo` | NatGeo (Raster) | Esri ArcGIS: `NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}` | No key required. Standard Esri attribution. | No | Working. Useful contrast for ground features. |
| `esri-topo` | Topo (Raster) | Esri ArcGIS: `World_Topo_Map/MapServer/tile/{z}/{y}/{x}` | No key required. Standard Esri attribution. | No | Working. Clean contours and elevation shading. |
| `openfreemap-liberty` | Liberty (Vector) | OpenFreeMap: `https://tiles.openfreemap.org/styles/liberty` | **Open source, 100% free**, no API key needed, no rate-limiting. Vector tiles via MapLibre GL. | **Yes** (PMTiles extractable) | **EXCELLENT CANDIDATE**: Crisp vector lines on 120Hz/high-DPI screens; no licensing trap. |
| `openfreemap-bright` | Bright GL (Vector) | OpenFreeMap: `https://tiles.openfreemap.org/styles/bright` | Open source, no key. MapLibre GL. | **Yes** | Working vector basemap with bright daylight contrast. |
| `carto-*-gl` | Voyager/Positron/Dark GL | CARTO GL: `https://basemaps.cartocdn.com/gl/...` | Requires CARTO API key. | No | Same key blocker as raster. |
| `maplibre-demo` | Demo GL (Vector) | MapLibre: `demotiles.maplibre.org/style.json` | Public demo server. | No | **UNACCEPTABLE**: Low resolution demo style, unsuitable for operational navigation. |
| `google-roads/sat/hybrid` | Google (Raster) | Google: `https://mt{s}.google.com/vt/lyrs=...` | **Direct URL tile scraping violates Google Maps Platform ToS**. Keys cannot be safely passed in URL. | **Strictly Forbidden** | **DISABLED / NON-COMPLIANT**: Blocked in SRVB-01; returns null. Dead clutter in UI. |
| `custom-maplibre` | Custom (Vector) | User-defined URL (`maplibreStyleUrl`) | Requires user-provided URL without query keys. | Dependent on source | Power-user feature; disabled if blank. |

---

## 3. Overlay Layers Inventory

| Overlay / Layer | Data Source | API Key Name in `apiKeys.ts` | Update Cadence | Useful Zoom | India Coverage | Status / Feedback When Offline or Key Missing | Source & Age Visible? |
|---|---|---|---|---|---|---|---|
| **SIGMETs** | NOAA AWC `isigmet` API | None | 5–10 min | 4–10 | Full (VIDF, VABF, VECC, VOMF) | Text banner shows error if failed; otherwise renders 10 static lines consuming 1/3 screen (S1). Polygons on map. | Source indicated in text; timestamp raw without explicit timezone. |
| **Precipitation Radar** | RainViewer API | None | 10 min | 4–11 | **Poor / Fragmented** (sparse radar coverage over central/southern India) | Silent failure or empty overlay; pilot cannot distinguish "no rain" from "no radar coverage". | No frame time or age displayed on map. |
| **IR Satellite** | RainViewer / NASA GIBS | None | 15–30 min (RV) / 12–24h (GIBS) | 3–8 | Full Indian Ocean & Subcontinent | Polar orbit passes (GIBS) mislabeled as live; night IR Daytime-only bands turn black. | Age missing; pilot tip implies live thunderstorm analysis. |
| **Wind (Surface / Aloft)** | OpenWeatherMap 1.0 Tiles | `owmApiKey` | 3 hours (Model) | 3–9 | Global / Full India | When key missing/invalid, requests fail silently (401); layer renders completely blank. | No timestamp, no source badge on map. |
| **Temperature** | OpenWeatherMap Tiles | `owmApiKey` | 3 hours (Model) | 3–9 | Global / Full India | Blank if key missing. | No timestamp or source badge. |
| **Cloud Cover** | OpenWeatherMap Tiles | `owmApiKey` | 3 hours (Model) | 3–9 | Global / Full India | Blank if key missing. | No timestamp or source badge. |
| **Atmospheric Pressure** | OpenWeatherMap Tiles | `owmApiKey` | 3 hours (Model) | 3–9 | Global / Full India | Blank if key missing. | No timestamp or source badge. |
| **Precipitation** | OpenWeatherMap Tiles | `owmApiKey` | 3 hours (Model) | 3–9 | Global / Full India | Blank if key missing. | No timestamp or source badge. |
| **Airports & Categories** | `AVIATION_STATIONS` + NOAA METAR | None | 30–60 min | 5–12 | 23 Indian civil/military airports | Falls back to grey "NO DATA" (MAP-02 fixed). Tap targets 18 px (too small for cockpit). | Observed time and age displayed inside airport briefing drawer. |
| **City Weather (Ground Mode)** | `INDIA_CITIES` + Open-Meteo | None | 15 min | 4–12 | 40 Major Indian Cities | **Overlapping chip storm (S4)**; all 40 rendered at zoom 4; no collision management. | Displays temp and emoji; age in popup. |
| **Coastal / Ports (Marine Mode)** | `COASTAL_POINTS` + Open-Meteo Marine | None | 1 hour | 5–12 | 20 Coastal stations | Renders wave/wind info; null category if offline. | Source labeled; age in card. |
| **Obstructions & Terrain Profile** | OpenAIP + Open-Elevation | `openaipKey` | Static / Cached | 8–14 | Partial (major airports & terrain peaks) | Renders obstacle markers and corridor profile; blank if openaipKey missing. | Source indicated. |
| **Custom Markers / Drawings / Tracks** | Local SQLite (`jeep-sqlite`) | None | Local Instant | All | On-device user data | Loaded from on-device database; fully offline functional. | Local creation timestamp. |

---

## 4. Floating UI Inventory & Geometry Collision Matrix

### Elements on Screen

| Element ID | Component / Source | Base Position & Size | z-index | Touch Target | Overlap Collision Behavior |
|---|---|---|---|---|---|
| **`TOP_BAR`** | `<header>` in `WeatherApp.tsx:1370` | Top `0`, Left `0`, Right `0`, Height `56px` (`h-14`) | `1000` | 36×36 px buttons | **S2**: Sits under Android status bar (clock/battery overlap mode tabs and search). Safe-area top padding is 0. |
| **`SIGMET_BANNER`** | `WeatherApp.tsx:1564` | Below Header, Full Width, Variable Height (`140–220px`) | In-flow DOM | Non-interactive text | **S1**: Consumes 30–45% of vertical portrait viewport; pushes map down; cannot be collapsed or dismissed. |
| **`BTN_SIDEBAR`** | `PanelLeftOpen` button (`WeatherApp:1848`) | Absolute `top: 12px`, `left: 12px`, Size `36×36px` | `500` | 36×36 px (<48 dp) | Sits directly in top-left thumb reach; collides with winds chip if `leftOpen` flips. |
| **`CHIP_WINDS`** | Point info wind chip (`WeatherApp:2026`) | Absolute `top: 56px`, `left: 12px`, Height `36px` | `900` | 36 px (<48 dp) | **S3**: Floats awkwardly right under sidebar toggle; on mobile label is hidden, leaving only an unexplained wind icon and an 'X' button. |
| **`BTN_LAYERS`** | `WeatherLayerPanel:189` (collapsed) | Absolute `bottom: 12px`, `left: 12px`, Height `36px` | `1000` | 36 px (<48 dp) | Bottom-left thumb zone; overlaps with bottom gesture bar without safe-area inset. |
| **`BTN_CACHE`** | `OfflineCacheWidget:3051` | Absolute `bottom: 56px`, `right: 64px`, Height `36px` | `500` | 36 px (<48 dp) | Floating above Legend; arbitrary pixel offset; collides with map scale/attribution. |
| **`BTN_LEGEND`** | `MapLegend:2803` | Absolute `bottom: 12px`, `right: 64px`, Height `36px` | `500` | 36 px (<48 dp) | Beside zoom controls; non-standard emoji icon ("🎚 Legend"). |
| **`ZOOM_CTRL`** | Leaflet Zoom Control | Absolute `bottom: 12px`, `right: 12px`, Size `30×60px` | `1000` | 30×30 px (<48 dp) | Small touch targets; right thumb can trigger zoom accidentally when reaching for Legend. |
| **`PARAM_STRIP`** | `FlightParamStrip` (In-flight mode) | Absolute `bottom: 0`, Left `0`, Right `0`, Height `48–60px` | `800` | Variable | When visible, pushes `stripOffset` up, displacing layers and cache buttons into mid-screen. |
| **`PANEL_DRAGGABLE`** | `DraggablePanel` (Winds, Layers, Legend) | Absolute draggable, `defaultWidth: 220–260px` | `500–1000` | 12 px handle (<48 dp) | **UX-01**: Can be dragged off-screen and lost permanently. Synchronous localStorage writes. |

### Viewport Collision Matrix

| Viewport Profile | Device Scenario | Collisions & Usability Defects |
|---|---|---|
| **360 × 800 dp** | Phone Portrait (Samsung / Pixel standard) | **Critical Space Starvation**: Top bar (56 dp) + SIGMET banner (180 dp) leaves only 564 dp height. Map controls occupy bottom 120 dp. Map viewable height is under 400 dp. City chips overlap heavily. Top bar cut by camera cutout/status bar. |
| **412 × 915 dp** | Phone Portrait (Large Android Phone) | Same vertical compression; status bar overlap covers mode switcher; bottom controls ride on Android navigation pill. |
| **915 × 412 dp** | Phone Landscape (Cockpit kneeboard / Yoke mount) | **FATAL OVERLAP**: Top bar (56 dp) + SIGMET banner (160 dp) leaves only 196 dp height. Map is essentially unusable. Left sidebar (320 dp) covers 35% of width. |
| **1280 × 800 dp** | Tablet Landscape (Xiaomi Pad 6 in cockpit dock) | Floating buttons scattered at screen extremities; left sidebar opens as fixed 320 px column; right buttons require long reach across cockpit; no thumb zone clustering. |

---

## 5. Detailed Audit Findings (Evidence-Based)

### MAPUX-01 — P0-SAFETY — Un-collapsible SIGMET Block Consumes 1/3 of Map Viewport
- **Evidence:** `src/components/weather/WeatherApp.tsx:1564-1578`, Screenshot **S1**.
- **Problem:** When active India FIR SIGMETs exist, `WeatherApp` injects an un-collapsible, un-scrollable `<div role="status">` directly above `<main>`. 10 active items render as 10 discrete rows.
- **Aviation Impact:** Pilots flying visual low-level routes (Himalayan valleys, coastal helicopter corridors) lose forward situational awareness on the moving map. The warning itself blocks the terrain and weather visualization needed to avoid the hazard.
- **Fix:** Replace with an alert badge/chip in the app bar; tapping opens an Android bottom sheet with grouped hazards, deduplicated FIR entries, Zulu & local times, and route-intersection filters.

### MAPUX-02 — P0 — Default Basemap Broken by CARTO API Key Watermark
- **Evidence:** `src/lib/weather/mapStyles.ts:18`, Screenshot **S2**, Screenshot **S3**.
- **Problem:** `DEFAULT_MAP_STYLE_ID = "carto-voyager"`. CARTO enforced mandatory authentication via `?key=` query parameters on `basemaps.cartocdn.com`. Unauthenticated requests receive tiles stamped with a giant diagonal *"API KEY REQUIRED"* watermark.
- **Impact:** The app launches out-of-the-box looking defective. In cockpit glare, the high-contrast diagonal watermark obliterates contour lines, airspace boundaries, and route lines.
- **Fix:** Switch default basemap to a completely free, unauthenticated, high-reliability service (e.g., `openfreemap-liberty` vector or `esri-topo` / `esri-satellite` raster). Provide an automated fallback with user notification if any tile provider returns 401/403/429.

### MAPUX-03 — P0 — Status Bar & Edge-to-Edge Cutout Overlap
- **Evidence:** `src/components/weather/WeatherApp.tsx:1370`, `src/routes/__root.tsx:75`, Screenshot **S2**.
- **Problem:** Android API 35+ strictly enforces edge-to-edge display (`EdgeToEdge.enable()`). `__root.tsx` sets `viewport-fit=cover`, but `<header>` has fixed `h-14` with zero safe-area padding (`padding-top: 0`).
- **Impact:** System status bar (clock, battery, 5G, and OS status pill) physically overlays the mode switcher, search input, and settings button, causing missed taps and impossible-to-reach controls while flying.
- **Fix:** Add `pt-[env(safe-area-inset-top,0px)]` to the top app bar; inject `--safe-area-inset-*` CSS variables in root; configure Capacitor Android insets properly.

### MAPUX-04 — P1 — Massive City Chip Collision Storm in Ground Mode
- **Evidence:** `src/components/weather/MapShell.tsx:1735-1770`, `src/lib/weather/config.ts:20-66`, Screenshot **S4**.
- **Problem:** All 40 cities in `INDIA_CITIES` are unconditionally rendered at all zoom levels using 85×24 px wide DOM pills. In Punjab/Haryana/Delhi and Maharashtra, dense clusters render completely illegible overlapping blobs.
- **Impact:** Ground weather situational awareness is destroyed; pilots cannot read temperature, wind, or city identity. Severe performance degradation on mid-range Android devices due to 40+ dynamic DOM marker reconciliations per pan/zoom.
- **Fix:** Implement viewport bounding-box culling, zoom-tiered city ranking (Tier 1 metros at zoom 4–6, Tier 2 at zoom 7–9, Tier 3 at zoom 10+), greedy collision avoidance bounding boxes, and compact circle badges expanding to names on tap or high zoom.

### MAPUX-05 — P1 — Scattered Floating Controls with No Unified Overlay Management
- **Evidence:** `WeatherApp.tsx:1848, 2026, 2262, 3051`, `WeatherLayerPanel.tsx:189`, Screenshot **S5**.
- **Problem:** Floating UI controls are anchored with ad-hoc absolute pixel offsets: Sidebar toggle (`top: 12, left: 12`), Wind chip (`top: 56, left: 12`), Layers (`bottom: 12, left: 12`), Cache (`bottom: 56, right: 64`), Legend (`bottom: 12, right: 64`), Zoom (`bottom: 12, right: 12`).
- **Impact:** Controls fight for thumb reach, overlap during orientation changes or when the in-flight parameter strip expands, and lack a visual hierarchy.
- **Fix:** Group all secondary map tools into a single right-hand FAB action bar; migrate all inspection panels into standard Material-3 bottom sheets (modal or persistent peek).

### MAPUX-06 — P1 — Disconnected Layer and API Key Management
- **Evidence:** `src/components/weather/WeatherLayerPanel.tsx:207-213`, `src/routes/settings.tsx:140-230`.
- **Problem:** Weather layers requiring keys (OpenWeatherMap, OpenAIP) are toggled on the map in `WeatherLayerPanel`, but key entry is hidden deep in the `/settings` route. When a key is missing or invalid, the map layer silently fails or stays blank with no actionable feedback on the map page.
- **Impact:** Crew members in the field cannot diagnose why radar, wind, or obstruction layers are empty.
- **Fix:** Unify into a single "Layers & Providers" bottom sheet accessible directly from the map. Show inline status badges (OK / Stale / Key Missing / Invalid), inline key input with validation, and direct test buttons writing to Capacitor Preferences.

### MAPUX-07 — P1 — Android Back Button Exits App Instead of Closing Modals
- **Evidence:** Full codebase search for `backButton` yields **zero listeners**.
- **Problem:** The app does not register `@capacitor/app` `backButton` event listeners. Hand-rolled modals, sidebars, and panels do not hook into Android's back gesture.
- **Impact:** Tapping Android's system back button or swiping the predictive back gesture immediately backgrounds or terminates the app during flight, losing temporary route selections or map pins.
- **Fix:** Implement a centralized `OverlayStack` manager that handles `backButton` events in LIFO order (Top modal -> Bottom sheet -> Flyout panel -> Selected pin -> Exit confirmation).

### MAPUX-08 — P1 — Sub-48 dp Tap Targets and Illegible Type Scales
- **Evidence:** `MapShell.tsx:1746`, `AirportBriefingPanel.tsx:210`, `WeatherLayerPanel.tsx:26-30`, `AUDIT/10_mobile_ux_design.md:28`.
- **Problem:** Buttons throughout map overlays use `h-7` (28 px), `h-5` (20 px), and 4 px slider tracks. Text sizes drop to `text-[9px]`, `[9.5px]`, and `[10px]`.
- **Aviation Impact:** In a vibrating cockpit (helicopter cyclic/collective vibrations) or while wearing flight gloves, 20–28 px targets suffer from high miss rates. Glare washes out 9 px text.
- **Fix:** Enforce strict Material-3 minimum touch target of 48×48 dp with 8 dp inter-target margins (primary in-flight controls ≥56 dp). Minimum body type 14 sp; flight telemetry numbers ≥16 sp bold monospace.

### MAPUX-09 — P1 — Misleading Satellite Imagery Labeled as "Live"
- **Evidence:** `src/lib/weather/mapStyles.ts:265`, `src/components/weather/WeatherLayerPanel.tsx:371`, `AUDIT/07_map.md:27`.
- **Problem:** NASA GIBS MODIS/VIIRS polar orbit passes occur only 1–2 times per day. The UI displays IR Satellite as a real-time thunderstorm tracking tool with pilot tips reading *"Cold tops = high clouds = possible CB towers"*.
- **Aviation Impact:** Afternoon convective storms in India develop hours after morning polar passes. Relying on stale satellite imagery as "live" poses catastrophic flight safety risks.
- **Fix:** Always display explicit pass date, Zulu acquisition time, and age in minutes. Provide prominent notice: *"Polar-orbit snapshot — not live weather radar"*.

### MAPUX-10 — P1 — Unverified & Dangerous Permissions in Android Manifest
- **Evidence:** `android/app/src/main/AndroidManifest.xml:45, 51-56`.
- **Problem:** Manifest declares `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `SCHEDULE_EXACT_ALARM`, and `USE_EXACT_ALARM` without implementing corresponding native Android Foreground Services.
- **Impact:** Will trigger immediate Google Play Store policy rejections. Exact alarm permissions trigger security audit flags on modern Android (API 34+).
- **Fix:** Remove `ACCESS_BACKGROUND_LOCATION` and `*EXACT_ALARM*` permissions unless backed by dedicated native background services. Limit to fine/coarse location while app is in foreground.

### MAPUX-11 — P1 — RainViewer Radar Missing Timestamp and Coverage Warning
- **Evidence:** `src/components/weather/MapShell.tsx:1150-1170`, `src/lib/weather/mapStyles.ts:264`.
- **Problem:** Radar tiles from RainViewer lack a displayed observation timestamp and fail to display radar station coverage masks over India.
- **Aviation Impact:** In large parts of central/southern India where radar coverage is absent, empty radar is dangerously misinterpreted as clear sky.
- **Fix:** Show radar frame timestamp in Zulu and local time with age indicator; render an explicit coverage mask or warning when flying outside radar range.

### MAPUX-12 — P2 — SVG & DivIcon Re-Creation Causing DOM Thrashing
- **Evidence:** `MapShell.tsx:1741-1752`, `RouteLayer.tsx:45-70`.
- **Problem:** Leaflet `divIcon` instances are constructed inline inside React render functions without `useMemo`.
- **Impact:** Forces Leaflet to destroy and re-create 40+ DOM nodes on every map pan, zoom, or live GPS tick, causing frame drops and battery drain on mid-range Android devices.
- **Fix:** Memoize marker icons or move marker rendering to a single HTML5 `<canvas>` overlay using Leaflet's `preferCanvas: true` or MapLibre GL.

### MAPUX-13 — P2 — Unofficial Google Tile Scraping Violates ToS
- **Evidence:** `src/lib/weather/mapStyles.ts:170-204`.
- **Problem:** `google-roads`, `google-satellite`, and `google-hybrid` scrape undocumented `mt{s}.google.com` endpoints.
- **Impact:** Violates Google Maps Platform Terms of Service; blocked in client-only architecture; clutters style selector with dead options.
- **Fix:** Remove Google raster scraping options from the basemap inventory.

### MAPUX-14 — P2 — Unsafe Drag-and-Drop Panel Loss
- **Evidence:** `src/components/ui/DraggablePanel.tsx:20-60`, `AUDIT/10_mobile_ux_design.md:6`.
- **Problem:** `DraggablePanel` saves translate offsets to `localStorage` without clamping to the visible viewport rect on resize or orientation flip.
- **Impact:** A panel dragged near the edge in landscape becomes completely off-screen and lost when rotated to portrait.
- **Fix:** Replace floating draggable panels with anchored bottom sheets and side sheets that respect viewport boundaries.

### MAPUX-15 — P2 — Color-Only Flight Category Encoding
- **Evidence:** `src/components/weather/MapShell.tsx:1650-1680`, `src/lib/weather/scales.ts`.
- **Problem:** Airport markers encode VFR (green), MVFR (blue), IFR (red), and LIFR (purple) solely through circle color without text or shape distinctions.
- **Aviation Impact:** Pilots with color-vision deficiencies (protanopia/deuteranopia) or viewing displays through polarized aviation sunglasses under sunlight cannot differentiate VFR from IFR.
- **Fix:** Add category letters ("V", "M", "I", "L", "?") inside the marker badge; ensure high-contrast border outlines.

### MAPUX-16 — P3 — Hardcoded Units & Mixed Unit Formatting
- **Evidence:** `WeatherApp.tsx:1760-1780`, `MapShell.tsx:1765-1767`.
- **Problem:** Ground wind speed is hardcoded in `m/s`, while aviation is in `kt`. Temperatures mix Celsius and Fahrenheit references.
- **Fix:** Route all numeric readouts through a centralized unit formatting utility (`formatTelemetry`) with user-selected aviation standards (kt, ft, hPa, km, °C).

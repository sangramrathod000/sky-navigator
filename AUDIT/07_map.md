# 07 — MAP (MapShell, MapLibreTileLayer, RouteLayer, mapStyles)

Audited: 2026-10-10 | Files: components/weather/MapShell.tsx (36 KB), MapLibreTileLayer.tsx, RouteLayer.tsx, lib/weather/mapStyles.ts
Still to read for the map: how WeatherApp passes props (callbacks identity, empty arrays) — see 08.

---

## MAP-01 — P0-SAFETY — FAKE NOTAMs and FAKE warnings are generated and shown as "Active NOTAMs" / "Active Warnings"
- File: `MapShell.tsx` `generateMockNotams(icao, name)` and `generateMockWarnings(category, metarObs)`, used by `AirportMarker`.
- Behaviour: for EVERY airport a hash of the ICAO picks 2 of 12 canned NOTAM texts (e.g. "MOBILE CRANE 1.8NM NE OF FIELD, 142FT AGL", "DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS", "VOR/DME 'IBB' 115.30 MHZ STANDBY", "CAT-II ILS RWY 28 LOCALIZER CALIBRATION", "WIND SHEAR ADVISORY … RUNWAY 09") and shows them under the heading "Active NOTAMs (n)" with the ICAO prefix, styled like real NOTAMs; runway numbers/frequencies do not even match the airport. They are also shown on the API-error path and are saved into the offline cache (`cachedStation.notams`). Warnings are invented from a synthetic METAR (reads `metarObs.windDirection`/`weatherCode` that the real objects don't have).
- Impact: a crew can plan around obstacles/closures that do not exist, or believe NOTAMs were checked. Ethically and operationally unacceptable in an aviation product.
- Fix: DELETE both generators and all places that store/show their output (also clear `routeCache` entries). Replace with an explicit card: "NOTAMs: not available in this app — check AIS India / official briefing" + link, or a user-pasted/attached NOTAM field. If a real source is wanted, validate access first (AAI AIS/NOTAM has no open API; FAA/other mirrors do not cover India).
- Status: FIXED (2026-10-10, removed generated NOTAMs and METAR-derived warnings, replaced the NOTAM panel with an official-briefing reminder, and strips legacy cached NOTAM/warning text on read; typecheck/build pass.)

## MAP-02 — P0-SAFETY — Missing data is drawn as GREEN "VFR" airports and "Calm" ports
- `airportData ?? AVIATION_STATIONS.map(a => ({...a, category:"VFR"}))` and `portData ?? COASTAL_POINTS.map(p => ({...p, beaufort:0, beaufortLabel:"Calm"}))`.
- Effect: while loading, on API failure, or offline, every airport is a green VFR dot and every port is green "Force 0 · Calm". Combined with SRV-04/SRVB-05 the map says "all clear" with no data.
- Fix: default to grey "NO DATA" (category `UNK`), show a legend entry and a banner "Weather data unavailable / last updated HH:MMZ". Add `UNK` to `CATEGORY_COLORS`, `FlightCategory` type, and Beaufort `null`.
- Status: FIXED (2026-10-10, airport fallback markers use null category and render grey; missing port data produces no markers and nullable Beaufort values render NO DATA. Existing typecheck/build pass.)

## MAP-03 — P1 — Airport details only via DOUBLE-CLICK, in a 325 px permanent tooltip with 9-10 px text (unusable on phones)
- `AirportMarker`: `dblclick` toggles `hovered` (misnamed), shows `<Tooltip permanent interactive className="custom-tooltip">` width `w-[325px]`, text sizes 9/9.5/10 px, close "✕" ≈ 11 px. On touch: double-tap also triggers the map's double-tap-zoom; `click` fires twice first (opening the briefing panel/selection twice); Leaflet tooltips are not designed for touch scroll; 325 px + paddings exceed a 360 dp phone width → clipped off-screen.
- `CircleMarker` radius 9 px (18 px diameter) — below 48 dp touch target; `bubblingMouseEvents` default true for paths → the map `ClickHandler.onSelect` ALSO fires on every marker tap (selected point overwritten by raw click latlng) — NEEDS-VERIFY.
- Fix: single-tap opens a bottom sheet (Drawer) with airport card (large type, 14-16 px); marker hit area ≥ 48 px (invisible larger circle or DivIcon); set `bubblingMouseEvents:false`; remove permanent tooltips.
- Status: OPEN

## MAP-04 — P1 — "Imagery date" and live-ness of satellite layers are misleading
- `getBestLiveDate()`: before 10:00 UTC (3:30 pm IST) uses YESTERDAY's date; so for much of the day the "live" NASA GIBS layers (MODIS Terra/Aqua, VIIRS) show yesterday's polar-orbit passes. MODIS/VIIRS are 1-2 passes/day, not live; `Brightness_Temp_Band31_Day` and `Water_Vapor_Near_Infrared` are daytime-only products (blank at night). The MapShell does not display the imagery date/pass time. Pilot tips in `OVERLAYS` call IR satellite "Cold tops = possible CB towers" — with day-old imagery that is false comfort.
- Also all GIBS TileLayers use `maxNativeZoom={9}`; some of these layers have lower native max zoom (verify with GIBS `WMTSCapabilities.xml` for each layer's TileMatrixSet) → 404/blank tiles when zoomed.
- Fix: show an on-map chip "NASA MODIS Terra · 2026-10-09 · pass ~05:00Z · NOT LIVE"; use geostationary imagery (INSAT-3DS via MOSDAC pipeline noted in project notes, or Himawari/GOES-style feeds) for "live"; read per-layer matrix set/zoom from capabilities.
- Status: OPEN

## MAP-05 — P1 — Google map tiles via unofficial `mt{s}.google.com/vt` URL (ToS violation) and the "API key" is not actually used
- `mapStyles.ts` google-roads/satellite/hybrid use `https://mt{s}.google.com/vt/lyrs=…`; `resolveMapStyleUrl` appends `&key=<user key>`. The `mt` endpoint is the undocumented web-client tile server; it ignores API keys; direct use outside Google's APIs violates Google Maps Platform terms and gets IPs blocked. The Settings text "Google Maps API key … Google map tiles" is therefore misleading.
- Fix: remove these three styles, or use the official Map Tiles API (2D tiles with session token) with a restricted key; keep the key only for Geocoding if wanted.
- Status: OPEN

## MAP-06 — P1 — Basemap providers/terms and Android Referer problem
- OSM standard tiles (`tile.openstreetmap.org`) require identifying Referer/User-Agent and forbid heavy/app use; a Capacitor WebView sends no useful Referer (origin `https://localhost`) → tiles can be refused. Esri World_Imagery/NatGeo/Topo, OpenTopoMap, Carto and OpenFreeMap each have usage limits/attribution rules; none is meant as the sole production basemap of a mission app. `maplibre-demo` style (demotiles) is a demo with low detail.
- No offline map at all (SW ignores cross-origin, PWA-04). Max zoom 12 (MAP-07).
- Fix: ship region vector tiles as PMTiles/MBTiles (OpenFreeMap/Protomaps extract of India + surroundings, ~1-2 GB zoom ≤ 14, or smaller per-area downloads) rendered with MapLibre; keep 1-2 online styles with proper attribution; drop demo style.
- Status: OPEN

## MAP-07 — P1 — Zoom/bounds unsuitable for helicopter/ship operations
- `minZoom 4`, `maxZoom 12` (≈ 35 m/pixel at the equator). Helipad, rig, ship-deck and obstruction work needs zoom 16-19. `maxBounds` = India ±5° prevents panning to Gulf of Aden, Mauritius/Seychelles, Andaman Sea east of 102°E etc. (Navy ops). 
- Fix: `maxZoom 18-19` (tile providers support 19-20; GIBS layers via `maxNativeZoom` + overscale), widen/remove `maxBounds` (or make it a setting); on touch devices hide +/- buttons (CSS-04).
- Status: OPEN

## MAP-08 — P1 — Icons and polylines are rebuilt on every render (performance on tablets)
- City markers: `L.divIcon({html:…})` created inside `.map()` on every render of `MapShell` (45 markers) → react-leaflet sees a new `icon` prop identity and re-creates marker DOM each time; `RouteLayer` creates a new `planeIcon` and recomputes the whole sampled path (24 pts × legs) on every parent render (i.e., at GPS update rate). City icon HTML interpolates `${c.name}` unescaped (static data today; XSS pattern).
- Fix: `useMemo`/module-level cache for icons keyed by (emoji,temp color,name); `React.memo` on markers; memoize `path`; update the aircraft marker via `marker.setLatLng/ setRotationAngle` instead of re-rendering.
- Status: OPEN

## MAP-09 — P1 — RainViewer: refetch storm risk, no timestamp, coverage over India not stated
- `useEffect(..., [onRainViewerReady])` — if the parent passes an inline function, the effect re-runs each parent render: fetch + new 5-min interval each time (leaks intervals' cleanup is fine, but fetch storm). The frame used is the last "past" frame with no age display. "Live Radar" tooltip says "avoid red/purple areas" — blank radar over most of India (RainViewer has limited Indian radar coverage; verify) would be read as "no precipitation". Terms/limits of RainViewer's free API (zoom limits, products) changed recently — verify before relying on it.
- Fix: stable callback (`useCallback`) or ref; show "Radar frame HH:MMZ (age)" and a "coverage limited in this region" notice; prefer IMD radar/satellite products where license allows.
- Status: OPEN — NEEDS-VERIFY callback identity in WeatherApp (08)

## MAP-10 — P1 — MapLibre integration may access the inner map before it exists
- `MapLibreTileLayer.tsx`: `createTileLayer` calls `layer.getMaplibreMap()` immediately after constructing the Leaflet layer and BEFORE it is added to the map; in `@maplibre/maplibre-gl-leaflet` the inner MapLibre instance is created in `onAdd`, so the first `syncAirportLayers(...)` call is a no-op (airport label filtering by mode is not applied on first mount) and `updateTileLayer` may call `maplibreMap.setStyle` on `undefined` (TypeError) if props change before attach. No handling of WebGL context loss (blank map after tab/app switch on mid-range Android). `style` prop is ignored (only `url` used). Version `@maplibre/maplibre-gl-leaflet@0.1.3` + maplibre-gl 5.x compatibility unverified. Heavy `JSON.stringify(layer.filter)` per layer on each sync.
- Fix: attach in `layer.on("add")`/`onAdd` or use `layer.getMaplibreMap()` guarded + `map.once("load")`; listen to `webglcontextlost/restored`; test on a real mid-range tablet; consider dropping Leaflet+bridge and using MapLibre only (CFG-11).
- Status: OPEN — NEEDS-VERIFY on device

## MAP-11 — P2 — Visible rendering bugs in `MapShell`
- (a) City popup uses `${temp}°C` and `${c.windSpeed?.toFixed(1)} m/s` INSIDE JSX text → React prints a literal `$` before the value ("$31°C", "$3.2 m/s") — template-literal syntax mistaken for JSX. Wind unit ignores user setting.
- (b) `{mode === "aviation" && (routeWaypoints?.length || proximityTargets?.length) && (<RouteLayer …/>)}`: when both arrays exist but are EMPTY the expression evaluates to `0`, which React renders as a visible "0" inside the map container. (Only when parent passes `[]` — verify in WeatherApp.)
- (c) `formatDMS` can output `60.0″` (e.g. 59.96 s rounds up) — carry not handled.
- (d) `MapShell` does not pass `aircraftSymbol` to `RouteLayer`, so a helicopter is always drawn as a fixed-wing symbol (rotary-wing SVG unused).
- (e) `AirportMarker` effect omits `fetchMetar` from deps and re-fetches METAR on every toggle (no cache).
- Status: OPEN

## MAP-12 — P2 — "You are here" marker has no accuracy ring, heading or age; shares style with airports
- `userLocation` = cyan circle r=10 (same hue as helipads). No accuracy circle, no stale/approximate indication (STO-01/02: `approximate` positions can be drawn as exact).
- Fix: dedicated marker (dot + accuracy circle + heading wedge), grey/dashed when approximate or stale > 10 s.
- Status: OPEN

## MAP-13 — P2 — Overlay "pilot tips" contain operationally questionable claims
- `OVERLAYS` texts: Snow/Ice layer → "Structural icing risk"; Humidity → "carburettor icing probability" (turbine helicopters don't have carburettors); Pressure → "QNH setting" (OWM pressure tile is model MSL pressure, not QNH); Radar → "avoid red/purple". These read as authoritative guidance.
- Fix: neutral descriptions ("Model precipitation overlay — not an operational product"); add an app-wide "Planning aid, not an approved source" disclaimer.
- Status: OPEN

## MAP-14 — P2 — No obstruction / restricted-area / Shikra flying-area layers
- Project notes mention obstructions, restricted areas and helipads around the Shikra flying area (OpenAIP/Open-Elevation integration). None exists in map code; static helipad list has 15 entries (SRV-18). 
- Fix: add a local, user-editable GeoJSON layer system (obstacles with height AGL/AMSL, areas, routes) + import/export (STO-08).
- Status: OPEN

## MAP-15 — P2 — Color-only encoding for flight category and Beaufort; no legend; many markers without declutter
- VFR green / MVFR blue / IFR red / LIFR purple dots (red-green vulnerable), no letters/shapes, no legend component visible in this file; at zoom 4-6 all 23 airports + 15 helipads + 16 waypoints + 45 cities overlap.
- Fix: add category letter inside marker, legend, clustering/zoom-based visibility.
- Status: OPEN

## MAP-16 — P3 — Selected-pin `animate-bounce` runs forever (constant repaint); several emoji glyphs used in popups/markers (🌡️💨👁☁🚁⏳) render inconsistently on Android OEM fonts
- Status: OPEN

## MAP-17 — INFO — Possible SSR issue to verify
- `MapShell.tsx` imports `leaflet` at module top level and creates an icon at module scope (guarded by `typeof window`), but `L.Icon.Default.mergeOptions` runs at import. If `WeatherApp` imports MapShell statically in an SSR route, the server would evaluate `leaflet` (touches `window`) and crash — verify it is lazy/ClientOnly in WeatherApp (08).

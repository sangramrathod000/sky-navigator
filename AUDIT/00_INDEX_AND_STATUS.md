# SKY NAVIGATOR — AUDIT INDEX & HANDOFF STATUS

Started: 2026-10-10 | Auditor: Claude | Target: Android phones + tablets (Capacitor), used by helicopter/flight crews

## HOW ANOTHER AGENT SHOULD USE THIS FOLDER
1. Read this file first (status table below shows what is audited / fixed).
2. Each module has its own findings file: `NN_<module>.md`. Findings are written IMMEDIATELY after each file is read, so nothing lives only in reasoning.
3. Every finding has an ID (e.g. `CFG-01`), severity, file, problem, fix, and status.
4. Severity: **P0** = crash / wrong safety data / data loss / security, **P1** = broken feature or serious Android issue, **P2** = edge case / UX defect, **P3** = polish. `P0-SAFETY` = can show "all clear"/invented data to a crew.
5. After fixing a finding, change its Status from `OPEN` to `FIXED (date, what changed)`. Do not delete findings. (Files can be re-written whole; keep all IDs.)
6. Fix order: all P0-SAFETY -> other P0 -> P1 -> P2 -> P3. One finding at a time, verify, then mark.
7. IF AUDIT IS INCOMPLETE: continue with the first row below whose "Audited" column is NO.
8. Validate before coding (user's own build philosophy): curl every external API (isigmet, metar bulk, Open-Meteo elevation) before changing code.

## PROJECT FACTS (verified from file tree)
- Root: `D:\Sky Navigator\sky-navigator`
- Stack: TanStack Start/Router (SSR, Nitro, Cloudflare target by default) + React 19 + TS + Vite 7 + Tailwind 4 + shadcn/ui, Capacitor 8 Android wrapper, Lovable-generated, bun + npm lockfiles both present
- Android package: com.skynavigator.app, minSdk 24, target 36, AGP 8.13, Java 21
- NO Python/FastAPI backend in this folder (earlier notes were wrong or from an older version)
- Maps: Leaflet + react-leaflet + leaflet-velocity AND maplibre-gl (via maplibre-gl-leaflet bridge)
- Server functions (`*.functions.ts`) = TanStack createServerFn => need a running server
- Data source: Open-Meteo (model data), NOAA AWC (METAR/SIGMET), IMD RSS, Open-Elevation, Nominatim

## AUDIT PLAN (order) AND STATUS
| # | Area | Files | Findings file | Audited | Fixed |
|---|------|-------|---------------|---------|-------|
| 01 | Config / build / deps | package.json, vite, capacitor.config, tsconfig, eslint | 01_config_build.md | YES (14) | NO |
| 02 | Android native | manifest, gradle, styles | 02_android_native.md | YES (13) | NO |
| 03 | PWA / service worker | manifest.json, sw.js | 03_pwa_sw.md | YES (8) | NO |
| 04 | Shell / routes / settings page | __root, router, routes/*, hooks, error pages | 04_shell_routes_settings.md | YES (20) | NO |
| 04b | styles.css | src/styles.css | 04b_styles.md | YES (10) | NO |
| 05 | Server functions A (aviation + config data) | aviation.functions.ts, config.ts | 05_server_functions.md | YES (19) | NO |
| 05b | Server functions B (ground/marine/geo/grid/types) | ground, marine, geo, grid, types | 05b_server_functions_partB.md | YES (15) | NO |
| 06 | Core logic | flightMath, flightPlan, routeUtils, aircraft, hudParams, scales | 06_core_logic.md | YES (12) | NO |
| 07 | Map components | MapShell, MapLibreTileLayer, RouteLayer, mapStyles, mapPreferences | 07_map.md | YES | NO |
| 08a | HUDs | ActualFlightHUD, LiveFlightHUD, ProximityAlerts, FlightHudRouteControls | 08a_hud_proximity.md | YES (15) | NO |
| 08b | Small panels | InFlightWeatherPanel, DirectToPanel, FlightParamStrip | 08b_inflight_directto_paramstrip.md | YES (15) | NO |
| 08c | Mid panels | AirportBriefingPanel (14), WeatherLayerPanel + AttachmentManager (14), WorkoutPanel (10) | 08c1_airport_briefing.md, 08c2_layers_attachments.md, 08c3_workout.md | YES (38) | NO |
| 08d | Big panels | AircraftParametersPanel (10, 08d1) DONE; FlightPlanPanel (31, 08d2a-d) DONE; WeatherApp (28, 08d3a-c) DONE | 08d1_aircraft_params.md, 08d2a..08d2d_flightplan_*.md, 08d3a..08d3c_weatherapp_*.md | YES (69) | NO |
| 09 | Offline / storage / geolocation | offline/routeCache, settings/apiKeys, geolocation, attachments | 09_offline_storage.md | YES | NO |
| 10 | Mobile UX / design system | DraggablePanel, ui/* usage, sidebars, sheets | 10_mobile_ux_design.md | YES (13) | NO |
| 99 | Master prioritized fix list | all | 99_MASTER_FIX_LIST.md | NO | NO |

## NEW P0-SAFETY (session 3, FlightPlanPanel)
- FPS-06 aircraft edits + custom aircraft NEVER reach the plan engine (setAircraftOverride does not exist; custom id falls back to AIRCRAFT[0]); FPS-23 missing wind = calm wind; FPS-24 green tick = tank-fit only; FPS-01 marker weather from midnight slot; FPS-02 CB rule; FPS-17 blank field crashes panel (persisted); FPS-19 plates keyed by ident 'HLP'; FPS-25 'Reset to auto' does nothing.
- WA-21 cache writes FAKE METAR + FAKE NOTAMs for every airport; WA-01/WA-23 offline mode shows invented VFR/8kt/10km/'Calm'; WA-02 offline cache auto-deleted on every online mount; WA-04 silent failures + stale wrong-point data; WA-05 in-flight winds applied to wrong legs.

## TOP RISKS SO FAR (summary — details in files)
P0-SAFETY (app can show invented or "all clear" data):
1. SRV-01 fabricated METAR (synthetic text + hard-coded VFR fallback)
2. SRV-02 SIGMET endpoint wrong (airsigmet vs isigmet) + failure shown as "none"
3. SRV-03 terrain lookup failure = 0 ft => no terrain caution
4. SRV-04 airport VFR/IFR derived from cloud-cover heuristic
5. SRV-05 / SRVB-05 missing data silently becomes 0 (calm wind, CAPE 0, 0 m waves)
6. SRV-06 fabricated navaid/fix coordinates
P0 other:
7. CFG-01/02 APK loads from dev laptop IP over HTTP; SSR architecture cannot be bundled offline
8. AND-01 no location permission in manifest => GPS dead
9. CORE-01 `crypto.randomUUID` crashes on insecure origin (add waypoint fails); also blocks geolocation/SW
11. PWA-01 service worker may serve stale weather
P1 headline: light Android theme for dark cockpit app; no edge-to-edge/safe-area; touch targets 32px; himalayan altitudes impossible (max 10,000 ft); wrong mag-var model; remaining-route logic; pm25ToAqi gaps.

- 2026-10-10 (session 3): read 08d1 (complete). Audited FlightPlanPanel.tsx fully (2207 lines) + cross-checked lib/weather/flightPlan.ts -> 08d2a/b/c/d (FPS-01..31). NEXT: WeatherApp.tsx (08d3), then 10 (mobile UX), then 99 (master list).
- 2026-10-10 (session 3): WeatherApp.tsx fully audited -> 08d3a/b/c (WA-01..28). All of 08d done. NEXT: 10_mobile_ux_design.md (DraggablePanel, ui/*, sheets), then 99_MASTER_FIX_LIST.md. Brand note: UI header still says 'Trilok' (same product).
- 2026-10-10 (session 3): area 10 audited -> 10_mobile_ux_design.md (UX-01..13). NEXT: 99_MASTER_FIX_LIST.md (only remaining audit item).

## NOTE ON MEMORY MISMATCH
Earlier notes described React + FastAPI backend with AIS/INSAT layers, Glide Advisor, Trilok P2P sync. The folder actually contains a TanStack Start app with Capacitor Android wrapper and NO Python backend; AIS/INSAT/Glide/P2P not seen so far in lib code. Auditing what is on disk. Ask owner if another (newer) folder exists.

## LOG
- 2026-10-10: SRV-04, SRVB-05, SRV-05, SRV-06, MAP-01/02, AB-01/02/03/04/07, WA-01/04/05/15/22/23, and FPS-23 fixed. Failed/missing weather data remains null; unverified navaids, generated NOTAM/warning text, radio frequencies, ILS details, fabricated TAF/runway values, and mislabeled cache values are removed. Typecheck/build pass.
- 2026-10-10: FPS-01 fixed; marker weather uses current Open-Meteo fields, preserves calm wind, reports unavailable on HTTP failure, and identifies model data with fetch time. Typecheck/build pass.
- 2026-10-10: FPS-02 fixed; removed the unsupported CB temperature heuristic and shows neutral NO DATA without a convection feed. Typecheck/build pass.
- 2026-10-10: FPS-03 fixed; removed missing wind/temp defaults, require manual direction/speed, and preserve unknown temperature. Typecheck/build pass.
- 2026-10-10: PWA-01 fixed; service worker caches only same-origin app assets, manifest, and icons; API/RPC/navigation requests bypass its cache. Typecheck/build pass.
- 2026-10-10: APP-01 fixed; removed the fabricated terrain scanner, false AGL value, and associated terrain warning. Typecheck/build pass.
- 2026-10-10: APP-04 fixed; unsupported performance margins and aircraft-limit cues removed, panel explicitly simulation-only, and unknown fuel-mass conversion displays NO DATA. Typecheck/build pass.
- 2026-10-10: APP-02 fixed; removed phone-orientation/GPS sensor inputs from the simulator and retained the permanent NOT FOR FLIGHT banner. Typecheck/build pass.
- 2026-10-10: APP-03 fixed; removed default/simulated fuel quantity, endurance, and reserve/divert advisories; the panel reports NO DATA. Typecheck/build pass.
- 2026-10-10: FPS-06 fixed; resolved built-in/custom aircraft settings now feed the route calculation engine and totals. Typecheck/build pass.
- 2026-10-10: FPS-24 fixed; removed the capacity-only all-clear and assumed fixed reserve; fuel status is explicitly NO DATA. Typecheck/build pass.
- 2026-10-10: WLP-01 fixed; GIBS is identified as intermittent imagery, acquisition time is not invented, and the unsupported CB hazard control is removed. Typecheck/build pass.
- 2026-10-10: HUD-01 fixed; simulator is unmistakably labeled and its position cannot overwrite the GPS position or trigger proximity alerts. Typecheck/build pass.
- 2026-10-10: HUD-02 fixed; real-flight HUD gates all values on a fresh ≤100 m reported-accuracy fix and clears data on GPS loss. Typecheck/build pass.
- 2026-10-10: WA-03 and WA-14 fixed. Offline point samples now use a 15 NM Haversine limit with source, coordinates, distance, and age shown; the aviation sidebar uses feet for altitude and kilometres for visibility. Typecheck/build pass.
- 2026-10-10: STO-01 fixed; current-position lookups require high-accuracy fresh fixes, reject positions older than 10 seconds, and preserve the browser fix timestamp. Typecheck/build pass.
- 2026-10-10: Reconciled 27 stale master-list checkboxes with findings already marked FIXED; next open master-list finding was SHELL-01.
- 2026-10-10: SHELL-01 fixed; provider handlers execute on-device and the settings page no longer claims keys are sent through or never logged by an app server. Typecheck/build pass.
- 2026-10-10: SRVB-01 fixed; user credentials are not placed in provider URLs, and endpoint inputs containing credentials use POST semantics. Typecheck/build pass.
- 2026-10-10: STO-05 fixed; web builds keep keys in memory, Android uses app-private Preferences, hydration and persistence errors are handled, and Clear all is available. The UI discloses Preferences is not Keystore-backed. Typecheck/build pass.
- 2026-10-10: HUD-03 fixed; GPS course over ground is labeled TRK (TRUE), not HDG. Typecheck/build pass.
- 2026-10-10: HUD-04 fixed; GPS height is identified as WGS84 ellipsoid altitude, vertical accuracy is shown, ft/m settings are applied, and an explicit non-MSL/non-barometric clearance warning is displayed. Typecheck/build pass.
- 2026-10-10: AB-05/06, WA-21, SRV-02, SRV-03 failure handling, SRV-01 comment cleanup, and IFW-01 fixed; SRV-05 partially implemented. See `AUDIT/FIX_LOG.md` for verification and remaining scope.
- 2026-10-10: SRV-02, AB-05/06, WA-21 fixed; SRV-01 commented fabrication deleted. Details and verification in `AUDIT/FIX_LOG.md`.
- 2026-10-10: STEP 2 dependency/build check: `npm install`, `npm run typecheck`, and `npm run build` pass; `dist/client/index.html` exists and matches Capacitor `webDir`. Required Capacitor plugins are declared and installed.
- 2026-10-10: SRV-02 API portion updated to `isigmet`, India FIR filtering, expiry filtering, and explicit error status. No SIGMET consumer exists in `src/`, so UI integration remains in progress.
- 2026-10-10: Index created, directory tree captured. Areas 01-06 audited and written (111 findings).
- 2026-10-10 (session 2): index was stale; 07, 08a, 09 files existed on disk -> marked done. Wrote 08b. New P0-SAFETY: IFW-01 (invented cloud base / CB tops, floor 1000 ft, defaults 28C/-5C), DT-01 (Direct-To ETE divides by WIND speed).
- 2026-10-10 (session 2): wrote 08c1/08c2/08c3. New P0-SAFETY: AB-01..AB-07 (Airport briefing shows GENERATED radio freqs incl. possible 121.500 guard, GENERATED ILS, FAKE NOTAMs, STATIC FAKE TAF, default METAR values 32C/1013hPa, default green VFR, hard-coded runway 11,800 ft), WLP-01 (GIBS polar-orbit imagery labelled LIVE + 'Analyze CB' hazard button). Next: 08d (AircraftParametersPanel, FlightPlanPanel, WeatherApp), then 10, then 99 master list.

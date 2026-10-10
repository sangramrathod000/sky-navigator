# 08d2a — FlightPlanPanel.tsx lines 1-700 (helpers, state, effects, search, POIs)

Audited: 2026-10-10 (session 3) | File: src/components/weather/FlightPlanPanel.tsx (103 KB). IDs: `FPS-xx`.
Remaining part of this file (line 700 -> end, JSX/modals) is in 08d2b (if it does not exist yet, continue from line 700).

## FPS-01 — P0-SAFETY — Marker weather snapshot uses the WRONG hour (midnight, not "now")
- `fetchMarkerWeather`: URL asks `hourly=...&forecast_days=1&timezone=auto`, then `const idx = 0; // first hourly slot is ~now`. With forecast_days=1 the first hourly slot is **00:00 local today**. So `tempC` and `visKm` shown for a helipad/marker can be up to 23 h old (night 24 C at 15:00 when it is 38 C; visibility from pre-dawn mist). Only wind/direction/code come from `current_weather` (correct), so the card mixes "now" wind with "midnight" temp/visibility.
- Also `cw?.windspeed ? ... : undefined` -> calm (0 km/h) becomes "missing" (falsy); `visKm` can be Open-Meteo model visibility (capped ~24 km), not observed.
- Fix: request `current=temperature_2m,visibility,wind_speed_10m,wind_direction_10m,weather_code` (Open-Meteo `current`), or pick the hour index by `data.hourly.time` nearest to `cw.time`. Treat 0 as valid. Label "model data" + fetchedAt.
- Status: FIXED (2026-10-10, marker weather now requests current Open-Meteo temperature/visibility/wind/code rather than hourly index 0; zero wind is retained, HTTP failures return no data, and the card labels the feed as MODEL with fetch time. Typecheck/build pass.)

## FPS-02 — P0-SAFETY — `cbRisk()` is a made-up rule and returns "Low CB" (green) when data is missing
- `if (tempC === undefined) return "low"` -> no data = green "Low CB". `tempC > 5 => "high" ("CB likely")`, `> -5 => "moderate"`, else low. A single temperature (leg wind temp) says nothing about convection: a 30 C monsoon day with no CB shows "CB likely" for every leg; a cold-front CB with leg temp -10 C shows green "Low CB". Colours `CB_COLOR` / `CB_LABEL` are shown to the crew as a hazard indicator.
- Same family as IFW-01 / WLP-01. Fix: remove; if kept, show "CB: no data" grey when undefined, base on CAPE/lifted index/radar-satellite tops (SRVB-05), label "model guidance - not a hazard forecast".
- Status: FIXED (2026-10-10, removed temperature-based CB risk scoring and green all-clear fallback. CB status now shows neutral NO DATA until a valid convection data source is integrated; temperature is no longer treated as ISA. Typecheck/build pass.)

## FPS-03 — P0-SAFETY — Missing wind/temperature shown/applied as 0 kt and 15 C
- `setWindField` pre-fills dir/spd from `l.wind?.dirFromTrue ?? 0`, `speedKts ?? 0` and temp `?? 15`. `applyWindEdit` builds `newWinds` copying every leg and defaulting `tempC ?? 15`, then `fp.setLegWinds(newWinds)` -> after ANY single-leg edit, the other legs that had no temp get an invented 15 C (not ISA-corrected to altitude, not flagged as manual).
- Effect: a leg whose wind failed to load displays "0 kt" pre-filled; pressing Apply (or editing temp only) locks in calm wind => ETE/fuel optimistic/pessimistic wrongly, no "manual" marker.
- Fix: keep `undefined`; show "-- (no data)"; require explicit entry; mark legs as `source: "model" | "manual"` and show it.
- Status: FIXED (2026-10-10, wind/temp editor fields no longer prefill missing data with calm/15°C. Direction and speed are required and range-checked; temperature remains absent unless supplied; editing one leg no longer injects temperatures into other legs. Missing temperature is shown as NO DATA. Typecheck/build pass.)

## FPS-04 — P1-SAFETY — Proximity list drops real helipads (key collision)
- `collectProximityPois.tryAdd` dedups on `` `${kind}:${ident}` `` and helipad ident is `h.name.slice(0, 8).toUpperCase()`. Pads named "Mumbai High A" / "Mumbai High B" / "Mumbai High North" all become `MUMBAI H` -> only the first is shown in "nearby waypoints" (the list a crew would use for diversion/landing site). `collectRoutePois` uses coordinates in the key (OK) but still shows duplicate idents.
- Search: all helipad results get `ident: "HLP"`; user markers are typed "fix" and lose `markerId` (cannot be distinguished or linked back).
- Fix: use stable `id` for helipads (add to INDIA_HELIPADS) and key by id/lat/lon; show full name.
- Status: OPEN

## FPS-05 — P1 — `toParams()` fabricates performance values for every built-in aircraft
- For every aircraft: `vnoKts = vneKts - 10`, `powerSettingPct 75`, `climbRateFpm 800`, `descentRateFpm 500`, `oatLimitHigh 50`, `oatLimitLow -20`, `aircraftSymbol` from `category === "Helo"`. None are from POH/RFM (Bell 407 Vno != Vne-10; helicopters have no "Vno" in same sense; OAT limits vary by type; climb rate depends on weight/DA). These feed HUD/sim (`onAircraftChange`) and are shown in the settings editor as if they were the aircraft's data.
- Fix: leave unknown fields undefined/"not set" until the operator enters them; source-tag presets (NEEDS-VERIFY vs POH).
- Status: OPEN

## FPS-06 — P1 — Aircraft override push to the planning engine is incomplete and silently optional
- `(fp as any).setAircraftOverride?.({...})` — optional-call on an `as any` cast: if `useFlightPlan` does not expose it, nothing happens and no error (NEEDS-VERIFY in lib/weather/flightPlan.ts; see APP-05).
- Effect deps are only `[cruiseKts, fuelBurnGph, fp.aircraftId]`, so editing fuel capacity, range, service ceiling, Vne, max crosswind never reaches the engine (range/reserve/ceiling/crosswind warnings use stale values) although the same edits are saved to localStorage and passed to `onAircraftChange`. `paramOverrides` is plain React state and is NOT persisted except through the unguarded localStorage write below.
- Status: OPEN

## FPS-07 — P1 — localStorage: unguarded writes, unvalidated reads, hydration mismatch
- `saveCustomAircraft`, `saveCustomMarkers` and the sync `useEffect` call `localStorage.setItem` with no try/catch (quota/private mode/WebView storage-disabled throws inside event handlers/effects -> modal save appears to do nothing or whole panel error boundary). `JSON.parse(localStorage...)` is only try/caught for syntax; a non-array value (`{}`, `null`, old schema) is returned as-is -> `[...builtInParams, ...customList]` throws "not iterable" and the panel crashes on every open until storage is cleared.
- `useState(() => loadCustomAircraft())` / `loadCustomMarkers()` return `[]` on the server and real data on the client -> SSR hydration mismatch (TanStack Start renders on server). Load in `useEffect` or `useSyncExternalStore`.
- Three overlapping storage keys written every render change: `skyNav_activeAircraftId`, `skyNav_aircraftOverrides`, `skyNavigator_customAircraft` (see STO-08, HUD-10).
- Status: OPEN

## FPS-08 — P1 — Elevation lookup for markers is unreliable and unlabelled
- `fetchElevationFt` hits `api.open-elevation.com` (public, frequently down/slow, SRTM ~90 m grid) and returns `null` on any failure; ocean/rig positions return 0 m; building/roof helipads get ground elevation (error tens to hundreds of ft). Result `Math.round(m*3.28084)` is stored as `elevFt` and later used as pad elevation without a "DEM estimate" label. See SRV-03.
- The auto-fetch effect depends on `editMarker?.lat/lon` -> every keystroke while typing coordinates fires a request (rate limit, race: `cancelled` flag only ignores the setState).
- Fix: debounce, label "DEM estimate +-30 m / confirm with AIP", allow explicit pilot override flag.
- Status: OPEN

## FPS-09 — P2 — Performance: POI scans on every render
- `collectRoutePois(legs, customMarkers)` and `collectProximityPois(currentPosition, ...)` loop over ALL `AVIATION_STATIONS` + `INDIA_HELIPADS` + `INDIA_WAYPOINTS` + markers (x legs) on each render with no `useMemo`; `currentPosition` updates every GPS/sim tick and re-renders this 103 KB component. Wrap in `useMemo`, throttle position to ~1 Hz / 0.5 NM movement.
- Status: OPEN

## FPS-10 — P2 — Misc correctness / polish
- `wmoDescription`: code 1-3 all return "Partly cloudy" (3 = overcast); freezing drizzle/rain (56,57,66,67) shown as plain Drizzle/Rain; 4-39 branches are unused WMO classes (Open-Meteo returns 0,1,2,3,45,48,51-57,61-67,71-77,80-82,85,86,95,96,99). Fine for display, wrong for hazard use.
- `blankMarker().id = marker_${Date.now()}` (two quick adds collide); default `kind: "helipad"`, `surfaceType: "concrete"` pre-filled as if known.
- `useEffect` without deps runs `JSON.stringify(activeParams)` every render (cheap but needless).
- `searchMatches` slice(0, 8) cuts after concatenation so a text like "MUM" returns 8 airports and never reaches helipads/markers.
- Status: OPEN

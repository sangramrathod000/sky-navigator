# 08d3b — WeatherApp.tsx part B (left sidebar data cards, map wiring, selected-point overlay) — stripped lines ~800-1290

Audited: 2026-10-10 (session 3). IDs continue `WA-14..`. Next: stripped line ~1290 onward (`<ProximityPanel`, in-flight HUD wiring, bottom/right panels) through `OfflineCacheWidget` (~1690-1927).

## WA-14 — P0-SAFETY — Mixed units in the Aviation sidebar (ft / m / km / mi on one card)
- Winds aloft in **ft**/kt, but `Freezing Lvl` is printed in **metres** (`Math.round(ceiling.freezingLevel)` + "m"): a freezing level of 4,500 m is read as 4,500 ft (3.3x error - icing decision). `Visibility` in the ceiling grid is **km**; the matched-airport line prints visibility in **"mi"**; the "Next 12 Hours" list divides by 1609 -> **statute miles** with no unit label shown in the header. Ground mode wind is **m/s** while aviation uses kt. India aviation (DGCA/IMD METAR) uses metres/km for visibility and ft for cloud/altitude.
- Missing numbers render as `NaN` (e.g. `Math.round(undefined)`, `(undefined/1000).toFixed(1)` -> "NaN km", "NaNm") instead of "no data" (SRV-05 family).
- Fix: one unit policy (ft, kt, km/m vis, hPa, UTC) with a settings switch; format helper that returns "--" for non-finite.
- Status: FIXED (2026-10-10, freezing level is converted to feet, all visibility displays use kilometres, and forecast visibility and unit groups are labeled consistently. Missing values display NO DATA. Typecheck/build pass.)

## WA-15 — P0-SAFETY — Nearest-airport card: "airport weather" for a point up to ~30 km away; category colour is the heuristic
- `nearAirport` = min over `AVIATION_STATIONS` of `Math.hypot(dLat, dLon)` in DEGREES (no cos(lat); ~33 km N-S), shown when `d < 0.3` as "ICAO - Name" with `matched` wind/vis and a VFR/MVFR/IFR/LIFR badge. The numbers are not labelled with distance, observation time or source; category comes from the server heuristic (SRV-04) and in offline mode from WA-01 constants.
- Fix: haversine, show "KNPC 12 NM", METAR time/age; badge only from a real METAR flight category; grey when METAR older than ~90 min.
- Status: FIXED (2026-10-10, nearest airport uses haversine NM and reports separation; only fresh NOAA-observed flight category is colored and stale/missing observations show NO OBS. Typecheck/build pass.)

## WA-16 — P1 — "Next 12 Hours" forecast: time base, timezone and thresholds unverified
- Hours rendered with `new Date(f.time).toLocaleTimeString("en-IN", {hour12:false})`: if the server returns Open-Meteo local-time strings without offset (default for `timezone=GMT/auto`), the browser parses them as device-local time -> times can be shifted by up to 5h30 (NEEDS-VERIFY in aviation.functions `getAviationForecast`). No time-zone label anywhere; aviation products (METAR/TAF/SIGMET) are UTC/Z, the app shows IST HH:MM without saying so.
- NEEDS-VERIFY first row = current hour, not 00:00 (same trap as FPS-01).
- Cloud % coloured by `cloudLow` thresholds (>60 red, >30 amber, else green) but the number printed is total `cloudCover`; thresholds invented; no ceiling/vis limits, so "green" can sit next to 0.3 mi visibility.
- Status: OPEN

## WA-17 — P1-SAFETY — One stray map tap re-routes the flight
- In-flight Direct-To pick: `onSelect` -> `if (inFlightDirectToPick && livePos) { activateDirectToRoute(p); return; }` replaces the whole plan with `[ACFT, ident]` immediately (no confirm, no undo; see WA-10). `fpPickMode`/`inFlightMarkPick` open the marker modal instead (safer). Touch on a moving aircraft/tablet in turbulence will mis-hit the map.
- Fix: show the same DirectTo confirmation card first; keep previous route for "Undo".
- Status: OPEN

## WA-18 — P1 — IMD alerts shown without issue time/validity/area; list capped at 5 titles
- Ground mode: `alerts.slice(0, 5)` printing only `a.title`; no severity colour per item, issued/expiry time, affected districts, link or source age. A days-old RSS item looks current; items 6+ are invisible (no "+N more"). With WA-04 a failed feed shows nothing.
- Status: OPEN

## WA-19 — P2 — In-flight "Winds at aircraft" overlay
- Rendered from `liveWinds` (refetched only when the 0.1-degree bucket changes; errors swallowed) so "Fetching winds at aircraft…" can remain forever; no valid-time/age; coordinates in decimal here but DMS in the sidebar (toDMS can print `60.0"` instead of carrying to the minute - trivial rounding bug in `toDMS`).
- Panel offset `bottom: stripOffset + 12` depends on `stripHeight` from FlightParamStrip (fine) but DraggablePanel position is not clamped to safe areas (UX-10 pending).
- Status: OPEN

## WA-20 — P2 — Misc
- API keys are saved from the layer panel via `saveApiKeys({...userKeys, ...})` and then sent to the server in `data: { userKeys }` for ground/aqi/geocode calls (SHELL-01 / SRVB-01 already open).
- Map wrapper `onClick` ignores clicks inside `.leaflet-container`, so the DirectTo popup is closed only by its own X or by clicking outside the map; harmless.
- Large amount of `any` state (`current, forecast, winds, ceiling, liveWinds, activeAircraftParams`) hides unit/shape mistakes like WA-14/WA-08.
- Status: OPEN

# 08d3c — WeatherApp.tsx part C (HUD wiring, menus, legend, OfflineCacheWidget) — stripped lines ~1290-1927 (END OF FILE)

Audited: 2026-10-10 (session 3). IDs continue `WA-21..`. **WeatherApp.tsx fully audited: WA-01..WA-28 across 08d3a/b/c.**

## WA-21 — P0-SAFETY — "Cache Now" writes a FAKE METAR and FAKE NOTAMs for every airport
- In `OfflineCacheWidget.handleStartCache`, for each airport: `metar: `${a.icao} ${new Date().getUTCDate()}1200Z 24008KT 9999 NSC 31/22 Q1012 NOSIG`` and `notams: ["<ICAO>: RUNWAY WIP (WORK IN PROGRESS) NEAR TAXIWAY CHARLIE. TAXI SPEED RESTRICTED TO 10KTS.", "<ICAO>: BIRD CONCENTRATION IN THE VICINITY OF AIRFIELD."]`. Nothing is fetched; the text is invented, stamped "today 1200Z" (and malformed: day < 10 gives `91200Z`). Offline, briefing code that reads `cache.stations[icao].metar/notams` (see AB-02..04, AB-05) shows it as a real observation: calm 8 kt, 9999, NSC, NOSIG = "all clear" plus identical fake NOTAMs at every field. The widget text promises "Corridor Weather, NOTAMs, METARs".
- Fix: cache real METAR/TAF (with obs time) from the server function or store nothing; NOTAMs only from an actual source (see AB-03); mark absent items "not cached".
- Status: FIXED (2026-10-10, removed fabricated METAR/NOTAM cache properties; `WeatherApp.tsx`)

## WA-22 — P0-SAFETY — Cache "success" is reported even when fetches failed; "corridor" is only waypoint points
- Per waypoint the six fetches (`current, forecast, aqi, winds, ceiling, waves`) sit in ONE try/catch: the first failure aborts the rest and the entry is still stored with `null`s; the toast always says "Route cache successfully saved! You are ready for offline operations." Aviation 12-hour forecast (`fetchAvForecast`) is passed in but never fetched/cached (offline aviation `avForecast` is set from the GROUND 7-day object `cw.forecast`). `cachedAt` is saved but never shown (status = route name + point count), so age is invisible (WA-03).
- Only the waypoint coordinates are cached (no points between waypoints; WA-03 matches within 1 deg), and the progress UI has artificial `await setTimeout(600/400 ms)` per point plus sequential awaits with no timeout (20 waypoints x 6 calls x slow network = minutes with no cancel).
- Possible quota overflow: all `cities/airports/ports` plus 6 weather objects per point in localStorage (5 MB) - NEEDS-VERIFY `saveRouteOfflineCache` error handling (see 09_offline_storage).
- Fix: per-item status/ok flags, fail the cache (or show which items are missing), `Promise.allSettled`, timeout + cancel, sample corridor every ~10-15 NM, show cache age and coverage.
- Status: FIXED (2026-10-10, cache feeds settle independently with 10 s bounds; missing feeds are stored/reported; storage failure and cancellation are surfaced; corridor points are sampled every 12 NM; cache age, coverage, and aviation forecast are handled correctly. Typecheck/build pass.)

## WA-23 — P0-SAFETY — Offline round-trip hacks turn data into wrong labels (refines WA-01)
- Caching stores city TEMPERATURE in the `elevation` field (`elevation: c.temperature`) and port Beaufort in `elevation: p.beaufort`; offline reading maps them back as `temperature` / `beaufort`, but `beaufortLabel` is hard-coded "Calm" for every port even when the cached force was 7, `weatherCode: 0`, wind 5 kt/090 fixed. So offline ground temps are stale (no age) and marine ports always say "Calm".
- Status: FIXED (2026-10-10, removed city temperature/port Beaufort values from the elevation field and migrates these mislabeled values out of old caches. Typecheck/build pass.)

## WA-24 — P1-SAFETY — Three different aircraft sources inside one flight
- Plan engine and proximity alerts use the catalog aircraft (`fp.aircraft`, `liveGs || fp.aircraft.cruiseKts`); `LiveFlightHUD`/`ActualFlightHUD` receive `aircraftOverride={activeAircraftParams}` = the panel's edited params (with fabricated defaults, FPS-05); LiveFlightHUD also reads localStorage overrides (HUD-10). ETE/fuel/XW warnings on the plan card, HUD and proximity time-to-site can therefore disagree (see FPS-06: edits never reach the engine). `activeAircraftParams` is `null` until FlightPlanPanel has mounted once.
- Fix: single resolved-aircraft store passed to engine and HUDs (APP-05).
- Status: OPEN

## WA-25 — P1-SAFETY — Flight state lives only in React state
- `flightMode`, `livePos`, `flightStartTime`, `dismissedProx`, `hudOpen` are plain `useState`. If Android recreates/kills the WebView (memory pressure, screen-off, rotate, crash) the app returns to planning mode: tracking, elapsed time and the active route position are lost with no resume prompt; "Exit" buttons call `onExit` without confirmation. For a flight tool, persist an "active flight" record (route id, start time, last fix) and offer "Resume".
- Status: OPEN

## WA-26 — P1 — Critical in-flight functions hidden behind a 3-dot menu; simulator reachable as "Parameters"
- Flight Plan, Parameters and Flight HUD are behind `MoreVertical` -> two taps. The "Parameters" entry opens `AircraftParametersPanel` (the instrument SIMULATOR with fake EGPWS/fuel, APP-01..04, APP-09) with no "SIMULATION" label in the menu. Easy to open the wrong screen in flight.
- Status: OPEN

## WA-27 — P2 — Map legend does not follow the real layer scales
- `LEGENDS` is a static table (wind in kt 0-60+, temp -20..45, precip mm/h, pressure 980-1040) not tied to the active overlay palettes; OpenWeatherMap wind tiles are m/s and RainViewer/GIBS have their own scales (NEEDS-VERIFY against WeatherLayerPanel/MapShell). A wrong legend is worse than none (a "40 kt" colour that is really 40 m/s).
- Status: OPEN

## WA-28 — P3 — Dead code / branding
- Unused imports/values: `hasOfflineCache`, `INDIA_BOUNDS`, `fetchAvForecast` param, `Fragment` partly, `PanelRightOpen` etc.; `forecast.time.map` assumes shape (ground only). Header brand text is still **"Trilok - Weather Intelligence"** (this is the same product as "Sky Navigator"; earlier notes on Trilok/P2P belong to this code line) - decide on one name for UI, package id, manifest and splash.
- Status: OPEN

---
## SUMMARY WeatherApp (28 findings): top = WA-21 (fake METAR/NOTAM in cache), WA-01/23 (offline "all-clear" constants, "Calm" label), WA-02 (cache auto-deleted), WA-03 (weather from 100 km away), WA-04 (silent failures, wrong-point data), WA-05 (in-flight winds shifted onto wrong legs), WA-14 (freezing level in metres next to feet).
NEXT: 10_mobile_ux_design.md (DraggablePanel, ui/*, sheets), then 99_MASTER_FIX_LIST.md. Cross-file dependency to schedule early in fixes: single Aircraft Profile store (APP-05 / FPS-06 / WA-24), single "data quality" type (value | missing | stale) replacing 0/default fallbacks (SRV-05, FPS-03, WA-01, WA-14).

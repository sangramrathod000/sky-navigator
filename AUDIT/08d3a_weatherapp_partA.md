# 08d3a — WeatherApp.tsx part A (state, data loading, offline branch, GPS, header/alerts) — first ~800 non-blank lines

Audited: 2026-10-10 (session 3) | File: src/components/weather/WeatherApp.tsx (82 KB, ~1930 non-blank lines). IDs: `WA-xx`.
Line numbers below refer to the blank-line-stripped copy; search by the quoted code instead. Continue next at "Left sidebar" JSX (after `{/* Left sidebar */}`), then the `OfflineCachePanel`-type child (it contains `saveRouteOfflineCache`, ~line 1690+ of stripped copy).

## WA-01 — P0-SAFETY — OFFLINE MODE INVENTS WEATHER: every cached airport is "VFR, 8 kt from 090, 10 km, ceiling 10,000 ft"
- Offline branch of the grid loader maps cached stations to display objects with constants: airports `category: a.category ?? "VFR", windSpeed: 8, windDirection: 90, visibility: 10, ceiling: 10000`; ground cities `temperature: c.elevation ?? 25` (ELEVATION used as temperature!), `windSpeed 5, windDirection 90, weatherCode 0` (Clear); ports `beaufort: p.elevation ?? 0, beaufortLabel: "Calm"`, and `setAlerts([])` / `setCyclones([])`.
- The banner says "Operating strictly on cached route & airfield data", but the weather numbers are not cached data - they are fabricated "all clear". Crews flying remote routes (the reason offline exists) get green VFR everywhere and no alerts/cyclones. Same family as SRV-01/05, AB-05.
- Fix: cache and replay the real METAR/TAF/wind values with their observation time; when a value is absent show "NO DATA" (grey), never a default; show cache age on every tile; show "alerts unavailable offline" instead of an empty list.
- Status: FIXED (2026-10-10, offline airport/city/port markers no longer inject VFR, wind, visibility, ceiling, temperature, or calm values; unavailable fields show NO DATA, cached selected-point data carries cache age, and alert/cyclone unavailability is explicit. Live aviation observations are not cached and therefore show NO DATA offline. Typecheck/build pass.)

## WA-02 — P0 — Reconnect effect deletes the offline cache (data loss) and claims it was "synchronized"
- `useEffect(() => { if (isOnline) { const cache = getOfflineCache(); if (cache) { clearOfflineCache(); toast.success("Internet Reconnected: Offline caches ... synchronized & cleared!") } } }, [isOnline])`.
- It runs on EVERY mount while online and whenever `navigator.onLine` flips true. The save button is `disabled={!isOnline}` (cache can only be created online), so: save cache at base -> close/reopen app while online (or the phone briefly reports online at a remote pad: captive portal, 1-bar cellular, flapping) -> cache wiped, nothing was synchronized or verified. The crew loses the one thing prepared for offline flight. `navigator.onLine === true` does not mean the internet works.
- Fix: never auto-delete; keep cache until user clears it or it expires (TTL e.g. 12 h shown in UI); on reconnect only offer "Refresh"; verify connectivity with a real fetch before saying synced.
- Status: FIXED (2026-10-10, point/mode data is cleared on selection changes, latest-request guards prevent stale writes, grid and live-weather failures clear values, and alert/cyclone feed failures are visible as unavailable. Typecheck/build pass.)

## WA-03 — P0-SAFETY — Offline point weather comes from a place up to ~100 km away and is shown as the selected point
- Offline: nearest cached coordinate within `Math.hypot(dLat, dLon) < 1.0` degrees (~60 NM / 111 km; ignores cos(lat)) is used for the clicked point; place name uses any cached station within 0.2 deg (~22 km). The panel shows that weather under the new place name with no distance, age or "from cache" label. If `getOfflineCache()` is null while offline, nothing is cleared - the previous ONLINE data (any place/time) stays on screen under the offline banner.
- Fix: show "Cached for <station> 43 km W, age 5 h"; reduce radius (~10-15 NM) and use haversine; clear panels when no match.
- Status: FIXED (2026-10-10, uses Haversine distance and a 15 NM cache-sample limit, clears data when no point is selected or no nearby cache exists, and identifies sample source coordinates, separation, and cache age so cached values are not presented as exact-point observations. Typecheck/build pass.)

## WA-04 — P0-SAFETY — Failed fetches are silent and stale data from the PREVIOUS point/mode stays on screen
- All loaders: `.then(setX).catch(console.error)` (current, forecast, aqi, winds, ceiling, avForecast, waves, grid, airports, alerts, cyclones, routeWinds, liveWinds). State is never reset when `selected`/`mode` changes, and there are no `cancelled` flags. After clicking a new point, the old point's winds/ceiling/forecast remain displayed with the NEW `placeName` until (and unless) the new request succeeds; a failed request leaves wrong-location weather indefinitely. Rapid clicks produce out-of-order responses (older point overwrites newer).
- Alerts: if `fetchAlerts`/`fetchCyclones` fail the lists stay `[]` -> no severe banner = looks like "no alerts" (SRV-02 family).
- Fix: per-request token (`let cancelled`), reset to null + loading on change, error state "Could not load - last attempt hh:mm" per panel, global "data age" badge.
- Status: FIXED (2026-10-10, point/mode data is reset on change, stale asynchronous responses are ignored, and grid/live/alert failures resolve to unavailable states. Typecheck/build pass.)

## WA-05 — P0-SAFETY — Planning winds: failure/race leaves legs at calm; in-flight winds are applied to the WRONG legs
- Planning effect: `fetchRouteWinds(...).then(setLegWinds).catch(console.error)`. The engine wipes `legWinds` on every route edit (FPS-25), so a failed/slow fetch = calm wind (FPS-23) with no message; no `cancelled` flag so an old route's response can land after a newer edit and be applied (index-keyed) to the new legs. Manual wind overrides are overwritten by every refetch (cruise-alt change, any waypoint change incl. rename via updateWaypoint, since the dependency is `fp.waypoints`).
- In-flight effect: request points are `remainingRouteLegs(livePos, fp.waypoints)` (livePos + remaining waypoints) but the result is stored with `fp.setLegWinds(map)` keyed 0..n of the REMAINING list, while `fp.legs` (ETE/fuel/HUD) are indexed over the FULL waypoint list. After passing waypoint k the winds are shifted by k legs (leg 0 = already flown leg gets the wind for the next one, last legs get none = calm). Also one wind sample per point (start of leg), not mid-leg/average over long legs.
- Fix: key winds by leg id (fromId->toId); for in-flight compute remaining ETE/fuel on the remaining list only; always set `source` and show "NO WIND" per FPS-23.
- Status: FIXED (2026-10-10, route winds use request guards and forward leg indexing; model values carry source/time; refreshes preserve manual overrides and clear stale model values. Missing winds show NO WIND and incomplete estimates; actual-flight start is disabled. Typecheck/build pass.)

## WA-06 — P1-SAFETY — Leaving Aviation mode silently ends the flight
- `useEffect(() => { if (mode !== "aviation") { setFlightMode(null); setLivePos(null); setHudOpen(false); setFpOpen(false); ... } }, [mode])`. The mode switch is a plain `<Link>` in the (hidden by default) header; one accidental tap on Ground/Marine mid-flight stops live tracking, HUD, proximity alerts, and resets `flightStartTime` - no confirmation.
- Fix: block/confirm when `flightMode` is active; keep tracking alive across modes.
- Status: OPEN

## WA-07 — P1 — "Live weather at aircraft position" is surface model data, silently stale, silently failing
- Fetches Open-Meteo `current=temperature_2m,windspeed_10m,winddirection_10m,windgusts_10m,weathercode&wind_speed_unit=kn` only when the position bucket (0.1 deg) changes - a hovering/slow helicopter or a stopped sim never refreshes (fetchedAt only stored); errors swallowed `.catch(() => {})`; no cancel. It is a 10 m model value, not winds at flight altitude and not an observation. NEEDS-VERIFY with curl that legacy names `windspeed_10m`/`winddirection_10m` are accepted in `current=` (Open-Meteo docs use `wind_speed_10m`/`wind_direction_10m`); a mismatch would give `undefined` values -> NaN on the HUD.
- Local `WMO` map (12 codes) duplicates `WEATHER_LABELS` (21 codes): missing codes (53, 55, 56, 57, 66, 67, 77, 85, 86) show "—"/inconsistent labels.
- Fix: time-based refresh (e.g. every 5 min or 5 NM), age label, shared label table, validate fields before use.
- Status: OPEN

## WA-08 — P1 — Alert banner logic
- `severeAlert = alerts.find(a => a.severity === "severe") || cyclones[0]` -> banner prefixed "IMD Alert:" shows `severeAlert.title`; cyclone objects likely have `name` not `title` (NEEDS-VERIFY vs marine types) => empty text or "undefined"; `alerts`/`cyclones` state is not cleared on mode change, so ground alerts appear in Aviation/Marine and vice-versa; only the first severe item is shown (no count), non-severe alerts never shown anywhere in this shell.
- Status: OPEN

## WA-09 — P1 — GPS handling accepts approximate network location as an origin
- `requestGps` calls `getCurrentPositionReliable({ allowNetworkFallback: true })`, keeps only `{lat, lon}` in `userLoc` (drops accuracy, timestamp), flags `gpsApproximate` separately; `resolveOrigin()` uses `userLoc` forever (no age) for Direct To / route start (see FPS-20). Consent modal copy is browser/desktop oriented ("accept the browser prompt ... common on desktop"); on the Android build the native permission (AND-01) is the real gate.
- Status: OPEN

## WA-10 — P1 — Direct To creates ambiguous idents and replaces the plan without asking
- `activateDirectToRoute`: `fp.setRoute([origin, dest])` replaces the entire existing plan (no confirm/undo); ident is `${floor|lat|}N${floor|lon|}E` (e.g. `27N78E`) -> every destination inside the same 1-degree square shares an ident; origin idents are always `HERE`/`ACFT`, `type: "user"` with no markerId. With attachments keyed by ident (FPS-19) plates/photos leak across destinations. Briefing effect refetches on every GPS update (`userLoc` in deps).
- Status: OPEN

## WA-11 — P1 — "Active leg" chosen by nearest leg START point
- `activeFlightLeg = fp.legs.reduce(best => haversineNm(livePos, leg.from) < haversineNm(livePos, best.from) ? leg : best)` - no cross-track/along-track logic. On dog-legs or when abeam the middle of a long leg the nearest "from" can belong to the wrong leg, so DTK/XTK/ETA shown to the crew refer to a different leg (relates to CORE remaining-route findings).
- Status: OPEN

## WA-12 — P2 — Default location and search
- Initial `selected` = Etah, Uttar Pradesh (27.5575, 78.6597) with `placeName` "India": weather is shown for Etah on first load as if it were relevant. Search fires `fetchGeocode` on every keystroke (no debounce/abort; `try/finally` without `catch` -> unhandled rejection on network error; Nominatim usage policy ~1 req/s).
- Status: OPEN

## WA-13 — P2 — Shell UI/styling defects
- Left sidebar className mixes `bg-panel ... text-base font-serif font-thin text-slate-400 bg-slate-600` (leftover edit): thin serif light-grey text on slate background = poor contrast/readability for numeric data, theme tokens bypassed. Header is hidden by default (`headerOpen=false`, only a small floating Menu button) so Mode links/search/GPS/Settings are 2 taps away; header and sidebar have fixed px widths (`w-[320px]`), `h-screen w-screen` (WebView 100vh bug, use dvh/safe-area), `h-9 w-9` (36 px) buttons.
- Status: OPEN

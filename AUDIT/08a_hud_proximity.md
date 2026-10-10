# 08a — FLIGHT HUDs / PROXIMITY ALERTS / ROUTE CONTROLS

Audited: 2026-10-10 | Files: ActualFlightHUD.tsx, LiveFlightHUD.tsx, ProximityAlerts.tsx, FlightHudRouteControls.tsx
(08b..08d = remaining components, see index. IDs here are `HUD-xx`.)

---

## HUD-01 — P0-SAFETY — "Live Flight HUD" is a SIMULATION but looks and is named like live data
- File: `LiveFlightHUD.tsx`. Title text: "LIVE FLIGHT HUD" with a pulsing green "●"; stats GS / TAS / ALT / HDG / OAT / VS / fuel remaining are displayed in the same style as real instruments. It is a timer-driven simulation along the planned route (speed ×1-600). Its position is pushed through `onPosition(...)` into the SAME state used by the map aircraft marker and `ProximityAlerts` (so proximity cards, direct-to start point, wind refresh all react to the simulated aircraft). Hard-coded/invented values: `VS 0 fpm`, `OAT` = ISA formula `15 − alt/1000×1.98` (or leg temp), "Fuel rem" = tank capacity − planned burn (assumes full tanks).
- Impact: A crew glancing at the screen can mistake a rehearsal for real position/fuel; or a stray open simulation can overwrite the real aircraft marker.
- Fix: Rename "FLIGHT SIMULATOR (NOT GPS)"; amber/red diagonal "SIMULATION" banner on the HUD and on the map marker; different marker colour/symbol; forbid starting simulation while real GPS tracking runs (and vice versa); remove invented VS/OAT or label "ISA est."; keep the simulator only in a "Planning → Rehearse" area.
- Status: FIXED (2026-10-10, simulator HUD now carries a permanent NOT GPS / NOT FOR FLIGHT banner, simulated values are labeled or unavailable, simulated aircraft position is stored separately from actual GPS, rendered with a distinct SIM marker, and excluded from proximity alerts. Flight mode remains mutually exclusive. Typecheck/build pass.)

## HUD-02 — P0-SAFETY — Actual GPS HUD: no GPS-loss / stale-fix / accuracy handling; uses network-location mode
- File: `ActualFlightHUD.tsx`. Uses `GEO_WATCH_STANDARD` (`enableHighAccuracy:false`) → on Android = network/Wi-Fi location, not GNSS (STO-03). If fixes stop arriving (location off, no sky view, WebView paused) nothing in the UI changes: GS/HDG/ALT/POS keep showing the last values as if live; `error` is only set on error callbacks. `coords.accuracy` and `timestamp` are never displayed or used as a gate. Approximate IP positions are not used here (good) but nothing prevents low-accuracy fixes (±several km).
- Fix: `enableHighAccuracy:true`; keep `lastFixAt`; if `now − lastFixAt > 5 s` show red "GPS LOST — LAST FIX hh:mm:ss" and blank GS/HDG/ALT; display accuracy ±m and satellite-quality hint; require accuracy ≤ 100 m (configurable) for HUD numbers; vibrate/beep on loss.
- Status: FIXED (2026-10-10, requests high-accuracy zero-age fixes, accepts only reported horizontal accuracy ≤100 m, shows accuracy and last-fix time, reports lost GPS after 5 s and clears HUD/map position values, with a one-time vibration when a fresh fix is lost. Typecheck/build pass.)

## HUD-03 — P1-SAFETY — "HDG" shows GPS TRACK (course over ground, TRUE) not heading
- `heading = g.coords.heading` (or bearing between fixes) is rendered as `HDG xxx°`. Track ≠ heading by the wind-correction angle, and it is true, not magnetic (magnetic variation not applied; and CORE-02's model is wrong anyway).
- Fix: label "TRK" and "TRUE"/"MAG" with a toggle; show magnetic using WMM; optionally allow device compass heading (`DeviceOrientation`) labelled separately.
- Status: FIXED (2026-10-10, renamed the GPS-derived value to TRK (TRUE); the HUD no longer represents course over ground as aircraft nose heading. Typecheck/build pass.)

## HUD-04 — P1-SAFETY — Altitude on the HUD is GPS ellipsoid height in feet, unlabeled, no baro
- `setAltFt(g.coords.altitude * 3.281)`; shown as `ALT … ft` next to a planned "cruise 5,000 ft". WebView altitude = height above WGS-84 ellipsoid (offset from MSL = tens of metres in India); vertical accuracy never shown; ignores user unit setting (feet hard-coded; `useMeasurementUnits` not used anywhere in HUD files).
- Fix: label "GPS ALT (WGS84)" until geoid correction (EGM96) is applied → then "GPS MSL"; show vertical accuracy; unit conversion through settings; optional manual QNH baro-alt entry.
- Status: FIXED (2026-10-10, labels GPS altitude as WGS-84 ellipsoid height, displays reported vertical accuracy or NO DATA, converts altitude to the selected ft/m unit in both HUD and parameter strip, and warns this value is not barometric/MSL altitude or for terrain clearance. Typecheck/build pass.)

## HUD-05 — P1 — "Next waypoint" is the NEAREST waypoint, not the next one in sequence (matches CORE-07)
- `ActualFlightHUD`: `waypoints.forEach(distance) → nextWp = nearest`, `legIdx = indexOf(nextWp)-1`. After passing a waypoint, the HUD keeps pointing back to it until another is closer; leg wind/XW shown is for the wrong leg; ETE to "next" uses GS (instantaneous). The label says "Nearest Waypoint" (honest) but `HUD_PARAM_META.nextWp` in settings promises "Next Waypoint". Route logic differs from `LiveFlightHUD` (which tracks `legIdx` properly) → two different truth models.
- Fix: share one `useRouteProgress(fp, pos)` hook (active leg index + along-track/cross-track + arrival logic); display XTK (cross-track error, L/R), DTK, DIST, ETE, ETA(UTC).
- Status: FIXED (2026-10-10, shared useRouteProgress hook in src/lib/weather/routeProgress.ts; ActualFlightHUD uses it: target only moves forward, label 'Next Waypoint'. XTK/ETA not added. LiveFlightHUD, PS-01, CORE-07, WA-11, WA-17 still to be switched to the hook)

## HUD-06 — P1 — Destructive controls are tiny, adjacent and unconfirmed (END FLIGHT, Drop next WP, clear plan)
- `ActualFlightHUD`/`LiveFlightHUD`: "Hide panel" and "End flight" are 28 × 28 px buttons side-by-side; `onExit` runs immediately (stops tracking, clears HUD state). `FlightHudRouteControls`: "Drop next WP" (h-8 = 32 px) calls `fp.removeWaypoint(waypoints[0].id)` — removes the FIRST waypoint of the plan (not the next one ahead), and if only 1 waypoint remains calls `fp.clearPlan()` (whole plan gone in one tap); `removeWaypoint` also wipes `legWinds` (ETE changes silently, CORE-03). No undo, no confirm.
- Fix: min 48 dp targets, separation (End flight bottom-left behind hold-to-confirm or confirm dialog), "Drop next WP" must drop the active-leg's target and offer Undo toast; never clear plan from HUD.
- Status: OPEN

## HUD-07 — P1 — HUD is a fixed 340 px side panel; text 10-11 px; designed for desktop split view
- `<aside className="w-[340px] shrink-0 …">` — on a 360 dp phone it consumes the entire width (map not visible) or overflows; on 7-8" tablets in portrait it takes ~45 %. Labels `text-[10px]`, `text-[11px]`, big numbers only `text-lg` (18 px). Cockpit-readable HUD needs large primary numbers (≥ 32-40 px), high contrast, minimal items.
- Fix: responsive layout: phone = bottom sheet / top strip with 4 primary values (GS, TRK, ALT, XTK) at ≥ 32 px; tablet = right panel 320-380 px; landscape variant; user-selectable fields (settings already has `hudParams` but these HUD components do not use them — `FlightParamStrip` likely does, see 08c).
- Status: OPEN

## HUD-08 — P1 — Position callback pattern causes marker flicker and 2 parent renders per fix
- `useEffect(() => { onPosition(pos, hdg, gsKts, altFt); return () => onPosition(null, 0, 0, null); }, [pos?.lat, pos?.lon, hdg, gsKts, altFt])`: on EVERY dependency change React runs the cleanup first (sets parent position to `null` → aircraft marker + proximity cards disappear) then the effect (sets new position). Result: flicker, double re-render of WeatherApp/MapShell per GPS fix (and per frame in the simulator). `// eslint-disable-next-line react-hooks/exhaustive-deps` hides the lint warning.
- Fix: split into two effects: one that publishes position (no cleanup) and one with `[]` deps whose cleanup sends `null` on unmount.
- Status: OPEN

## HUD-09 — P1 — Simulator loop: nested `setState` inside updater functions, 60 Hz React state, position jump at leg change
- `LiveFlightHUD` `tick`: `setLegIdx(cur => { setLegFrac(frac => { …setRunning(false)… queueMicrotask(() => setLegIdx(idx)); … }); return curIdx; })` — state setters called inside updater functions (impure; StrictMode runs them twice → time advances 2× in dev); when crossing to the next leg the updater returns the OLD `legIdx` and sets `frac=0` immediately while `setLegIdx(idx)` is delayed by a microtask → one render with old leg + frac 0 (marker jumps back to start of the previous leg for a frame). Each rAF frame (60 Hz) updates state → HUD + parent + map re-render at 60 fps (CPU/battery). After tab/app resume `dtHours` is not clamped (rAF resumes with a huge delta → sim jumps).
- Fix: keep progress in a `useRef` + single reducer; compute `legIdx/frac` together in one `useReducer`; throttle React updates to ~4-10 Hz; clamp `dt` (≤ 0.5 s).
- Status: OPEN

## HUD-10 — P1 — Aircraft selection read from `localStorage` on every render with 3 more storage keys
- Both HUDs: `aircraftOverride ?? (() => { localStorage.getItem("skyNav_activeAircraftId"); JSON.parse(localStorage.getItem("skyNavigator_customAircraft") || "[]"); JSON.parse(localStorage.getItem("skyNav_aircraftOverrides") || "{}") … })()` executed in render body on every render (GPS rate / 60 Hz in sim) — 2-3 `JSON.parse` per frame; guard `typeof window` in render also risks SSR hydration mismatch; three more inconsistent key names (STO-08). Silent `catch {}`.
- Fix: one aircraft store (CORE-05/CORE-06), `useMemo`, validated schema.
- Status: OPEN

## HUD-11 — P1 — ProximityAlerts overlay: 300 px cards, 20 nm for everything, no audio/haptics, dependent on fake/placeholder POIs
- `ProximityPanel` is `absolute top-3 right-3 w-[300px] max-h-[70vh]` over the map: on a phone it covers most of the screen; each card has 9-11 px text; dismiss button 24 px. `RADIUS_NM = 20` for airports, helipads, VORs and fixes alike (fix/VOR "alerts" are noise at 20 nm; airports might need 5-10 nm and altitude awareness). No audible/vibration alert, no priority/sorting by threat, no airspace/restricted-area proximity (the real safety use-case for naval/military flying near Mumbai CTR/restricted zones). The POI list contains placeholder fixes (SRV-06) and movable rig helipad (SRV-18). In simulation (HUD-01) alerts fire for simulated positions.
- Fix: distance per kind (user setting), compact chip list + tap for detail, haptic/audio alert on first entry, show only validated data; add airspace/obstacle layers (MAP-14).
- Status: OPEN

## HUD-12 — P1 (confirms SRV-12) — Client sends provider keys to `getMetar`, server ignores them; secrets in GET URL; type-check would fail
- `ProximityAlerts.tsx` `AlertCard` calls `fetchMetar({ data: { icao, provider, avwxToken, checkwxApiKey, rapidApiKey } })`. `getMetar`'s validator is `z.object({ icao })` (Zod strips unknown keys) → all four extra fields are discarded server-side; the "Preferred Aviation Data Provider" setting never has effect. Since `getMetar` is `method: "GET"`, the tokens are put in the request URL (SRVB-01) for nothing. The TypeScript type of `data` is inferred as `{icao:string}` so this object literal is an excess-property type error → `tsc --noEmit` is certainly not clean (also hidden by `lucide-react.d.ts` shim, SHELL-11). This indicates `aviation.functions.ts` and its consumers are out of sync (one of them was regenerated/reverted by the AI tool).
- Fix: decide: (a) implement providers in `getMetar` (or client-side, CFG-02), or (b) delete provider UI and fields. Run `npm run typecheck` (add script, CFG-05) and fix ALL errors before any other work — treat the error list as a bug inventory.
- Status: OPEN

## HUD-13 — P2 — Web wording and desktop affordances in flight UI
- "Click map…", "Tap destination on map" mixed; error text "Allow location for this site in your browser settings" (from `geolocationErrorMessage`); `title=` tooltips used as the only explanation of icon-only buttons (no hover on touch); `animate-pulse` on icons and buttons (battery/attention noise); `FlightHudRouteControls` `onMarkOnMap ?? onDirectToPick` makes "Mark on map" start Direct-To when the parent omits `onMarkOnMap` (route replacement by accident) — NEEDS-VERIFY in WeatherApp.
- Status: OPEN

## HUD-14 — P2 — Background tracking and wake-lock absent
- No Android foreground service / background geolocation plugin and no keep-awake (AND-07): switching to another app or screen timeout stops WebView location updates; flight time/track not recorded; no track log (breadcrumb) or post-flight export (GPX/KML).
- Fix: `@capacitor-community/background-geolocation` (foreground service + notification) + keep-awake + local breadcrumb store with export.
- Status: OPEN

## HUD-15 — P3 — Dead code
- `LiveFlightHUD.tsx` ends with `void haversineNm; void initialBearing;` to silence unused imports; `Stat`/`HudStat` duplicated components; HUD files duplicate the aircraft-override IIFE.
- Status: OPEN

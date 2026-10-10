# 08c3 — WORKOUT PANEL

Audited: 2026-10-10 (session 2) | File: src/components/weather/WorkoutPanel.tsx (32 KB)
IDs: `WKT-xx`.
Scope note: this is a fitness tracker (running/cycling, calories, BLE heart-rate strap) inside an aviation navigation app. It is not part of the flight-crew use case, adds a second GPS watcher and a Bluetooth requirement, and carries the same data-honesty problems. **Recommendation: remove from the Android build (or put behind a feature flag) until the safety-critical items are fixed.**

---

## WKT-01 — P1-SAFETY — Heart rate is SIMULATED and displayed as a real "Cardio Pulse" with zones
- Without a BLE strap: `simulatedHr` is a random-walk (`baseHr` per workout type + `speedBoost` + `Math.random()` noise) shown as "Cardio Pulse N BPM" with zone label (Warm Up / Fat Burn / Cardio / Peak). No "SIMULATED" tag; the "SENSOR" badge appears only when connected, so a user can believe the phone measures their pulse. Fabricated physiological data in an app used by flight crews.
- Fix: show "--" with "No sensor" until BLE connected; delete the simulator.
- Status: OPEN

## WKT-02 — P1 — Pace is always wrong (stale closure) and state updates nested in updaters
- `startTracking` creates the `watchPosition` callback once; inside it `elapsedSec` is the value captured at that render (0 on start, the old value after resume). Pace = `(elapsedSec/60)/distance` is therefore 0 or wrong for the whole session -> shows "--:--" or nonsense.
- `setGpsPath(prev => { onPathUpdate(updated); setDistanceKm(...); return updated })`: parent setState (`onPathUpdate`) and another setState are called INSIDE a state updater (impure; React StrictMode runs updaters twice -> distance counted twice in dev; "Cannot update a component while rendering a different component" warnings).
- Fix: keep `elapsedSec` in a ref (or compute from `startTime` timestamps), compute distance/pace in the geolocation callback with refs, one reducer; call `onPathUpdate` in an effect.
- Status: OPEN

## WKT-03 — P1 — Elapsed time counts interval ticks, not wall-clock; stops/drifts when the app is backgrounded
- `setInterval(() => setElapsedSec(p => p + 1), 1000)`. Android throttles/pauses WebView timers with screen off -> workout "10 minutes" may be 25 minutes real; no wake-lock; no background location (cf. HUD-14 / AND-07). Same issue pattern as `FlightParamStrip` is NOT present there (uses `Date.now()`), so this is a local defect.
- Fix: store `startedAt` + accumulated pause time and derive elapsed from `Date.now()`.
- Status: OPEN

## WKT-04 — P1 — Web Bluetooth does not exist in Android WebView (Capacitor)
- `navigator.bluetooth.requestDevice` is available in Chrome (secure context) but NOT in the Capacitor Android WebView -> button shows `alert("Web Bluetooth API is not supported…")`. Manifest also lacks `BLUETOOTH_SCAN/CONNECT` (see AND findings). Blocking `alert()` used.
- Fix: `@capacitor-community/bluetooth-le` with proper permissions, or drop the feature. Remove event listeners on disconnect.
- Status: OPEN

## WKT-05 — P2 — Invented speed when GPS gives none
- `coords.speed == null` -> `setCurrentSpeedKts(activePreset.defaultSpeed / speedFactor)` (preset defaults 3.1/6.2/12/2.5 are stated "knots" but are km/h-like numbers; dividing by `speedFactor` is wrong either way). Velocity tile then shows a plausible fake speed while stationary/without fix.
- Fix: show "--" when speed unknown; derive speed from last two fixes with accuracy gate.
- Status: OPEN

## WKT-06 — P2 — No GPS quality filter -> distance inflates; no persistence; false "logged" message
- Every fix is appended (including accuracy of hundreds of metres, first-fix jumps, jitter while standing still: 3 m x 1 Hz ~ 10 km/day). `distanceKm` accumulates all of it. No `accuracy` threshold, no min-step.
- Finish screen says "Workout Session Successfully Logged!" but nothing is written anywhere (no storage/export); closing the panel loses it; closing while tracking has no confirm; unmount stops GPS but does not call `onPathUpdate(null)` (trail may remain on the map).
- Fix: accuracy <= 25 m and step >= 3-5 m filter; save to IndexedDB + GPX export, or rephrase message.
- Status: OPEN

## WKT-07 — P2 — Unit handling bugs (weight, distance, pace)
- `userWeight` is a raw number whose meaning flips with `units.weight` (default 165 = lb) but `weightKg = userWeight * (kg ? 1 : 0.4536)`: switching the unit setting reinterprets 165 lb as 165 kg (calories x2.2). `parseInt(value) || 150` replaces an emptied field with 150 while typing. Distance unit is chosen from the SPEED unit setting (kmh->km, mph->mi, kts->NM); pace division uses the same mapping; running pace "per NM" is nonsensical.
- Fix: store weight canonically in kg; separate distance unit setting; allow empty input state.
- Status: OPEN

## WKT-08 — P2 — Unbounded path array: O(n²) work and DOM growth
- Each fix copies the whole path (`[...prevPath, newCoord]`), passes it to the map, and the left column renders one `<div>` per point ("GPS Tracking Coordinates Log", 6-decimal coords). Over an hour at 1 Hz = 3,600 DOM rows and a 3,600-point polyline re-render every second.
- Fix: decimate (min distance), cap log to last 50 rows, keep path in ref and update map imperatively.
- Status: OPEN

## WKT-09 — P2 — Full-screen desktop layout and tiny controls (same pattern as AB-10)
- `fixed inset-0 w-screen h-screen`, "Exit Dashboard [Esc]" without Esc handler, no Android back handling, inputs `h-7`, text 7.5-10.5 px, `animate-pulse`/`animate-ping` on several elements (battery), marketing wording ("Neon Workout Tracking Engine", "AGL GLOW TRAIL").
- Status: OPEN

## WKT-10 — P3 — Dead code / typing
- Unused imports (`Weight`, `Eye`, `ShieldAlert`), unused `lastCoord`, `NodeJS.Timeout` type in browser code, BLE typed `any`, cleanup effect with empty deps calling `stopTrackingGps` (fine) but duplicate watchers possible if `startTracking` is called twice, second `watchPosition` conflicts with the flight HUD watcher (`enableHighAccuracy:true` here vs `false` in HUD, STO-03).
- Status: OPEN

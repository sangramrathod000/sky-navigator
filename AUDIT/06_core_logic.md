# 06 — CORE LOGIC (flight math, flight plan store, aircraft, HUD params, scales)

Audited: 2026-10-10 | Files: flightMath.ts, flightPlan.ts, routeUtils.ts, aircraft.ts, hudParams.ts, scales.ts
Verified OK (no bug): haversine, initial bearing, great-circle interpolation, wind-triangle formulas (WCA, GS, head/crosswind signs) are mathematically correct. Problems are in assumptions, edge cases and what the UI is allowed to assume.

---

## CORE-01 — P0 — `crypto.randomUUID()` crashes on the current Android setup (insecure origin) and on old WebViews; GPS is blocked for the same reason
- File: `flightPlan.ts` `addWaypoint` / `setRoute` (`crypto.randomUUID()`), probably also elsewhere (grep `randomUUID` in components).
- Problem: `crypto.randomUUID` exists only in SECURE contexts (https or localhost). With `capacitor.config.ts` `server.url = http://10.93.118.177:8080` (CFG-01) the page origin is insecure → `crypto.randomUUID is not a function` → TypeError → user cannot add a single waypoint. Same insecure-origin rule makes `navigator.geolocation` and service workers unavailable. Android WebView < 92 (possible on minSdk 24 devices with un-updated WebView) lacks `randomUUID` even on https.
- Fix: (1) Fix CFG-01 so the app is served from `https://localhost` (bundled). (2) Add `lib/id.ts`: `export const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)+Date.now().toString(36))` and replace every direct call.
- Status: OPEN

## CORE-02 — P1 — Magnetic variation model is wrong (longitude-only linear formula)
- File: `flightMath.ts` `magVariation`: `clamp((lon - 70) * 0.1, -2, 3)`.
- Problem: Declination over India varies mainly with LATITUDE (and differs in sign between south and north), not with longitude alone; the formula returns a small positive value everywhere (+0 at 70°E … +2.7° at 97°E) and can never return a negative value. Errors of 1-4° are likely (verify against NOAA WMM calculator for VABB, VOMM, VOCI, VISR, VILH(Leh)). 2° error on a 100 nm leg = 3.5 nm cross-track. Magnetic course is what crews steer.
- Fix: Implement WMM2025 offline (small coefficient table, `geomagnetism`/`wmm` npm package or own spherical-harmonic code) with date input; fall back to AIP station variation if the waypoint has one. Add unit test vs published NOAA values.
- Status: OPEN

## CORE-03 — P1 — Wind effect can be silently absent, stale, or clamped
- (a) `legWinds` is empty until the winds fetch finishes; `legs` then use `GS = TAS`, `headwind = 0`, and the UI shows normal-looking ETE/fuel with no "WINDS NOT APPLIED" flag. `crosswindWarn` is false when winds are absent (looks safe).
- (b) `setCruiseAlt` changes altitude but does NOT clear `legWinds`, so ETE/fuel keep using winds fetched for the PREVIOUS altitude until something refetches (verify in `FlightPlanPanel`, 08).
- (c) `windTriangle`: `Math.max(1, gs)` silently floors groundspeed to 1 kt (ETE → hours, fuel → huge) instead of reporting "cannot make good course"; when windSpeed > TAS the `asin` argument is clamped, producing a wrong heading with no flag. `crosswindKts` is returned as absolute value → left/right lost.
- Fix: add `windsStatus: "none"|"loading"|"stale"|"ok"` to plan state and show a badge on totals; clear/mark stale on altitude change; return `{ok:false, reason}` from `windTriangle` when ws ≥ tas or gs ≤ 0; keep signed crosswind (+R / −L).
- Status: OPEN

## CORE-04 — P1 — Cruise altitude is limited to 7 fixed levels (max 10,000 ft) — wrong for Himalayan helicopter ops
- File: `flightPlan.ts` `CRUISE_LEVELS = [500,1000,2000,3000,5000,8000,10000]`, snap on `setCruiseAlt`; default 5000 ft.
- Problem: Leh (~10,600 ft), Kedarnath/Vaishno Devi/Himalayan helipads (≈ 11,000-12,000 ft) and Srinagar enroute terrain exceed 10,000 ft; no way to plan. No AGL vs MSL selection, no flight levels, no "altitude AGL for ship/rig ops" for naval helicopter work at low level (50-500 ft).
- Fix: free numeric altitude input (stepper + presets) with MSL/AGL toggle; winds fetched by interpolation (SRV-09, SRV-16), flag levels below terrain (SRV-08).
- Status: OPEN

## CORE-05 — P1 — Aircraft catalogue has only 2 types and a too-simple performance model for helicopters
- `aircraft.ts`: only C172 and Bell 407 (spec in `.lovable/plan.md` listed ~12 incl. AW139, King Air, ATR, A320). No naval/Indian types (Chetak, ALH Dhruv, Sea King, Kamov, MH-60R, Seahawk, Dornier…). Single `fuelBurnGph` and `cruiseKts` constants (no weight, density altitude, ISA deviation, climb/descent/hover/start-up/taxi fuel); fuel in gallons (naval/Indian helicopters use kg or lb); `vnoKts` meaningless for helicopters; reserve fixed 45 min × cruise burn (US-style VFR day/night reserve, not the operator's SOP) with no alternate fuel; `withinRange` compares leg distance to still-air range ignoring reserve/wind.
- Fix: user-editable aircraft profiles (name, cruise TAS, burn in kg/h or lb/h, tank capacity, reserve minutes, max wind/deck limits, hover ceiling) stored locally; start with the types the user actually flies; show clear "PLANNING ESTIMATE ONLY — use approved flight manual" notice; unit selection from settings must apply (check 08).
- Status: OPEN

## CORE-06 — P1 — `useFlightPlan()` is a per-component hook, not a shared store; load/save races and no validation
- Spec says "zustand/Context store"; implementation = `useState` inside the hook, so EVERY component that calls `useFlightPlan()` owns an independent copy, each writing the same localStorage key (last writer wins, no sync event) — NEEDS-VERIFY how many components call it (WeatherApp, FlightPlanPanel, HUD, DirectTo…).
- Load: `useEffect(() => setState(loadState()))` then a second effect saves `state` immediately with the DEFAULT value on first mount; under React StrictMode / fast remount the default can overwrite the saved plan before it is read. `loadState` spreads untrusted JSON with no schema check (NaN legs if `lat`/`lon` missing; unknown `aircraftId` silently falls back to C172); a corrupt value is silently replaced by defaults and then overwritten (data loss, no backup). `localStorage` can be cleared by Android under storage pressure (see 09).
- Fix: one module-level store (Zustand `persist` with `version`, `migrate`, zod `partialize`/validate) or `useSyncExternalStore`; persist via `@capacitor/preferences`; keep last-good backup key; export/import plan as JSON/GPX file.
- Status: OPEN

## CORE-07 — P1 — "Remaining route" picks the NEAREST waypoint, not the NEXT one
- File: `routeUtils.ts` `remainingRouteLegs`.
- Problem: After passing a waypoint (or when mid-leg and nearer the previous waypoint) the algorithm keeps the passed waypoint as the first remaining point, so remaining distance/ETE/wind-updates include a leg back toward where the aircraft already was. Dual-use routes (out-and-back, circuits, ship-ops patterns) break completely.
- Fix: track `activeLegIndex` (advance when within arrival radius or when along-track distance ≥ leg length); compute remaining = rest of current leg + subsequent legs. Add unit tests (straight route, dog-leg, out-and-back).
- Status: OPEN — cross-check `LiveFlightHUD.tsx`/`ActualFlightHUD.tsx` (08) for their own next-waypoint logic (could differ = inconsistent numbers).

## CORE-08 — P1 — `pm25ToAqi`: gaps between breakpoints return AQI 0 ("Good") ; US scale used for an India app
- Breakpoints `[0,12]`, `[12.1,35.4]`, `[35.5,55.4]`… are tested with inclusive `>= cLow && <= cHigh`. Open-Meteo gives decimals, so e.g. 12.05, 35.45, 55.45, 150.45, 250.45 µg/m³ match no band and the function falls through to `return pm25 > 500 ? 500 : 0` → **AQI 0**. Negative or null (NaN) → 0 as well.
- Also US EPA breakpoints; India uses CPCB NAQI (different bands/labels). Mixed with the WAQI path (SRVB-12) where WAQI returns its own AQI.
- Fix: compare with `< nextBand.cLow` (use truncation per EPA or `<=cHigh` on the previous band then continue), handle NaN → null; implement NAQI for India (selectable) and label the scale used.
- Status: OPEN

## CORE-09 — P2 — Colour scale helpers mishandle missing values and ignore unit settings
- `interpolateColor(NaN)` returns the LAST stop colour (e.g. extreme purple for wind/wave/CAPE) → missing data drawn as the most severe class. `parseColor` supports only 6-digit hex and `rgba()` (3-digit `#fff` → NaN channels). Scale units are fixed ("m/s", "°C", "mm") and do not follow `useMeasurementUnits` (wind in knots/km/h, temperature °F) → legend contradicts settings. Red/green gradients without a colour-blind-safe alternative.
- Fix: return transparent for `NaN/null`; strengthen parser; build legends from unit-aware formatters; offer colour-blind palette.
- Status: OPEN

## CORE-10 — P2 — Three copies of an impure "persistent state via window events" pattern, with inconsistent storage keys
- `useMeasurementUnits` (key `measurement-units`), `useHudParams` (`skyNav_hudParams`, custom event `skyNav_hudParams_changed`), `useFlightPlan` (`trilok.flightPlan.v1`). Each performs `localStorage.setItem` + `dispatchEvent` inside the `setState` updater (SHELL-07: impure updater, StrictMode double-run, "setState while rendering another component"). `hudParams.ts` has stray `"use client"`; HUD meta labels use emojis. Key naming mixes three conventions; app brand name "Trilok" appears in a key while UI says Sky Navigator.
- Fix: generic `createPersistentStore<T>(key, defaults, schema)` built on `useSyncExternalStore`; unify keys `skynav.<name>.v1`; one-time migration of old keys.
- Status: OPEN

## CORE-11 — P3 — Minor math/robustness items
- `destinationPoint` returns longitude not normalised to [-180,180] (irrelevant for India, wrong near date line). `interpolate` divides by `sin(d)` (NaN for antipodal points). `sampleLeg` default 32 points fixed regardless of leg length (long legs look polygonal, short legs oversampled). No unit tests for any math (add vitest with known city-pair distances/bearings from a trusted calculator). `formatHM` shows "—" for negative/NaN but "0 min" for tiny.
- Status: OPEN

## CORE-12 — P2 — Hook returns fresh function identities every render (no `useCallback`)
- `setAircraft`, `setCruiseAlt`, `addWaypoint`, … are recreated each render; any child `useEffect([addWaypoint])` or memoised child re-runs/re-renders every time (render storms, repeated winds refetch loops). Check dependency arrays in FlightPlanPanel / DirectToPanel (08).
- Fix: wrap in `useCallback` or move to a store (CORE-06).
- Status: OPEN — NEEDS-VERIFY in 08

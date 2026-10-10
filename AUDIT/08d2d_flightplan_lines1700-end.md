# 08d2d — FlightPlanPanel.tsx lines 1700-2207 (proximity/corridor lists, legs, totals, start buttons) + lib/weather/flightPlan.ts cross-check

Audited: 2026-10-10 (session 3). IDs continue `FPS-23..`. **FlightPlanPanel.tsx is now fully audited (FPS-01..FPS-31 across 08d2a-d).** Also read src/lib/weather/flightPlan.ts lines 66-135 + exports.

## FPS-06 UPDATE (verified) -> now P0-SAFETY: aircraft edits NEVER reach the plan
- `useFlightPlan()` resolves `const aircraft = getAircraft(state.aircraftId) ?? AIRCRAFT[0]` (catalog only) and exports only `setLegWinds, renameWaypoint, updateWaypoint, setRoute, ...`. **`setAircraftOverride` does not exist**, so `(fp as any).setAircraftOverride?.(...)` in the panel is a permanent silent no-op.
- Consequences: (1) every edit in the aircraft editor (cruise, burn, capacity, range, ceiling, X-wind, Vne) changes only the little grid and `onAircraftChange` consumers; leg GS/ETE/fuel, reserve, "within range", "cruise alt exceeds ceiling" and crosswind warnings are ALWAYS computed from the catalog values. (2) A custom aircraft id is not in the catalog -> `?? AIRCRAFT[0]` -> the plan is computed for the FIRST built-in aircraft while the picker shows the user's aircraft name. (3) Totals mix sources: "Fuel required" (catalog burn) is compared on screen against `activeParams.fuelCapacityGal` (edited), so a crew can enter a bigger tank and see a green tick for a plan that was computed for another aircraft.
- Fix: `useFlightPlan` must take the resolved aircraft (single store, see APP-05) as an argument/override; remove `as any`.
- Status: FIXED (2026-10-10, resolved aircraft profile values now flow through a typed `setAircraftOverride` on `useFlightPlan`; route GS/ETE/fuel, range, ceiling, and crosswind totals use the selected built-in/custom profile. Typecheck/build pass.)

## FPS-23 — P0-SAFETY — Missing wind = calm wind; computed ETE/fuel/crosswind presented as if checked
- Engine (flightPlan.ts): `wt = wind ? windTriangle(...) : { groundSpeedKts: tas, headwindKts: 0, crosswindKts: 0 }`. A leg with no wind data silently gets GS = TAS and 0 crosswind, so `totals.crosswindWarn` stays false and ETE/fuel look valid. The panel prints GS/ETE/fuel for that leg and only the HW/XW cell shows "—". No banner "wind data missing - assumed calm" (cf. SRV-05).
- Wind source/time not shown: "Winds at 5,000 ft" has no model name, run time, valid time or age; a plan made from a cached/old forecast looks identical to a fresh one (see PWA-01 stale cache).
- Fix: carry `windSource: "model"|"manual"|"none"` per leg; show red "NO WIND - assumed calm" and disable "Start Actual Flight"/mark totals "incomplete"; show model + valid time.
- Status: FIXED (2026-10-10, closed by WA-05: NO WIND DATA is shown, estimates are marked incomplete, actual-flight start is disabled until every leg has wind, and model source/time is visible. Typecheck/build pass.)

## FPS-24 — P0-SAFETY — "Fuel required ... / capacity ✓" reads as "fuel OK" but is only a tank-fit test
- Engine: `reserveGal = fuelBurnGph * 0.75` (fixed 45 min VFR, cruise burn), `fuelRequired = trip + reserve`, `fuelOk = fuelRequired <= fuelCapacityGal` (TOTAL capacity, not usable, no fuel actually on board, no taxi/climb/descent/alternate/contingency/hover-time for helicopter ops, no wind uncertainty). Panel shows a green tick in `text-india-green`; nothing says "not a fuel plan". Unit "gal" is ambiguous (US vs Imperial); Indian helicopter/offshore ops plan in kg or litres. Reserve policy is not configurable (APP-03).
- Fix: ask for "fuel on board" and reserve policy; label "tank-fit check only"; support kg/L/US gal; add taxi/alternate fields; show required vs on-board.
- Status: FIXED (2026-10-10, removed the fixed 45-minute reserve and the green capacity-only check. Totals now label trip burn as an estimate and show fuel on board/usable quantity/reserve policy as NO DATA; not presented as fuel sufficiency. Typecheck/build pass.)

## FPS-25 — P1-SAFETY — "Reset to auto" does not reset the plan; applied manual winds are still labelled "Auto"
- `resetWindEdit(i)` only deletes the local `windEdits[i]` text state. After "Apply" the override lives in `state.legWinds`; "Reset to auto" does not call `fp.setLegWinds` or refetch, so the manual wind stays in ETE/fuel while the UI looks reset. The info row `Auto  270°T / 15kt` is rendered from `l.wind` (which now IS the manual value) -> manual wind displayed as "Auto".
- Apply writes the ROUNDED displayed values for all three fields (dir/spd/temp) and uses `?? 15` for missing temperature (see FPS-03); no range validation (dir 400, speed -20 accepted, only `isNaN` checked).
- Engine: `legWinds` is keyed by leg INDEX and is wiped (`legWinds: {}`) on every `addWaypoint`, `removeWaypoint`, `moveWaypoint`, `setRoute`, `clearPlan` -> adding one waypoint silently discards every wind (manual AND whatever auto winds were loaded) and legs fall back to calm until winds are re-applied (NEEDS-VERIFY in WeatherApp.tsx that it refetches after each route change - pending 08d3).
- Fix: key by from/to waypoint ids, add `source` flag and a visible "MANUAL" chip, make Reset restore model wind, warn when route edit drops manual winds.
- Status: OPEN

## FPS-26 — P1 — CB tile mislabels temperature as "ISA"
- CB tile shows `ISA {tempC}°C` under "CB likely / Monitor CB / Low CB" - this is the model temperature at cruise level, not ISA (and ISA deviation is what matters). Input prefill uses `tempC ?? 15` when only temperature is missing, so an invented 15 C appears as data. (Root cause: FPS-02.)
- Status: OPEN

## FPS-27 — P1 — "Near Aircraft" / corridor lists look like a diversion aid but are a static, unverified list
- Lists come from the bundled `AVIATION_STATIONS`/`INDIA_HELIPADS`/`INDIA_WAYPOINTS` plus user markers; no runway length/surface, fuel, status, hours, NOTAM; empty state says "No known waypoints within 10nm" which can be read as "nothing nearby" when the database is simply incomplete (SRV-06: invented fix coordinates also appear here). Distance only: no bearing/direction to the site; position age/accuracy not shown (same as FPS-20).
- Inconsistent "Add to route" paths: POI list adds helipads as `name.slice(0,6)` (the `ident !== "HLP"` branch is dead because collectors already use `slice(0,8)`), search adds ident `HLP`, "My Markers" adds `type: "fix"` WITHOUT `markerId` (no link to marker, no elevation/edit pencil, `w.type === "user"` check fails) while the marker modal adds `type: "user"` WITH `markerId`. Same site -> three different idents -> attachment keys differ (FPS-19) and duplicate waypoints.
- Status: OPEN

## FPS-28 — P1 — "Start Actual Flight" has no readiness checks, no disclaimer
- Both start buttons are enabled by `legs.length > 0` only: no check for GPS permission/fix/accuracy, aircraft validity, wind completeness (FPS-23), data age, or that custom aircraft values are actually used (FPS-06). Sim and Actual buttons are adjacent, same size, differing only by colour (mis-tap starts live mode / or sim during real flight).
- No "planning aid only - not approved flight planning/navigation" statement anywhere on the plan (cf. IFW/AB/APP findings).
- Fix: pre-flight checklist modal (GPS ok, winds age, aircraft source, fuel on board), persistent disclaimer, separate placement/confirm for Actual.
- Status: OPEN

## FPS-29 — P2 — Engine/state details seen while cross-checking
- `loadState` + save effect: in React StrictMode dev double-effects the save can overwrite the stored plan with DEFAULT_STATE before load (dev only; harmless in prod).
- Missing-aircraft and wind-assumption fallbacks are silent everywhere (`?? AIRCRAFT[0]`, calm wind) - see FPS-11, FPS-23.
- Legs list uses `key={i}` and index-keyed `expandedLegs`/`windEdits`; after reorder/remove the open card and half-typed edit attach to a different leg.
- Status: OPEN

## FPS-30 — P2 — Accessibility / readability
- Status communicated only by colour (CB tiles, fuel tick, POI chips); 9-11 px text; 20 px icon buttons (FPS-21). Cockpit sunlight/NVG: no high-contrast mode (see 04b).
- Status: OPEN

## FPS-31 — P3 — Dead code
- Unused imports/vars: `Radio`, `aircraft` (destructured), `Cloud` partly; `PROXIMITY` poi `markerId` duplicates; `MARKER_KIND_LABELS.slice(0,3)` yields "HEL/AIR/REP/OBS/CUS" labels (OBS vs REP fine, "AIR" for Airstrip).
- Status: OPEN

---
## SUMMARY for FlightPlanPanel (31 findings: 08d2a FPS-01..10, 08d2b FPS-11..16, 08d2c FPS-17..22, 08d2d FPS-06 update + FPS-23..31)
Top: FPS-06 (aircraft edits and custom aircraft never used in the plan), FPS-23 (missing wind = calm), FPS-24 (green tick = tank-fit only), FPS-01 (marker weather from midnight), FPS-02 (CB rule), FPS-17 (blank field crashes panel), FPS-19 (plates keyed by "HLP"), FPS-25 (Reset to auto does nothing).
NEXT: WeatherApp.tsx (82 KB) -> 08d3_weatherapp.md; then 10_mobile_ux_design.md; then 99_MASTER_FIX_LIST.md.

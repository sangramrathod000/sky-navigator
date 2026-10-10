# 08d2b — FlightPlanPanel.tsx lines 700-1150 (aircraft settings, marker helpers, modal start)

Audited: 2026-10-10 (session 3). IDs continue `FPS-11..`. Next: continue from line 1150 (marker modal fields onward). File has 2207 lines; copy at /mnt/user-data/uploads/FlightPlanPanel.tsx (Claude sandbox, may be gone — re-copy with copy_file_user_to_claude and use sed -n).

## FPS-11 — P1-SAFETY — Edited built-in aircraft values are lost on reload; silent fallback to the first aircraft
- `paramOverrides` is `useState({})` and is WRITTEN to `skyNav_aircraftOverrides` but never READ back into this state on mount. After an app restart the crew's edited Vne/burn/cruise for a built-in aircraft revert to preset values while the UI shows no hint (LiveFlightHUD reads the localStorage copy, FlightPlanPanel does not -> the two screens can disagree, see HUD-10).
- `activeBase = allAircraft.find(...) ?? builtInParams[0]`: if the selected custom aircraft is missing (storage cleared, deleted) the plan silently recalculates for the first built-in aircraft. `deleteCustom` of the active one does `fp.setAircraft(AIRCRAFT[0].id)` with no message. Fuel/ETE/range for a different aircraft with no warning.
- `deleteCustom` has no confirm, leaves its stale `paramOverrides[id]`.
- Fix: hydrate overrides from storage (guarded), show a banner "Aircraft X not found - using Y", confirm delete.
- Status: OPEN

## FPS-12 — P1 — No validation of aircraft numbers; decimals cannot be typed
- `setField`: `parseFloat(value)` on every keystroke. Typing `12.5`: after `12.` the state becomes `12` and the controlled input re-renders as `12`, so the decimal point is eaten (cannot enter 12.5 gph, 2.72, 0.5). Typing `-` (OAT min) gives `NaN` stored and `String(NaN)` shown as "NaN". Same pattern as APP-06.
- No min/max or cross-field checks: cruise 0 or burn 0 -> endurance `Infinity`/NaN in `computedEndurance` and downstream range/fuel; Vno > Vne; reserve > capacity; MGW < empty weight -> negative payload (`computedPayload` hides when falsy so shows nothing). "Apply & Recalculate" accepts any of it.
- New-aircraft defaults (`openAddNew`: cruise 120, Vne 150, Vno 130, burn 35 gph, capacity 100 gal, ceiling 10,000 ft, X-wind 17 kt, OAT -20..50) are invented and are saved as-is if the user only types a name (same family as FPS-05).
- Fix: keep text state, parse on blur, validate ranges, require the performance fields (cruise, burn, capacity, reserve) before enabling "Add Aircraft".
- Status: OPEN

## FPS-13 — P1 — "Auto-Calculated" range/endurance/fuel weight are wrong or misleading
- `computedRange = endurance * cruise` ignores reserve and wind, but the editable field right beside it is labelled "Range (w/ reserve)" -> two different "ranges" on one screen; `endurance` uses total capacity (not usable fuel, not minus reserve/taxi).
- `computedFuelWeight = gal * 2.72` (AVGAS) for every aircraft; Jet-A (Bell 407 etc.) is ~3.0 kg/gal -> ~10 % low (same as APP-04). Shown as "Fuel wt ~N kg" to a crew doing weight and balance.
- Fix: remove, or take fuel type + density as explicit field, subtract reserve, label "approx. no wind".
- Status: OPEN

## FPS-14 — P1 — Modals not usable on phones (fixed width, tiny targets, no dismiss)
- Aircraft modal `w-[480px]`, marker modal `w-[500px]` with no `max-w-full`; on a 360-412 dp phone the dialog is wider than the screen, buttons ("Apply & Recalculate" / Cancel) fall off-screen with no horizontal scroll. Inputs/selects `h-7` (28 px), close button 28 px, text 9-10 px. No backdrop-click, no Android back-button handling, no body scroll lock, no focus trap, `fixed inset-0` portal with `z-[2000]` not coordinated with DraggablePanel z-order (UX-10 pending).
- Fix: `w-full max-w-[480px]`, min 44-48 px targets, `h-[100dvh]` sheet on mobile, close on backdrop/back.
- Status: OPEN

## FPS-15 — P2 — Marker save/link logic
- `saveMarker` returns silently when name/lat/lon is missing (button looks dead; also rejects lat or lon exactly 0 via `!editMarker.lat`). No range check (lat 91, lon 190 accepted). Ident `slice(0, 6)` and auto-ident `name.slice(0,6)` collide (e.g. "Rooftop A"/"Rooftop B" -> ROOFTO) and there is no uniqueness check; combined with FPS-04 collisions the second marker disappears from nearby lists.
- `syncWaypointFromMarker` patches the route waypoint with the marker's lat/lon: editing coordinates of a saved marker silently moves an already-planned route point (ETE/fuel change, no notification).
- `approachDir` / `takeoffDir` are labelled "magnetic degrees" but there is no variation handling anywhere (see CORE mag-var finding).
- Elevation/weather helpers `autoFetchElevation` / `autoFetchWeather` are `useCallback` with `editMarker?.lat/lon` only in deps (OK) but no cancel/race protection; result may be written to a different marker after the user changes it.
- Status: OPEN

## FPS-16 — P3 — Polish
- `Date.now()` ids for custom aircraft (`custom_<ms>`) collide on double-tap; `MARKER_KIND_LABELS` rebuilt every render; 'Delete Aircraft' closes modal but leaves `editParams` set.
- OAT-limit amber warning only appears when `oatLimitHigh !== undefined` (always true for presets) - good message, but it is the only place that tells the crew these values are placeholders; add the same to FPS-05 values everywhere they are used (HUD, plan warnings).
- Status: OPEN

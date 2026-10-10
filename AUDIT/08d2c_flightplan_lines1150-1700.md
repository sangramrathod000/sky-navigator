# 08d2c — FlightPlanPanel.tsx lines 1150-1700 (marker modal fields, main panel header, aircraft picker, search, route list)

Audited: 2026-10-10 (session 3). IDs continue `FPS-17..`. Next: continue from line 1700 (attachment manager inside waypoint row, legs/ETE/fuel cards, totals, Start Flight buttons) to 2207.

## FPS-17 — P0 (crash, persists) — Clearing a numeric aircraft field crashes the whole panel
- `setField` stores `undefined` for an emptied number field (`value === "" ? undefined`). The performance grid renders `activeParams.serviceCeilingFt.toLocaleString()` unguarded -> **TypeError: cannot read properties of undefined** the moment "Apply & Recalculate" / "Add Aircraft" is pressed with Service Ceiling blank. `cruiseKts` / `fuelBurnGph` / `rangeNm` / `maxCrosswindKts` / `vneKts` blank render "undefinedkt" and push `undefined` into the planning engine (NaN ETE/fuel) via the `setAircraftOverride` effect.
- Because the broken record is saved to `skyNavigator_customAircraft` / `skyNav_aircraftOverrides` (unguarded, FPS-07) and read back on mount, the crash repeats on every open until storage is cleared; HUD reads the same keys (HUD-10) so it can spread.
- Fix: required-field validation in `saveSettings` (block save, red outline), `?.toLocaleString() ?? "--"` in the grid, and sanitise loaded records with defaults.
- Status: OPEN

## FPS-18 — P1 — Coordinate inputs: decimals/negatives cannot be typed; 0 treated as empty
- `onChange={(e) => setMarkerField("lat", parseFloat(e.target.value) || 0)}` with `value={editMarker.lat || ""}`. While typing `19.0` / `19.` / `-` the intermediate string parses to a different number or NaN -> `|| 0` -> the field resets/wipes under the user's thumb (type=number on Android keyboards reports "" for incomplete input). Entering a precise helipad position (the main purpose of the modal) is erratic; operators will fall back to map picking (low precision).
- Lat/lon 0 are "empty" (`!editMarker.lat` guards in save, fetch buttons and the footer `disabled`).
- No DMS / hemisphere entry although Indian ops and AIP data use DDMMSS; no range clamp; `approachDir`/`takeoffDir` have `min/max` attributes but `parseInt` accepts 400 or -20 (attributes don't constrain onChange).
- Fix: text state parsed on blur, accept `19.0876 N`, `19°05'15"N`, clamp 0-360 for headings.
- Status: OPEN

## FPS-19 — P1-SAFETY — Attachments (plates/photos) are keyed by IDENT, and every helipad is "HLP"
- `AttachmentManager storageKey = attachmentKeys.waypoint(linkedMarker.ident || w.ident || w.id)`. Search results add helipads with `ident: "HLP"` (FPS-04) and markers have 6-char idents that can collide (FPS-15), so a plate/photo/briefing attached to one helipad appears under every helipad waypoint in every plan, and deleting one deletes it for all. A crew could open the approach photo of the wrong site.
- Related: `fp.renameWaypoint?.(...)` is an optional call (silently no-op if missing, NEEDS-VERIFY in flightPlan.ts) and the row displays `linkedMarker?.ident || w.ident`, so renaming a marker-linked waypoint appears to do nothing.
- Fix: key attachments by stable waypoint/marker id (or lat/lon hash), migrate existing keys; give helipads real ids.
- Status: OPEN

## FPS-20 — P1-SAFETY — "Route origin" shown with a green check even for approximate network location
- `hasRouteOrigin && currentPosition` renders "✓ Route origin: lat, lon" in green; for `gpsApproximate` only a small amber line is added. IP/cell location can be 1-50 km off and carries no accuracy, age or source. Planning (distance, ETE, fuel, "Direct To") then starts from that point.
- Fix: show accuracy (m) and age; block "Activate Route" / fuel numbers when `accuracy > ~500 m` or `gpsApproximate` unless the crew confirms; red not green.
- Status: OPEN

## FPS-21 — P1 — Destructive actions with no confirm / tiny targets; panel fixed 340 px
- `Clear all` calls `fp.clearPlan` directly (whole route + wind edits lost, no undo). Waypoint row buttons (rename check, up, down, delete, attachment, edit) are `p-1` around 12 px icons = ~20 px targets, adjacent to each other: delete-waypoint is one mis-tap from reorder, in turbulence/vibration. Quick-rename input `h-5`.
- `<aside className="w-[340px] shrink-0 ...">` is a fixed-width side panel: on a 360-412 dp phone it covers/overflows the whole screen (map unusable while planning); text mostly 10-11 px.
- Fix: confirm dialog or undo toast; 44-48 px targets (or swipe actions); `w-full md:w-[340px]` as bottom sheet on phones.
- Status: OPEN

## FPS-22 — P2 — Marker weather block wording / units
- Wind row prints `windDirT°/kt` with no (T) while helipad approach/takeoff directions are °M; Sky label for code 3 says "Partly cloudy" (FPS-10); block header "Weather at Location" with `via Open-Meteo` but no "model forecast, not observation"; fetched weather is saved with the marker and re-displayed later (age shown only inside the modal).
- Aircraft panel hint text "Tap ⚙ to override any parameter for this flight" is untrue: overrides are global and partly persisted (FPS-11).
- `key={`${m.ident}-${i}`}` in search list and `key={label}` fine; `cruiseLevels` button label `${ft/1000}k` OK.
- Status: OPEN

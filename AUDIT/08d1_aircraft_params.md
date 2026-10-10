# 08d1 — AIRCRAFT PARAMETERS PANEL ("Integrated Avionics Glass Cockpit Dashboard")

Audited: 2026-10-10 (session 2) | File: src/components/weather/AircraftParametersPanel.tsx (68 KB)
IDs: `APP-xx`.
Verdict: this is a **flight-instrument SIMULATOR/demo** (PFD, EIS, "EGPWS", "Master Caution") whose numbers come from sliders, random noise and hard-coded constants. It uses certified-avionics vocabulary and imperative commands ("PULL UP", "DIVERT IMMEDIATELY", "RETARD THROTTLE") and can also be fed by the phone's sensors, so it can be mistaken for a real cockpit display. It should be relabelled "SIMULATION - NOT FOR FLIGHT" or removed from the crew build. The aircraft-profile editing part (Column C) should become a proper Aircraft Profile screen that actually drives flight planning (see APP-05).

---

## APP-01 — P0-SAFETY — Fake "EGPWS Terrain Scanner": terrain is the constant 2,400 ft
- `const terrainHeight = 2400; clearance = altitude - terrainHeight; terrainWarning = clearance < 1000`. Card title "Egpws Terrain Scanner", badge **"PULL UP" / "TERR OK"**, text "TERRAIN WARN: CLEARANCE BELOW 1000 FT AGL … INITIATE IMMEDIATE CLIMB", and a decorative static SVG mountain silhouette that does not depend on any data. `AGL: {clearance}` label is MSL altitude minus a constant.
- Effects: at sea level (Mumbai/ONGC rigs) anything below 3,400 ft shows PULL UP; over the Western Ghats/Himalaya anything above 3,400 ft shows "TERR OK" even when a 9,000-ft ridge is ahead. Both false alarm and false "all clear". EGPWS/TAWS is a certified function; this is not.
- Fix: delete the card from the instrument page; real terrain awareness belongs in the planning layer using DEM data (see SRV-03 for the 0-ft-on-failure bug) with explicit "ADVISORY ONLY" labelling.
- Status: FIXED (2026-10-10, removed the fabricated EGPWS terrain scanner, constant 2,400-ft terrain model, AGL claim, and associated false PULL UP/terrain warning. Terrain awareness remains in the separate advisory planning feature. Typecheck/build pass.)

## APP-02 — P0-SAFETY — "Connect Mobile Sensors" turns the phone into an unlabelled attitude/heading display
- `deviceorientation` mapped to pitch/roll (`pitch = beta - 45` portrait, `gamma/beta` swap in landscape, clamped +-25/+-50 deg) and heading = `Math.round(e.alpha)` (`alpha || 0`). Problems: phone MEMS orientation is not an attitude reference (no AHRS fusion, no coordinated-flight/acceleration correction -> in a banked turn the sensed "down" follows the aircraft's resultant gravity and the horizon reads level); `alpha` is relative to an arbitrary start on most Android WebViews (absolute heading needs `deviceorientationabsolute`) and is not magnetic-corrected; the `-45` pitch offset is arbitrary; on insecure origins (CFG-02) the events do not fire at all. GPS speed/altitude feed ASI/ALT (altitude = ellipsoid, HUD-04).
- UI shows only a small green "MOBILE SENSORS ONLINE" badge; the horizon looks identical to simulation. Spatial-disorientation risk if a crew member glances at it.
- Fix: remove, or gate behind "Demo mode" + permanent red "NOT AN ATTITUDE REFERENCE" banner; never show sky/ground horizon from phone sensors.
- Status: FIXED (2026-10-10, removed mobile orientation and GPS sensor connections from the simulator, including the phone-driven attitude horizon and arbitrary heading; the panel retains its permanent SIMULATION ONLY / NOT FOR FLIGHT warning. Typecheck/build pass.)

## APP-03 — P0-SAFETY — Fuel gauge, endurance and "DIVERT IMMEDIATELY" are simulated (12x burn) and also run in sensor/real mode
- `fuelRemaining` starts at 85 % of capacity (not entered by the user) and a 1 Hz interval subtracts `burnRate * (power/75) / 3600 * 12` (comment: "10x faster to make it interactive"). The interval is independent of `sensorMode`, so even with "MOBILE SENSORS ONLINE" the "Avionics Fuel Quantity" falls at 12x and, after a few minutes, shows "LOW FUEL ADVISORY … Under safe FAA reserve threshold (45 mins)! DIVERT IMMEDIATELY!" and "CRITICAL: FUEL UNDER SAFETY RESERVE!". Endurance = remaining / burn (burn scaled linearly by throttle slider - invented). Left and right tank bars both show the same total percentage.
- Reserve text is wrong/jurisdiction-specific: FAA day VFR 30 min, night 45 min; India (DGCA) / helicopter operators differ; hard-coded 45 min and 15 % limit.
- Fix: remove simulator burn from anything resembling real fuel; fuel quantity must be a manual user entry (or aircraft data) with timestamp; reserve policy configurable per operator.
- Status: FIXED (2026-10-10, removed the 12× fuel-burn simulation, default 85% quantity, dual tank gauges, endurance estimate, and reserve/divert advisories. Fuel status now reads NO DATA because this panel has no measured, timestamped quantity; no reserve warning is inferred. Typecheck/build pass.)

## APP-04 — P0-SAFETY — Performance numbers are invented or mislabelled
- "Density Altitude" = the altitude slider (no pressure/temperature) — wrong by thousands of feet on a 35 °C Indian day.
- "Stall Speed (Est)" = `48*sqrt(AUW/2300)` kts: Cessna-172 constant applied to every aircraft including the Bell 407 (helicopters have no stall speed).
- Power available: `ratedPower * throttle% * (1 - (alt/10000)*8%)` = 8 % per 10,000 ft; real naturally-aspirated loss is ~3 % per 1,000 ft (~30 % per 10,000 ft). Turbine helicopters are torque/temperature-limited, not this formula.
- "Thrust Margin" = `100 - (AUW/HP / 22)*100`, "Min safe throttle" = `max(45, AUW/MTOW*65)` %, "POWER CAUTION" when `power < minSafeThrottle && vsi > -100`, "INCREASE POWER TO MAX!" — no aeronautical basis; fires in normal low-power cruise/descent at light weight.
- ASI arcs hard-coded (white 40-85, green 50-120, yellow 120-VNE) = C172 values drawn for any aircraft; Bell 407 VNE is not a constant (varies with density altitude/weight), preset numbers are unsourced (NEEDS-VERIFY vs POH/RFM).
- Fuel mass factor `kg: 2.72 kg/gal` is AVGAS; Bell 407 burns Jet-A (~3.03 kg/gal) -> 10 % error.
- G-load: "Accelerometer (G-Load)" is a formula of pitch/roll + noise, not the device accelerometer.
- Fix: delete derived "performance" tiles; if retained, use POH tables and ISA/pressure/temperature correct density altitude, label as "estimate, not for flight planning".
- Status: FIXED (2026-10-10, panel is permanently labeled SIMULATION ONLY / NOT FOR FLIGHT; removed unsupported power/weight, stall-speed, density-altitude, thrust-margin, and aircraft-limit warnings; removed colored ASI operating arcs and labeled speed/G as simulated. Fuel-mass conversion uses preset fuel-specific factors; custom fuel type displays NO DATA until known. Typecheck/build pass.)

## APP-05 — P1-SAFETY — Aircraft profile edited here is not saved and (probably) not used by flight planning
- All aircraft fields (`vne, mtow, auw, fuelCapacity, fuelBurnRate, ratedPower`) are `useState` initialised from three hard-coded presets (Cessna 172, Bell 407, "Custom Experimental"). Only `trilok.aircraftSymbol` is written to localStorage (legacy key, STO-08). Closing the panel discards the configuration; planning uses `lib/weather/aircraft` + keys `skyNav_activeAircraftId`, `skyNavigator_customAircraft`, `skyNav_aircraftOverrides` (HUD-10, CORE-05/06) - NEEDS-VERIFY there is no link. A crew member can "set" TAS/burn here and believe ETE/fuel in the flight plan uses it (see DT-01, FPS-01). No cruise TAS field at all.
- Fix: one Aircraft Profile store (TAS by phase, burn, reserve, weights, fuel type) edited in settings and consumed by plan/HUD; remove the duplicate.
- Status: OPEN

## APP-06 — P1 — Number-input unit conversion bugs corrupt values
- Burn-rate field displays `displayFuelBurnRate = currentFuelBurnRate*fuelFactor` where `currentFuelBurnRate = fuelBurnRate*(power/75)`, but `onChange` stores `fuelBurnRate = typed/fuelFactor`. With the throttle at 70 % the field shows 7.9 for a stored 8.5; re-typing/nudging the field permanently sets the base rate to the throttle-scaled value.
- Every field `parseInt(value) || default` -> clearing the field instantly writes the default (100, 1000, 500, 10, 50, 1.0) so the user cannot type a new number; `Math.round(val / factor)` on each keystroke causes unit round-trip drift (kg <-> lb, L <-> gal) and `Math.round(displayFuelCapacity)` hides decimals. Preset change sets `presetKey="custom"` on any edit.
- Fix: store canonical SI values, edit text state separately, parse on blur, validate ranges (AUW <= MTOW prompts, etc.).
- Status: OPEN

## APP-07 — P1 — Performance/battery: 10 Hz state updates and interval thrash
- Oscillation effect updates 6 state variables every 100 ms and has `pitch`, `roll` in its dependency array, so the interval is torn down and recreated on every tick (timer drift/allocation churn); the whole 68 KB component (with large SVG) re-renders at 10 Hz plus 1 Hz fuel interval, plus device-orientation events (up to 60 Hz) in sensor mode; infinite `animate-pulse`/`animate-bounce`/`transition-all` on many nodes. Direct drain on a tablet used for hours.
- Fix: if kept, drive instruments with a single rAF loop and refs/CSS variables, stop when tab hidden.
- Status: OPEN

## APP-08 — P1 — Android/touch usability and robustness
- `fixed inset-0 w-screen h-screen` overlay, 3-column grid `lg:grid-cols-[460px_1fr_310px]` (stacked on phones: PFD 310 px tall then 4 screens of cards), warning bar capped at `max-h-[50px]` (a 3-line danger text is clipped/scrolls), sliders `h-1` (4 px), inputs `h-7`, text 7-10 px, "Exit PFD HUD [Esc]" with no Esc/back handling.
- `localStorage.setItem` in `handlePresetChange`, symbol select and `handleReset` is unguarded (throws in restricted/quota mode, aborting the state update that follows).
- iOS-only `DeviceOrientationEvent.requestPermission` branch irrelevant on Android; uses `alert()`.
- Status: OPEN

## APP-09 — P2 — Misleading vocabulary and imperative commands from a non-certified screen
- Titles/phrases: "Integrated Avionics Glass Cockpit Dashboard", "Primary Flight Display (PFD)", "Engine Indication System (EIS)", "Egpws Terrain Scanner", "Avionics Master Caution Log", "CRITICAL VNE EXCEEDED … AVOID DANGEROUS STRUCTURAL FLUTTER & WING FAILURE!", "INITIATE IMMEDIATE CLIMB", "DIVERT IMMEDIATELY!", "INCREASE POWER TO MAX!". Advice contradicts aircraft POH procedures and creates liability.
- Fix: rename to "Instrument simulator (training demo)", remove commands, add permanent "SIMULATION" watermark.
- Status: OPEN

## APP-10 — P3 — Dead code / cosmetics
- Unused: `Eye, EyeOff, Maximize2, Minimize2, Info`, `hoverTimeoutRef`, `terrainMode` (never toggled), `setTerrainMode`, `weightRatio`-derived `lowPowerWarning`; preset `<option>` list duplicated from `AIRCRAFT_PRESETS`; `NodeJS.Timeout` type in browser code; typed `as any` for symbol; pitch ladder shows only +-10/20; "Reset State" resets to Cessna not the selected aircraft; non-visible warning text duplicates in bar + log.
- Status: OPEN

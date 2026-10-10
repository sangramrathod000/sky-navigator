# 08b — IN-FLIGHT WX PANEL / DIRECT-TO PANEL / FLIGHT PARAM STRIP

Audited: 2026-10-10 (session 2) | Files: InFlightWeatherPanel.tsx, DirectToPanel.tsx, FlightParamStrip.tsx
IDs: `IFW-xx`, `DT-xx`, `FPS-xx`.  (08c = AirportBriefing/WeatherLayer/Workout/Attachment, 08d = AircraftParameters/FlightPlan/WeatherApp)

---

## IFW-01 — P0-SAFETY — "Est. Cloud Base" and "CB Base/Tops" are INVENTED numbers (copy-pasted in 2 files)
- Files: `InFlightWeatherPanel.tsx` (Cloud Telemetry block) and `DirectToPanel.tsx` (Cloud & CB Telemetry block) — identical IIFE.
- Code: `temp = liveWx?.tempC ?? 28; dew = ceiling.dewPoint ?? (temp - 5); spread = temp - dew; cloudBaseFt = Math.max(1000, round(spread/2.5*1000)); cbBaseFt = Math.max(800, round(spread/2.5*1000 - 300)); cbTopsFt = round(18000 + max(0,(cloudLow-50)*200))`.
  1. Missing temperature becomes **28 °C**, missing dew point becomes **temp − 5 °C** -> a "cloud base" of ~2,000 ft is displayed from NO data.
  2. `Math.max(1000, …)` floor: saturated air (spread 0-2 °C = fog / very low cloud / rain) still shows **≥ 1,000 ft** base. Real base may be 0-300 ft. This is exactly the "all clear" failure that kills crews.
  3. The spread×400 ft rule is a convective (LCL) estimate AGL, not a ceiling; shown without "AGL" or "est. convective" label and not compared with METAR/model cloud layers.
  4. `CB Tops = 18,000 + …` is a made-up formula: any "moderate" CB risk prints tops >= 18,000 ft regardless of CAPE/EL/freezing level. Real tops can be 40-50k ft in monsoon Mumbai; the number looks authoritative but is fiction.
  5. All of this appears under a "Cloud Telemetry"/"Active CB Storm Cloud" heading (reads like observation).
- Fix: delete the block. Replace with (a) METAR/TAF cloud layers when available (source+age), (b) model cloud-base from Open-Meteo hourly `cloud_base`/LCL if validated with curl, (c) CAPE/LI/freezing level numbers as-is with "MODEL" tag. If data missing show "NO DATA" (never defaults 28 / −5). Put calculation in one lib function with unit tests.
- Status: FIXED (2026-10-10, removed invented cloud-base/CB base/tops calculations from both panels; unavailable values now show NO DATA; Direct-To labels model outputs; `InFlightWeatherPanel.tsx`, `DirectToPanel.tsx`)

## DT-01 — P0-SAFETY — Direct-To ETE uses WIND speed as aircraft speed
- `DirectToPanel.tsx`: `eteH = distanceNm / Math.max(60, winds.altitudes.find(cruiseAlt)?.speed ?? 90)`. The divisor is the **wind speed at cruise altitude** (typically 5-30 kt) clamped to 60 and defaulting to 90 kt. Aircraft TAS/ground speed is never used (the active aircraft profile is ignored). If the wind is 25 kt the ETE is computed at 60 kt; if no wind row matches the cruise altitude exactly it silently assumes 90 kt.
- Impact: ETE (and therefore fuel/endurance judgement) on the Direct-To card is wrong for every aircraft; helicopter 120 kt and fixed-wing 100 kt both mis-stated.
- Fix: `gs = tasKts + headwindComponent(trueBearing, wind)` using the selected aircraft (single store, CORE-05); show "ETE n/a" if aircraft missing; reuse `flightMath` not inline math.
- Status: FIXED (2026-10-10, removed wind-based ETE; shows ETE NO DATA until aircraft speed/groundspeed can be calculated safely; `DirectToPanel.tsx`)

## IFW-02 — P1-SAFETY — Model data labelled "LIVE" and no data age shown
- Panel title "Live en-route wx"; "Surface @ aircraft", "Winds aloft (position)", CB risk are **Open-Meteo model values** (not observations). `liveWx.fetchedAt` exists in the props interface but is never rendered, so a crew cannot see that the data is 40 minutes old after the app was backgrounded (see PWA-01 cached weather).
- Fix: Title "En-route wx (MODEL)"; show "updated hh:mmZ (n min ago)" and turn amber > 30 min / red > 90 min; show source name.
- Status: OPEN

## DT-02 — P1-SAFETY — Missing stability data hidden or treated as zero; terrain label ambiguous
- `briefing.stability.cape > 0 && (CAPE …)` -> when CAPE is missing (SRV-05 turns null into 0) the line is simply not shown and CB risk displays as e.g. "LOW" with nothing to say data is absent.
- "Max terrain (10 nm)" + "Clearance @ cruise" is the max within 10 nm of the DESTINATION only (verify in `getDirectToBriefing`), but wording/placement suggests route clearance. If terrain lookup failed (SRV-03) the card shows 0 ft and a large positive clearance.
- Fix: tri-state values (`ok | missing`); "TERRAIN: NO DATA" in red; sample terrain along the route (every 2-3 nm) and show max along route + highest obstacle.
- Status: OPEN

## IFW-03 — P1 — Cruise-altitude wind lookup requires an exact level match
- `liveWinds.altitudes.find(a => a.altitudeFt === cruiseAltFt)`: cruise 4,500 / 2,500 / 7,000 ft not in the fixed level list -> `cruiseWind` undefined -> no wind line at all (and DT-01 falls to 90 kt). Himalayan/high levels beyond the list also silently absent.
- Fix: linear interpolation between bracketing levels (wind vector, not direction), clamp + label "interpolated".
- Status: OPEN

## FPS-01 — P1-SAFETY — Next waypoint = NEAREST waypoint (third copy of the same wrong logic) and destination distance double-counts
- `FlightParamStrip.tsx` section 4/5: `nextWp` = min haversine over all waypoints; `destDistNm = distToNearest + sum(legs from nearestIdx → end)`. After passing waypoint k while waypoint k-1 is still the closest (short leg/turn), "next" points backwards and remaining distance is over-stated by up to a full leg; near the end of an out-and-back route it jumps. ETE/ETA derived from this. (Same family as HUD-05 and CORE-07; `LiveFlightHUD` is the only place with correct leg tracking.)
- Fix: single `useRouteProgress()` hook: active leg index from along-track progress with a pass-waypoint latch (abeam/bearing > 90° or radius), expose DTK, XTK, dist-to-next, dist-to-dest, ETE, ETA. All three displays consume it.
- Status: OPEN

## FPS-02 — P1-SAFETY — Wind components use `winds.altitudes[0]` (not cruise level, not the aircraft's altitude) and bearing-to-waypoint instead of track
- `w = winds?.altitudes?.[0]` = first list entry (likely the lowest level). HW/XW computed against `initialBearing(pos, nextWp)`. Crosswind is `abs()` -> no left/right indication. No gust. `winds` typed `any` (`winds?: any | null`) so mismatches with `WindsAloft` are invisible to tsc.
- Fix: interpolate wind to current altitude (IFW-03), compute against DTK/leg course, show signed XW with L/R, type props as `WindsAloft`.
- Status: OPEN

## FPS-03 — P1 — "HDG" cell is GPS track (confirms HUD-03); heading format not aviation standard
- `Cell label="HDG" value={Math.round(hdg)}°` -> 0° instead of 360/000, no T/M indicator, no leading zeros. POS shown as decimal degrees 4 dp.
- Fix: label TRK, 3-digit format, TRUE/MAG toggle, DDM/DMS option for position.
- Status: OPEN

## FPS-04 — P1 — VS is derived from noisy GPS altitude with a 0.6 s sample window, then coloured as real instrument
- `vs = Δalt / dtMinutes` with `dtMinutes > 0.01` (0.6 s). 1 Hz GPS vertical noise of ±3-5 m (10-16 ft) -> raw VS spikes of ±1,000 fpm; EMA 0.6/0.4 only partly smooths. Colour thresholds ±100 fpm (green/red) imply precision that does not exist. When GPS stops (HUD-02) VS holds its last value; in sim mode VS is derived from the planned profile (fine) but looks the same.
- Fix: window of >= 5-10 s (least-squares slope), label "GPS VS", hide when accuracy bad or fix stale, never colour-code below 200 fpm.
- Status: OPEN

## FPS-05 — P1 — Layout: wraps to many rows on phones, covers map, ignores safe-area / gesture bar
- `absolute left-1/2 -translate-x-1/2 bottom-2 z-[1100] max-w-[calc(100%-1.5rem)]`, `flex-wrap`, six groups of cells `min-w-[58px]`, font 9-12 px. On a 360 dp phone with all parameters enabled it becomes 4-6 rows tall. `bottom-2` ignores Android gesture-nav inset (env(safe-area-inset-bottom), AND/STYLE findings). Collapsed button is 36 px high (below 48 dp). Fixed collapsed height constant `44` while expanded height measured via ResizeObserver + hard-coded `+8`.
- Fix: phone: single scroll-snap row or max 2 rows with big (>= 24 px) values; use `bottom: calc(env(safe-area-inset-bottom) + 8px)`; targets >= 48 dp; remove magic numbers.
- Status: OPEN

## DT-03 — P1 — Direct-To popup positioned at tap pixel; not clamped; tiny controls
- `style={{left:px, top:py, transform:"translate(-50%, calc(-100% - 12px))"}}`, width `min(320px, 100vw-2rem)`, `max-h 70vh`. Tap near top or left/right edge -> card renders off-screen (the arrow stays, content clipped); on landscape phones 70 vh exceeds the usable height. Close button 20 x 20 px, action buttons h-8 (32 px). Mark Point is bright pink (no meaning, inconsistent palette).
- Fix: clamp to viewport with flip logic (or convert to bottom sheet on phones), 48 dp buttons, palette via tokens.
- Status: OPEN

## DT-04 — P2 — Mixed units / formats
- Wind in kt, altitude in ft, distance nm hard-coded in all three files (no `useMeasurementUnits`); `briefing.trueBearing` shown as "°T" with no magnetic equivalent (pilots fly magnetic). DMS formatter: `sec.toFixed(1)` can output "60.0″" (e.g. 59.96″) -> invalid coordinate display.
- Fix: unit hook everywhere; compute DMS by rounding total tenths of seconds first.
- Status: OPEN

## IFW-04 — P2 — Panel can be closed with no visible way to reopen (NEEDS-VERIFY in WeatherApp)
- `if (collapsed) return null;` — the only toggle button lives inside the expanded panel. Verify WeatherApp renders a separate reopen control; otherwise crew lose weather panel until restart. Eye-off icon button is ~12 px.
- Status: OPEN

## FPS-06 — P2 — Navigates away from the flight screen via `<Link to="/settings">`
- "Configure" in the strip routes to `/settings`. If the route unmount WeatherApp (state held in component, not store) the active flight/simulation, GPS watch and plan UI state are lost mid-flight (NEEDS-VERIFY: SHELL-xx routing). Should open a sheet/dialog instead.
- Status: OPEN

## FPS-07 — P3 — Misc
- Tailwind `text-[9px]`, `text-[8px]` throughout (unreadable in turbulence/sunlight); `title=` tooltips as only labels; emerald-on-emerald-950 contrast fine in dark but app is light-themed (Android styles finding) -> theme inconsistent.
- `ResizeObserver` effect re-subscribes on every `params` change; reading `clientHeight` in callback but `offsetHeight` at init (inconsistent).
- Status: OPEN

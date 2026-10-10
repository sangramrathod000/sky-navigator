# 05 — SERVER FUNCTIONS / DATA SOURCES / STATIC DATA

Part A audited: 2026-10-10 | Files: lib/weather/aviation.functions.ts (20 KB), lib/weather/config.ts (12 KB)
Part B (PENDING — see bottom): ground.functions.ts, marine.functions.ts, geo.functions.ts, grid.functions.ts

**SAFETY CONTEXT:** crews may make go/no-go decisions from this app. The items marked P0-SAFETY below can make the app show "all clear" when data is missing or invented. Fix these FIRST, before any UI work.

---

## SRV-01 — P0-SAFETY — `getMetar` FABRICATES a METAR (three fallback layers, two of them invented)
- File: `aviation.functions.ts` `getMetar`
- Behaviour:
  1. Tries NOAA AWC `metar?ids=...`. OK.
  2. On any failure/empty result → builds a "raw" METAR string from Open-Meteo MODEL data: timestamp DDHH00Z (minutes hard-coded `00`), dew point = `temp - (100-RH)/5` (approximation), cloud group INVENTED from relative humidity (`rh>90 → OVC015`, `>80 → BKN020`, `>60 → FEW030`, else `NSC`), weather group from WMO code, `NOSIG` appended, flight rules from RH (`>90 IFR`, `>80 MVFR`). The result is displayed as `raw` METAR text — indistinguishable from an observation.
  3. If station not in `AVIATION_STATIONS` or Open-Meteo also fails → returns a hard-coded "observation": `09008KT 9999 NSC 28/22 Q1010 NOSIG`, VFR, with a CURRENT timestamp. A crew can read "VFR, wind 090/08, visibility 10 km+" for an airport with NO data.
- Fix: Return a discriminated result `{ status: "observed" | "model" | "unavailable", raw?, obsTimeUtc?, ageMin?, source }`. NEVER synthesise `raw` METAR text. For fallback show a separately styled "MODEL ESTIMATE — not an observation" card with model fields (wind, temp, vis) and no cloud/flight-rules inference. For total failure return `unavailable` and show "NO DATA". Delete step 3 entirely.
- Status: FIXED (2026-10-10, `getMetar` returns only NOAA observed data or explicit unavailable; deleted old commented fabrication block; `aviation.functions.ts`)

## SRV-02 — P0-SAFETY — `getSigmets` likely never returns Indian SIGMETs, and failure is indistinguishable from "none active"
- File: `aviation.functions.ts` `getSigmets`
- Problems: (a) uses `…/api/data/airsigmet` which is the US domestic AIRMET/SIGMET product; international SIGMETs (VABF Mumbai FIR, VIDF Delhi, VECF Kolkata, VOMF Chennai) are served by `…/api/data/isigmet`. (b) Filter reads `s.coords ?? s.area` (field names unverified) and keeps only points inside lat 5-38 / lon 67-98 — so even if data arrives the filter may drop it. (c) `catch { return [] }` and `!res.ok → []` — outage looks like "no SIGMETs".
- Effect: UI very likely reports "No active SIGMETs" over India always. Dangerous false negative (thunderstorm, turbulence, volcanic ash, cyclone SIGMETs missed).
- Fix: `curl "https://aviationweather.gov/api/data/isigmet?format=json"` and inspect real field names (build-philosophy: validate before coding); filter by FIR/`firId` in [VABF, VIDF, VECF, VOMF] and/or polygon intersect; return `{ status: ok|error, fetchedAt, items }`; UI shows "SIGMET feed unavailable" when status=error. Also add India IMD/AAI source if available.
- Status: FIXED (2026-10-10, uses validated `isigmet` schema, filters India FIRs and expired entries, returns explicit error status, and displays feed status/items in `WeatherApp.tsx`)

## SRV-03 — P0-SAFETY — Terrain lookup failure = 0 ft terrain = "plenty of clearance"
- File: `aviation.functions.ts` `batchMaxElevationFt` + `getDirectToBriefing`
- Problems: any failure (`!res.ok`, exception, empty list) returns `0`; then `terrainClearanceFt = cruiseAltFt - 0` so the briefing shows NO terrain caution. Open-Elevation public server is slow/rate-limited and frequently down. Additional limits: only 15 corridor points sampled (peaks between samples missed), data is SRTM ~90 m (no towers/obstructions/cables), URL built from up to 40 `lat,lon` pairs in a GET query (length limits), result is MSL not AGL, no safety margin text, and caution threshold fixed at 1000 ft.
- Fix: return `maxTerrainFt: number | null`; if null add caution "TERRAIN DATA UNAVAILABLE — do not rely on this briefing for terrain clearance". Use Open-Meteo elevation API (`/v1/elevation`, up to 100 points, fast, reliable) or SRTM tiles bundled offline; sample every ~1 nm along corridor; show disclaimer "not an obstacle database". Add user's own obstruction data (Shikra flying area — see SRV-19).
- Status: FIXED (2026-10-10, elevation failure/empty results now return null; Direct-To displays terrain NO DATA and a terrain-data-unavailable caution; `aviation.functions.ts`, `DirectToPanel.tsx`; sampling/source limitations remain.)

## SRV-04 — P0-SAFETY — Airport VFR/IFR category is a heuristic from model cloud cover, shown as "status"
- File: `aviation.functions.ts` `getAirports`
- Code: `ceilingFt = cloudLow > 50 ? max(300, 3000*(1-cloudLow/100)) : 10000`; visibility default 16000 m when missing; then `categorizeFlight()`.
- Problem: Cloud-cover % is not ceiling. Model says 55% low cloud → ceiling 1350 ft (MVFR) with no basis; 100% low cloud → LIFR (300 ft) always; <50% cloud → "ceiling 10000 ft" even with BKN at 800 ft. Route description in `aviation.tsx` promises "VFR/IFR airport status". Crews would trust it.
- Fix: Use real METAR/TAF for these 23 stations from AWC bulk call (`metar?ids=VIDP,VABB,…&format=json` returns all in one request, includes `cover`, `clouds[]`, `visib`, `fltcat` already computed) and show `fltcat` from the observation; if no observation show grey "NO OBS" marker. If model fallback is kept label "MODEL" and never colour as VFR/IFR.
- Status: FIXED (2026-10-10, airports now use NOAA METAR flight category and observed wind/visibility only; failed/missing feed returns null fields, UI shows NO OBS/NO DATA; `aviation.functions.ts`, `WeatherApp.tsx`, `MapShell.tsx`)

## SRV-05 — P0-SAFETY — Missing/failed data silently becomes 0 (`?? 0`) across all functions
- Examples: `getStability` failure → `{cape:0, liftedIndex:0}` (→ `cbRisk "low"`); `getCeiling` all fields default 0 (freezing level 0 m, vis 0); `getWindsAloft` wind 0 kt/dir 0°; route winds 0; `getDirectToBriefing` sub-fetch failures return zero objects; temp defaults 15 °C.
- Effect: "calm wind, no CAPE, freezing level 0" are plausible-looking values; user cannot tell data is absent. Calm wind & low CB risk are the most dangerous false values.
- Fix: Use `null` for unknown, propagate through types (`number | null`), and render "—" with `N/A` tag; per-section `status` and `fetchedAt`. `Promise.allSettled` for aggregated briefing.
- Status: FIXED (2026-10-10, missing and failed aviation, ground, grid, AQI, and marine numeric values preserve null; consumers show NO DATA. Verified with `npm run typecheck` and `npm run build`.)

## SRV-06 — P0 — Fabricated navigation waypoints / VOR coordinates in `config.ts`
- `INDIA_WAYPOINTS`: fixes `TULNA (23.0, 75.0)`, `PARAR (20.5, 80.0)`, `ASLUM (16.0, 76.0)`, `RIXEN (26.0, 82.0)`, `ELGAL (11.5, 79.5)`, `GUNIP (18.5, 73.5)` use round-number coordinates = placeholders, not real AIP positions. VORs `NAG` and `GOI` have coordinates identical to the airport reference points (21.0922,79.0472 / 15.3808,73.8314), `BHO`, `HYD`, `AAE`, `BIA` etc. are within ~100 m of airports (VOR positions are usually offset; identifiers unverified).
- Problem: A navigation app showing invented fix positions is a safety/credibility defect; flight plans built on them have wrong distances/bearings.
- Fix: Remove or replace with verified data (AIP India ENR 4.1/4.4, or OurAirports/OpenAIP navaids CSV including frequency/elevation). Mark data source + AIRAC date in UI. Until verified, hide fixes and VOR layer.
- Status: FIXED (2026-10-10, removed unverified static VOR/fix coordinates from the shared source used by search, map, and proximity alerts; entries remain hidden until verified AIP data is available. Verified with `npm run typecheck` and `npm run build`.)

## SRV-07 — P1 — No timeouts, retries, caching or rate-limit handling on any fetch
- All `fetch()` calls lack `AbortSignal.timeout(...)`; on weak Android mobile data a stalled TCP connection hangs the panel forever ("loading…" spinner). No retry/backoff; no `429` handling (Open-Meteo free tier is rate-limited); no response caching so each panel open refires 3-6 requests; no `User-Agent`.
- Fix: shared `fetchJson(url,{timeoutMs:8000,retries:2})` helper; cache last good result by key with timestamp (memory + IndexedDB); expose `staleness`.
- Status: OPEN

## SRV-08 — P1 — Winds at pressure levels BELOW the ground at high-elevation helipads/airports
- `ALT_LEVELS` map 500…10000 ft to 1000…700 hPa as if sea-level terrain. At Srinagar (5,429 ft), Leh (≈10,600 ft), Kedarnath (≈11,800 ft), Vaishno Devi, Shimla, Dehradun hills, 925/850/750/700 hPa lie underground; Open-Meteo returns extrapolated or nonsense winds for those levels, and the UI presents them as winds at "3000 ft / 5000 ft". Helicopter crews in the Himalaya are exactly the people who need this to be right.
- Fix: Ask Open-Meteo for `elevation` (returned in response) and mark levels whose standard height < station elevation as "BELOW TERRAIN"; present winds AGL/AMSL consistently (state which); for AGL levels use the 10/80/120/180 m wind outputs.
- Status: OPEN

## SRV-09 — P1 — `getRouteWinds`: silent altitude fallback, "now" winds, no error handling
- `ALT_TO_PRESSURE[data.altitudeFt] ?? 850` — any cruise altitude not exactly in {500,1000,2000,3000,5000,8000,10000} (e.g. 4500, 6500, 7000) silently uses 850 hPa (≈4,800 ft) winds. Uses `current` (now) rather than forecast at the time the leg will be flown. If Open-Meteo returns an error object, `c = {}` → zeros (SRV-05). Midpoint is arithmetic mean lat/lon (fine < 200 nm, wrong near poles/date-line, irrelevant for India). `altitudeFt` has no min/max validation.
- Fix: interpolate between levels by altitude (log-pressure), validate range 0-20000, use hourly forecast indexed by ETA; return null+status on error.
- Status: OPEN

## SRV-10 — P1 — Mixed wind units in `WindsAloft`
- `surface/low/mid/high` are converted knots→**m/s** ("legacy"), while `altitudes[].speed` stays in **knots**. Any consumer mixing them shows wrong numbers (factor 1.94). Also `beaufort()` expects m/s (OK) but other code may expect kt.
- Fix: One unit (knots) in the API layer; convert only at display via `useMeasurementUnits`. Remove legacy m/s fields after updating consumers (grep usage in 08).
- Status: OPEN

## SRV-11 — P1 — Hourly times from Open-Meteo are GMT without a `Z` → will be parsed as device-local time
- `getAviationForecast` returns `time: "2026-10-10T08:00"` (no `timezone` param → GMT, no offset in string). `new Date("2026-10-10T08:00")` is interpreted as LOCAL time, so on a phone in IST the forecast shows 08:00 when it is really 13:30 IST — a 5 h 30 min error.
- Fix: request `timezone=GMT` explicitly and `timeformat=unixtime` (or append `Z`) and always display aviation times in UTC with "Z" suffix (optionally local alongside).
- Status: OPEN — NEEDS-VERIFY where `time` is displayed (08)

## SRV-12 — P1 — Provider keys and "Preferred Aviation Data Provider" setting appear to be dead features
- Settings page offers AVWX / CheckWX / AeroDataBox keys and `aviationProvider`. `getMetar` accepts only `{icao}`; no key or provider parameter, never calls those APIs.
- Fix: either implement (client-side direct calls once SPA) or remove the UI to avoid false promises.
- Status: OPEN — NEEDS-VERIFY with grep for `aviationProvider|checkwx|avwx` in components/lib (05b/08)

## SRV-13 — P2 — `getDirectToBriefing` quality problems
- Weather (winds, ceiling, CAPE, surface) sampled ONLY at the destination; enroute weather/CB not assessed although output is called a briefing. `Promise.all` — one failure (e.g. `fetchWindsAt` throws) rejects the whole briefing. `WMO` table incomplete (no 51-57 drizzle, 66/67 freezing rain, 73-77 snow, 80-82 showers, 85/86, etc. → "—"). Uses deprecated param names `windspeed_10m`, `winddirection_10m`, `weathercode` (still accepted, but inconsistent with rest of file). Five separate Open-Meteo calls for the same point. `cruiseAltFt` unbounded; unclear whether MSL or AGL. Low cloud >70% → "IFR possible" crude. Hard-coded 1000 ft clearance rule not aligned with Indian helicopter/VFR rules.
- Fix: one multi-variable request per sample point; sample 3-5 points along track; `allSettled` + per-section status; complete WMO table; document altitude reference.
- Status: OPEN

## SRV-14 — P2 — `categorizeFlight` boundaries and standard
- `ceilingFt < 3000 → MVFR`: standard MVFR is 1000-3000 inclusive, so exactly 3000 ft returns VFR (wrong). `visibilityMi < 5 → MVFR`: at exactly 5 SM should be MVFR (VFR is > 5). FAA categories are US-centric; Indian VMC minima are in km/metres (e.g. 5 km visibility, 1500 m horizontal / 1000 ft vertical from cloud; helicopter minima differ, Special VFR). Naval aviation has its own minima.
- Fix: use `<=` for MVFR bounds; add configurable minima profile ("ICAO VMC", "FAA", "Custom: heli min vis X m / ceiling Y ft") and compare against them in km/m.
- Status: OPEN

## SRV-15 — P2 — METAR input validation too strict; fake timestamp
- `z.string().regex(/^[A-Z]{4}$/)`: lowercase `vabb` or whitespace rejected → thrown validation error shown as generic failure. Timestamp group hard-coded minutes `00` (invented). `observation` returned as raw untyped object (shape differs between NOAA and synthetic).
- Fix: `.trim().toUpperCase()` before regex; return typed `MetarResult` with `obsTimeUtc` from `obsTime/reportTime` of the real observation.
- Status: OPEN

## SRV-16 — P2 — Altitude↔pressure-level table is approximate and unlabeled (pressure altitude vs MSL vs AGL)
- ISA standard heights: 1000 hPa ≈ 360 ft, 975 ≈ 1,050 ft, 950 ≈ 1,770 ft, 925 ≈ 2,500 ft (labelled "3000"), 850 ≈ 4,780 ft (labelled "5000"), 750 ≈ 8,200 ft, 700 ≈ 9,880 ft. Real heights vary ±300 ft with QNH/temperature (monsoon lows).
- Fix: label as "≈ FL/pressure altitude", or fetch `geopotential_height_<level>hPa` from Open-Meteo and show actual height.
- Status: OPEN

## SRV-17 — P2 — Code duplication / waste
- `fetchWindsAt` duplicates `getWindsAloft` body; `ALT_TO_PRESSURE` duplicates `ALT_LEVELS`; `getCeiling` logic duplicated inside `getDirectToBriefing`. Constant named `AVWX_BASE` actually points to NOAA AWC (confusing next to the real AVWX.rest provider, SRV-12).
- Fix: extract `fetchWindsAt`, `fetchCeiling`, `fetchStability`; rename constant `AWC_BASE`.
- Status: OPEN

## SRV-18 — P2 — Static reference data has no source, date, or verification
- `AVIATION_STATIONS` (23 airports, runway designators), `INDIA_HELIPADS`, `COASTAL_POINTS`. Items such as "ONGC Sagar Samrat" at fixed coordinates are a MOVABLE offshore rig (static helipad point is wrong by design); "Rashtrapati Bhavan" helipad appears in public data; helipads lack ICAO/identifier, elevation, frequency, dimensions, PCN/limits; airports lack ARP elevation consistency checks and military fields (user's base: INS Shikra / Mumbai Juhu area; user notes mention a "Shikra Flying Area" dataset — NOT present in this config).
- Fix: move to versioned JSON (`public/data/*.json`) with `source`, `airac`, `verifiedOn`; load OpenAIP/OurAirports offline; add user-editable "My locations / obstructions" store; remove movable rigs or mark "approximate".
- Status: OPEN

## SRV-19 — P3 — `any` everywhere, no response schemas
- Upstream JSON typed `any`; zod used only for inputs. A changed API field gives `undefined → 0` silently (see SRV-05).
- Fix: zod schemas per upstream endpoint (`safeParse`), log shape errors, return `status:"error"`.
- Status: OPEN

---

# PART B — PENDING (ground / marine / geo / grid server functions)
Not yet read at time of writing this block. Next agent (or this one, continuing): read `ground.functions.ts`, `marine.functions.ts`, `geo.functions.ts`, `grid.functions.ts` and append findings below as `SRV-B-xx`.

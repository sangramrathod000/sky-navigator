# 08c1 — AIRPORT BRIEFING PANEL

Audited: 2026-10-10 (session 2) | File: src/components/weather/AirportBriefingPanel.tsx (34 KB)
IDs: `AB-xx`.  Overall verdict: **this screen presents fabricated aeronautical data (frequencies, ILS, NOTAMs, TAF, runway dimensions) in the same style as real data. It must not be shown to a crew in its current form.** Quick safe interim fix: hide tabs Radio / ILS / NOTAMs / TAF and runway length/width until real sources exist.

---

## AB-01 — P0-SAFETY — Radio frequencies are GENERATED from the ICAO letters, not looked up
- `generateFrequencies(icao)`: `seed = sum(charCodes)`; `atis = 120.0 + (seed%90)*0.05`, `delivery = 121.5 + ((seed*7)%60)*0.05`, `ground`, `tower = 118.0 + ((seed*11)%40)*0.05`, `approach`, `departure`. Shown under "Radio Communication Frequencies" as ATIS / Delivery / Ground / Tower / Approach / Departure for EVERY airport (including airports with no tower, helipads, military fields).
- Impact: a crew will tune/transmit on a frequency that belongs to nobody (or someone else). Worst case: `delivery` formula returns **121.500 MHz = international distress/guard** when `(seed*7)%60 == 0` (happens for some ICAOs) and shows it as "Clearance Delivery". Wrong-frequency calls near Mumbai CTR.
- Fix: remove. Real source = AIP India (aim-india.aai.aero) / OurAirports `airport-frequencies.csv` / OpenAIP; ship a verified static JSON for the airports you actually fly (with AIRAC date), show "Source/AIRAC cycle" and "NOT FOR NAVIGATION - verify with AIP". Missing = "No data", never generated.
- Status: FIXED (2026-10-10, removed ICAO-derived frequency generator; the panel reports frequencies unavailable and directs crews to verify current AIP/official briefing. Typecheck/build pass.)

## AB-02 — P0-SAFETY — ILS idents and frequencies are generated; "ILS" shown for every runway
- `generateIlsFrequencies(runways)`: `freq = 108.1 + (heading%30)*0.1` (and 108.15 + ...). Ident = `I-<rwy>`. Every runway end gets an "ILS". Many Indian runways have no ILS; generated values include even tenths (e.g. 108.20) which are not valid ILS localiser channels (must be odd tenths 108.10-111.95). Heading shown "(270°)" is just runway number x 10 (magnetic, rounded).
- Also crashes to `NaN°` / "I-undefined" when `refData.runways` entry has no "/" (e.g. "09", "H1", "09L/27R" parse ok, "H1/H2" -> NaN).
- Fix: remove until real navaid DB; add per-runway-end real ILS record (ident, freq, course, GP angle, CAT) or "No ILS".
- Status: FIXED (2026-10-10, removed generated ILS identifiers/headings/frequencies; the panel reports ILS information unavailable and directs crews to the current AIP/official briefing. Typecheck/build pass.)

## AB-03 — P0-SAFETY — NOTAMs are hard-coded fakes; header says "Active NOTAMs" with count badge
- `generateMockNotams(icao)`: fixed text for VIDP, VABB, VOBL ("RUNWAY 11R/29L CLOSED … EVERY WEDNESDAY", "DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS", "HELIPAD CHARLIE CLOSED"), random pick of 4 invented NOTAMs for any other ICAO (VOR 'IBB' 115.30 standby, approach lights unavailable, taxiway width, GNSS degradation), plus an always-present "BIRD CONCENTRATION" and "TEMPORARY MOBILE CRANE 1.8NM NE, 142FT AGL". Each card says "EFFECTIVE: IMMEDIATELY / EXPIRY: 30 DAYS IN FORCE".
- Impact: (a) fake hazards erode trust, (b) REAL NOTAMs are never shown, so absence of a real closure looks like "checked". A fake crane position could also be copied into planning.
- Fix: remove the tab or replace with link/instruction "Get NOTAMs from official source (AAI NOTAM office / pilotbriefing)". If an API is later used, show issue time, validity, and "retrieved at".
- Status: FIXED (2026-10-10, removed generated airport NOTAMs and the fake active-count tab; the panel instructs users to obtain current NOTAMs from the official AAI source and briefing. Typecheck/build pass.)

## AB-04 — P0-SAFETY — TAF is a static invented forecast stamped with today's date
- Section "TAF (Terminal Aerodrome Forecast)" prints `TAF <icao> DD1130Z DD12/0118 30005KT 9999 FEW030 SCT100 FMDD1600 32008KT 6000 HZ …` using `new Date()` for DD. Caption (8 px): "Calculated standard terminal forecast window derived from active regional air masses" - nothing is calculated; it is the same text for every airport/season (also during monsoon / thunderstorms). It always forecasts good weather. Tab is named "METAR & TAF Weather".
- Fix: remove, or fetch real TAF (aviationweather.gov `taf` endpoint; validate with curl first - many Indian stations have none) and say "No TAF issued" when none.
- Status: FIXED (2026-10-10, removed the static fabricated TAF and renamed the tab to METAR Weather; no forecast is presented as issued. Typecheck/build pass.)

## AB-05 — P0-SAFETY — Missing/failed METAR decoded values default to benign numbers
- When `metarObs` is null: wind `0 KTS`, direction `VRB`, visibility `6.0 MI` (10.0 KM), temperature `32°C`, dew point `22°C`, QNH `29.92 inHg / 1013 hPa`. Raw box shows "No METAR reported" or "METAR temporarily unavailable from server" but the four decoded tiles still display the defaults as if observed. Defaulting QNH to 1013 hPa can lead to a wrong altimeter setting in the pilot's head.
- Also no METAR observation time / age anywhere (a 4-hour-old METAR looks current); `metarRes.raw` may itself be the synthetic text from SRV-01.
- Fix: tiles show "—" / "NO DATA" when absent; show `obsTime` + age with colour; hide decoded grid when `observation` null; never display default numbers.
- Status: FIXED (2026-10-10, NOAA observation fields only, NO DATA for absent values, and observation age shown; `AirportBriefingPanel.tsx`)

## AB-06 — P0-SAFETY — "Flight rules" banner defaults to green VFR with invented ceiling
- `let flightCategory = "VFR"` and green colour is the starting state: shown while loading, on fetch error, and when neither METAR nor model data exist. Fallback branch from model: `ceilFt = ceilingData.cloudLow > 80 ? 800 : 3500` (only two possible invented ceilings; 3500 can never trigger the `<3000` MVFR test, so MVFR only via visibility), `visMi = ceilingData.visibility/1609.34` (model vis; Open-Meteo caps ~24 km).
- Text claims: VFR "strictly in force. Beautiful ceiling and visibility conditions." — VFR/IFR is a weather category, not "rules in force", and "beautiful" is not a safe statement. Related to SRV-04 (heuristic category).
- Fix: category = `unknown` (grey) by default; derive only from real METAR; model-based shows "MODEL-ESTIMATE (low confidence)"; remove adjectives.
- Status: FIXED (2026-10-10, grey NO DATA default, only NOAA reported flight category shown; removed model-derived category and reassuring copy; `AirportBriefingPanel.tsx`)

## AB-07 — P0-SAFETY — Runway length / width / surface hard-coded for every runway
- Info tab: "Standard Length: 11,800 FT", "Strip Width: 150 FT", "Asphalt / Concrete" printed for each runway of every airport (including short 3,000-ft strips and helipad fields). Takeoff/landing-distance assessments could use these.
- Fix: remove; only show fields that exist in data (`lengthFt`, `widthFt`, `surface`) with source.
- Status: FIXED (2026-10-10, removed hard-coded runway length, width, and surface claims; only the listed runway identifiers/headings remain. Typecheck/build pass.)

## AB-08 — P1-SAFETY — Runway "Aeronautical Airport Diagram" is a compass star, not the airport layout
- All runways are drawn through the same centre point; parallel runways (09L/27R + 09R/27L) overlap into one strip; offset, length, intersections, taxiways missing. Headings are runway number x 10 (magnetic) drawn against "N" up (true north) with no variation. Title "Aeronautical Airport Diagram" suggests a chart. Runway label placed from `parseInt(parts[0])` (NaN for "H1"). Centre dot `animate-pulse`.
- Fix: rename "Runway orientation (schematic)"; or render real runway threshold coordinates from airport data; handle L/R/C suffix and helipads.
- Status: OPEN

## AB-09 — P1 — Source claims in UI are false/misleading
- Subtitle: "Live meteorological observations, Nav Aids, Communication frequencies, and Airport diagrams". Loading text: "Contacting NOAA meteorological servers..." (data may be Open-Meteo model, or synthetic - SRV-01). Static `refData` (elevation, runways, terminals) has no source/AIRAC date; elevation precision unknown.
- Fix: footer "Data: <source>, cycle <AIRAC>, retrieved <time>" per tab; add "Reference only - not for navigation".
- Status: OPEN

## AB-10 — P1 — Android UX: full-screen overlay with desktop assumptions
- `fixed inset-0 w-screen h-screen` (100vh issue with Android WebView bars/keyboard; no safe-area padding); button text "Close Briefing [Esc]" but no keydown handler exists (Esc does nothing; keyboard hint irrelevant on tablet); no Android hardware-back handling (back may exit app or leave route instead of closing panel; Capacitor `App.addListener('backButton')` not wired); tab buttons ~32 px high; text 8.5-10.5 px; `select-none` on root + `select-all` on content; `animate-in fade-in` + `animate-pulse`/`animate-ping` everywhere. Grid `lg:grid-cols-[280px_1fr]` stacks on phone -> 3 screens of scrolling before the METAR.
- Fix: bottom-sheet/stack with sticky tab bar, METAR tab first and default, 48 dp targets, back-button handler, `100dvh` + safe-area.
- Status: OPEN

## AB-11 — P1 — Clipboard: unhandled rejection and false "COPIED"
- `navigator.clipboard.writeText(metarRaw)` not awaited/caught; on insecure origin (CFG-02 http://LAN-IP) `navigator.clipboard` is `undefined` -> TypeError; "COPIED" state set regardless of success. Copying the placeholder strings ("No METAR reported") is allowed.
- Fix: use `@capacitor/clipboard` or try/catch, only show success on resolve, disable button when no real METAR.
- Status: OPEN

## AB-12 — P2 — Units/format ignore settings
- Only elevation honours `units.height`. Wind KTS, visibility MI (aviation India: km/m), QNH inHg + hPa fixed; coordinates string hard-codes "°N, °E". Temperature rounded to whole degrees (dew point spread matters; 1 decimal helps).
- Status: OPEN

## AB-13 — P2 — Data loading robustness
- `useEffect` deps `[icao, refData.lat, refData.lon]` (fetch fns excluded; fine) but: on error only `metarRaw` is replaced, previous airport's `metarObs`/`ceilingData` stay and display under the new ICAO (stale cross-airport data); no AbortController; `Promise.all` - a failing `getCeiling` discards a good METAR; `any` types for `metarObs`/`ceilingData` (`metarObs.flightRules`, `visibility` unit assumed statute miles - verify in `getMetar`).
- Fix: reset state at effect start, `Promise.allSettled`, typed responses.
- Status: OPEN

## AB-14 — P3 — Dead/ misleading code
- Function named `generateMockNotams` and comments "realistic aviation frequencies" show these were placeholders left in production. Unused imports (`ChevronRight`, `Map`), unused params `name`, `idx`. Duplicate tab button markup x4. `bg-cyan-450` / `stroke-slate-650` are not Tailwind classes (no effect).
- Status: OPEN

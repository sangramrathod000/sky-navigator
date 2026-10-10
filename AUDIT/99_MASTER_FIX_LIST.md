# 99 - MASTER PRIORITISED FIX LIST

Built 2026-10-10 from all 24 audit files (287 findings: 40 P0-SAFETY, 11 P0, 21 P1-SAFETY, 109 P1, 75 P2, 26 P3). Source of truth for each finding = its module file; this list only orders them.
Note: ID `FPS-xx` = FlightPlanPanel (08d2*). The 08b param-strip findings that were also numbered FPS-01..07 are renamed `PS-01..07` here. Mark items FIXED in the module file, then tick here.

## HOW TO WORK THIS LIST
Order = Wave 0 -> Wave 5. One finding at a time, verify (curl APIs first), mark FIXED in the module file. Fixing a ROOT cause closes the items listed under it.

## WAVE 0 - Root causes that make everything else pointless (do first, small)
1. **CFG-01 / CFG-02 / AND-02 (architecture)**: APK loads from dev laptop IP over HTTP; SSR + `createServerFn` cannot be bundled. DECIDE: A) SPA + client fetch (offline-capable, recommended) or B) deploy server over HTTPS. Blocks: PWA-01/02/03, SHELL-01/04, SRVB-01/02, CORE-01 (insecure origin), STO-02.
2. **AND-01** add location permissions + `@capacitor/geolocation` (CFG-03) - GPS currently cannot work. Blocks HUD-02, STO-01/03, WA-09.
3. **CORE-01** replace `crypto.randomUUID()` (crashes add-waypoint).
4. **FPS-17** clearing a numeric aircraft field crashes the panel permanently (persisted).
5. **SRV-05 / SRVB-05 pattern**: stop `?? 0`. Introduce one shared `Missing`/`null` type that renders as "NO DATA" - this single change closes most "missing = calm/VFR/0" findings below.
6. **Create a shared `<DataBadge>`** (source, observed/model/simulated, age) - closes all "labelled LIVE" findings.

## WAVE 1 - P0-SAFETY (app can show invented / all-clear data)
Sub-order: (a) delete fabricated data -> (b) missing data = NO DATA -> (c) label model/simulated data -> (d) wrong math.


### 1a FABRICATED data - remove or replace with real source / 'NOT AVAILABLE'
- [x] **SRV-01** (05) getMetar FABRICATES a METAR (three fallback layers, two of them invented)
- [x] **MAP-01** (07) FAKE NOTAMs and FAKE warnings are generated and shown as "Active NOTAMs" / "Active Warnings"
- [x] **AB-01** (08c1) Radio frequencies are GENERATED from the ICAO letters, not looked up
- [x] **AB-02** (08c1) ILS idents and frequencies are generated; "ILS" shown for every runway
- [x] **AB-03** (08c1) NOTAMs are hard-coded fakes; header says "Active NOTAMs" with count badge
- [x] **AB-04** (08c1) TAF is a static invented forecast stamped with today's date
- [x] **AB-07** (08c1) Runway length / width / surface hard-coded for every runway
- [x] **WA-21** (08d3c) "Cache Now" writes a FAKE METAR and FAKE NOTAMs for every airport
- [x] **IFW-01** (08b) "Est. Cloud Base" and "CB Base/Tops" are INVENTED numbers (copy-pasted in 2 files)
- [x] **APP-01** (08d1) Fake "EGPWS Terrain Scanner": terrain is the constant 2,400 ft
- [x] **APP-04** (08d1) Performance numbers are invented or mislabelled

### 1b MISSING data shown as benign values
- [x] **SRV-02** (05) getSigmets likely never returns Indian SIGMETs, and failure is indistinguishable from "none ...
- [x] **SRV-03** (05) Terrain lookup failure = 0 ft terrain = "plenty of clearance"
- [x] **SRV-04** (05) Airport VFR/IFR category is a heuristic from model cloud cover, shown as "status"
- [x] **SRV-05** (05) Missing/failed data silently becomes 0 (?? 0) across all functions
- [x] **MAP-02** (07) Missing data is drawn as GREEN "VFR" airports and "Calm" ports
- [x] **AB-05** (08c1) Missing/failed METAR decoded values default to benign numbers
- [x] **AB-06** (08c1) "Flight rules" banner defaults to green VFR with invented ceiling
- [x] **WA-01** (08d3a) OFFLINE MODE INVENTS WEATHER: every cached airport is "VFR, 8 kt from 090, 10 km, ceiling 10...
- [x] **WA-23** (08d3c) Offline round-trip hacks turn data into wrong labels (refines WA-01)
- [x] **WA-22** (08d3c) Cache "success" is reported even when fetches failed; "corridor" is only waypoint points
- [x] **WA-04** (08d3a) Failed fetches are silent and stale data from the PREVIOUS point/mode stays on screen
- [x] **WA-05** (08d3a) Planning winds: failure/race leaves legs at calm; in-flight winds are applied to the WRONG legs
- [x] **FPS-02** (08d2a) cbRisk() is a made-up rule and returns "Low CB" (green) when data is missing
- [x] **FPS-03** (08d2a) Missing wind/temperature shown/applied as 0 kt and 15 C
- [x] **FPS-23** (08d2d) Missing wind = calm wind; computed ETE/fuel/crosswind presented as if checked
- [x] **FPS-01** (08d2a) Marker weather snapshot uses the WRONG hour (midnight, not "now")
- [x] **WA-15** (08d3b) Nearest-airport card: "airport weather" for a point up to ~30 km away; category colour is th...

### 1c SIMULATED / model data presented as real
- [x] **HUD-01** (08a) "Live Flight HUD" is a SIMULATION but looks and is named like live data
- [x] **HUD-02** (08a) Actual GPS HUD: no GPS-loss / stale-fix / accuracy handling; uses network-location mode
- [x] **APP-02** (08d1) "Connect Mobile Sensors" turns the phone into an unlabelled attitude/heading display
- [x] **APP-03** (08d1) Fuel gauge, endurance and "DIVERT IMMEDIATELY" are simulated (12x burn) and also run in sens...
- [x] **WLP-01** (08c2) Satellite/"CB hazard" layers presented as LIVE; CB highlight is not an analysis
- [x] **STO-01** (09) getCurrentPositionReliable can return a position up to 10 minutes old (and low accuracy) as ...

### 1d WRONG logic / math / labels
- [x] **DT-01** (08b) Direct-To ETE uses WIND speed as aircraft speed
- [x] **FPS-06** (08d2d) Aircraft edits NEVER reach the plan engine (verified; was P1) - see also APP-05, FPS-11, WA-24
- [x] **FPS-24** (08d2d) "Fuel required ... / capacity ✓" reads as "fuel OK" but is only a tank-fit test
- [x] **WA-03** (08d3a) Offline point weather comes from a place up to ~100 km away and is shown as the selected point
- [x] **WA-14** (08d3b) Mixed units in the Aviation sidebar (ft / m / km / mi on one card)

### 1e other P0-SAFETY (not yet grouped)
- [x] **PWA-01** (03) Service worker may serve STALE weather silently; its API exclusion list likely does not matc...

## WAVE 2 - other P0 (crash / data loss / security)
- [x] **SHELL-01** (04) API keys are sent from localStorage to the server on every request, over a cleartext URL in ...
- [x] **SRV-06** (05) Fabricated navigation waypoints / VOR coordinates in config.ts
- [x] **SRVB-01** (05b) User API keys are placed in GET query strings (URLs)
- [x] **WA-02** (08d3a) Reconnect effect deletes the offline cache (data loss) and claims it was "synchronized"
- [x] **STO-05** (09) API keys/tokens in plain localStorage, no error handling, hydration mismatch (clarifies SHEL...
(Already in Wave 0: CFG-01, CFG-02, AND-01, AND-02, CORE-01, FPS-17)

## WAVE 3 - P1-SAFETY
- [x] **HUD-03** (08a) "HDG" shows GPS TRACK (course over ground, TRUE) not heading
- [x] **HUD-04** (08a) Altitude on the HUD is GPS ellipsoid height in feet, unlabeled, no baro
- [ ] **IFW-02** (08b) Model data labelled "LIVE" and no data age shown
- [ ] **DT-02** (08b) Missing stability data hidden or treated as zero; terrain label ambiguous
- [ ] **PS-01** (08b) Next waypoint = NEAREST waypoint (third copy of the same wrong logic) and destination distan...
- [ ] **PS-02** (08b) Wind components use winds.altitudes[0] (not cruise level, not the aircraft's altitude) and b...
- [ ] **AB-08** (08c1) Runway "Aeronautical Airport Diagram" is a compass star, not the airport layout
- [ ] **WLP-02** (08c2) No data age / coverage on radar & satellite, "free RainViewer" radar has weak/no coverage ov...
- [ ] **ATT-01** (08c2) Approach plates/photos have no currency (date/AIRAC) and can be stale unnoticed
- [ ] **WKT-01** (08c3) Heart rate is SIMULATED and displayed as a real "Cardio Pulse" with zones
- [ ] **APP-05** (08d1) Aircraft profile edited here is not saved and (probably) not used by flight planning
- [ ] **FPS-04** (08d2a) Proximity list drops real helipads (key collision)
- [ ] **FPS-11** (08d2b) Edited built-in aircraft values are lost on reload; silent fallback to the first aircraft
- [ ] **FPS-19** (08d2c) Attachments (plates/photos) are keyed by IDENT, and every helipad is "HLP"
- [ ] **FPS-20** (08d2c) "Route origin" shown with a green check even for approximate network location
- [ ] **FPS-25** (08d2d) "Reset to auto" does not reset the plan; applied manual winds are still labelled "Auto"
- [ ] **WA-06** (08d3a) Leaving Aviation mode silently ends the flight
- [ ] **WA-17** (08d3b) One stray map tap re-routes the flight
- [ ] **WA-24** (08d3c) Three different aircraft sources inside one flight
- [ ] **WA-25** (08d3c) Flight state lives only in React state
- [ ] **UX-01** (10) A saved panel position can park a panel permanently off-screen

## WAVE 4 - P1 (broken feature / serious Android issue)

### 01
- [ ] **CFG-03** (01) No Capacitor native plugins installed (geolocation, network, storage, filesystem, status bar...
- [ ] **CFG-04** (01) @capacitor/cli listed under dependencies (should be devDependencies)
- [ ] **CFG-05** (01) No Android-related npm scripts

### 02
- [ ] **AND-03** (02) allowBackup="true" leaks app data (incl. any stored API keys)
- [ ] **AND-04** (02) Release build is unminified, unsigned, version fixed at 1
- [ ] **AND-05** (02) App theme is a LIGHT theme with an action bar for a dark cockpit app
- [ ] **AND-06** (02) No edge-to-edge / safe-area handling for Android 15/16 (targetSdk 36)
- [ ] **AND-07** (02) Screen can sleep during flight HUD; no keep-awake, no orientation policy

### 03
- [ ] **PWA-02** (03) Cached HTML + hashed JS: after any deploy/rebuild the app can white-screen
- [ ] **PWA-03** (03) Offline fallback returns undefined for non-HTML requests → TypeError
- [ ] **PWA-04** (03) Third-party map tiles and weather APIs are never cached (no real offline mode)

### 04
- [ ] **SHELL-02** (04) Root error boundary only; one crashing component blanks the whole app
- [ ] **SHELL-03** (04) Google Fonts loaded from the internet at startup (render-blocking)
- [ ] **SHELL-04** (04) Service worker registered unconditionally (dev, Capacitor, everywhere)
- [ ] **SHELL-05** (04) Mode routes (/aviation, /ground, /marine) each mount a fresh WeatherApp
- [ ] **SHELL-06** (04) useIsMobile breakpoint logic is wrong for phones in landscape and for tablets
- [ ] **SHELL-07** (04) useMeasurementUnits hydration mismatch + impure state updater
- [ ] **SHELL-14** (04) Touch targets and text sizes far below Android guidelines (systemic)

### 04b
- [ ] **CSS-01** (04b) No safe-area, overscroll, tap-highlight or touch-action rules (web layer is desktop-style)
- [ ] **CSS-02** (04b) 100% / viewport height strategy not WebView-safe
- [ ] **CSS-03** (04b) Map tooltips designed for mouse hover (unusable on touch)
- [ ] **CSS-04** (04b) Zoom controls and map UI far below touch size
- [ ] **CSS-05** (04b) Expensive effects that will drain battery / cause jank on Android

### 05
- [ ] **SRV-07** (05) No timeouts, retries, caching or rate-limit handling on any fetch
- [ ] **SRV-08** (05) Winds at pressure levels BELOW the ground at high-elevation helipads/airports
- [ ] **SRV-09** (05) getRouteWinds: silent altitude fallback, "now" winds, no error handling
- [ ] **SRV-10** (05) Mixed wind units in WindsAloft
- [ ] **SRV-11** (05) Hourly times from Open-Meteo are GMT without a Z → will be parsed as device-local time
- [ ] **SRV-12** (05) Provider keys and "Preferred Aviation Data Provider" setting appear to be dead features

### 05b
- [ ] **SRVB-02** (05b) SSRF + key exfiltration through imdApiBaseUrl
- [ ] **SRVB-03** (05b) IMD alert severity is classified by naive substring matching ("red" matches "scattered")
- [ ] **SRVB-04** (05b) getCyclones / getGroundAlerts: everything "severe", no age filter, outage looks like "no war...
- [x] **SRVB-05** (05b) Ports/waves over land or failed calls become 0 m waves ("calm")
- [ ] **SRVB-06** (05b) getOverlayGrid down-sampling destroys grid regularity (holes in wind/overlay layers)

### 06
- [ ] **CORE-02** (06) Magnetic variation model is wrong (longitude-only linear formula)
- [ ] **CORE-03** (06) Wind effect can be silently absent, stale, or clamped
- [ ] **CORE-04** (06) Cruise altitude is limited to 7 fixed levels (max 10,000 ft) — wrong for Himalayan helicopte...
- [ ] **CORE-05** (06) Aircraft catalogue has only 2 types and a too-simple performance model for helicopters
- [ ] **CORE-06** (06) useFlightPlan() is a per-component hook, not a shared store; load/save races and no validation
- [ ] **CORE-07** (06) "Remaining route" picks the NEAREST waypoint, not the NEXT one
- [ ] **CORE-08** (06) pm25ToAqi: gaps between breakpoints return AQI 0 ("Good") ; US scale used for an India app

### 07
- [ ] **MAP-03** (07) Airport details only via DOUBLE-CLICK, in a 325 px permanent tooltip with 9-10 px text (unus...
- [ ] **MAP-04** (07) "Imagery date" and live-ness of satellite layers are misleading
- [ ] **MAP-05** (07) Google map tiles via unofficial mt{s}.google.com/vt URL (ToS violation) and the "API key" is...
- [ ] **MAP-06** (07) Basemap providers/terms and Android Referer problem
- [ ] **MAP-07** (07) Zoom/bounds unsuitable for helicopter/ship operations
- [ ] **MAP-08** (07) Icons and polylines are rebuilt on every render (performance on tablets)
- [ ] **MAP-09** (07) RainViewer: refetch storm risk, no timestamp, coverage over India not stated
- [ ] **MAP-10** (07) MapLibre integration may access the inner map before it exists

### 08a
- [ ] **HUD-05** (08a) "Next waypoint" is the NEAREST waypoint, not the next one in sequence (matches CORE-07)
- [ ] **HUD-06** (08a) Destructive controls are tiny, adjacent and unconfirmed (END FLIGHT, Drop next WP, clear plan)
- [ ] **HUD-07** (08a) HUD is a fixed 340 px side panel; text 10-11 px; designed for desktop split view
- [ ] **HUD-08** (08a) Position callback pattern causes marker flicker and 2 parent renders per fix
- [ ] **HUD-09** (08a) Simulator loop: nested setState inside updater functions, 60 Hz React state, position jump a...
- [ ] **HUD-10** (08a) Aircraft selection read from localStorage on every render with 3 more storage keys
- [ ] **HUD-11** (08a) ProximityAlerts overlay: 300 px cards, 20 nm for everything, no audio/haptics, dependent on ...
- [ ] **HUD-12** (08a) Client sends provider keys to getMetar, server ignores them; secrets in GET URL; type-check ...

### 08b
- [ ] **IFW-03** (08b) Cruise-altitude wind lookup requires an exact level match
- [ ] **PS-03** (08b) "HDG" cell is GPS track (confirms HUD-03); heading format not aviation standard
- [ ] **PS-04** (08b) VS is derived from noisy GPS altitude with a 0.6 s sample window, then coloured as real inst...
- [ ] **PS-05** (08b) Layout: wraps to many rows on phones, covers map, ignores safe-area / gesture bar
- [ ] **DT-03** (08b) Direct-To popup positioned at tap pixel; not clamped; tiny controls

### 08c1
- [ ] **AB-09** (08c1) Source claims in UI are false/misleading
- [ ] **AB-10** (08c1) Android UX: full-screen overlay with desktop assumptions
- [ ] **AB-11** (08c1) Clipboard: unhandled rejection and false "COPIED"

### 08c2
- [ ] **WLP-03** (08c2) API key entry modal: not mobile friendly, wrong input attributes, no validation
- [ ] **WLP-04** (08c2) Touch ergonomics and invalid DOM nesting
- [ ] **ATT-02** (08c2) PDF viewing via <iframe src=dataUrl> will not work in Android WebView
- [ ] **ATT-03** (08c2) Viewer has no touch gestures (mouse-only pan/zoom), no back-button handling
- [ ] **ATT-04** (08c2) Compact mode: attachment list can never be opened
- [ ] **ATT-05** (08c2) Storage limits make real charts unusable (cross-ref STO)

### 08c3
- [ ] **WKT-02** (08c3) Pace is always wrong (stale closure) and state updates nested in updaters
- [ ] **WKT-03** (08c3) Elapsed time counts interval ticks, not wall-clock; stops/drifts when the app is backgrounded
- [ ] **WKT-04** (08c3) Web Bluetooth does not exist in Android WebView (Capacitor)

### 08d1
- [ ] **APP-06** (08d1) Number-input unit conversion bugs corrupt values
- [ ] **APP-07** (08d1) Performance/battery: 10 Hz state updates and interval thrash
- [ ] **APP-08** (08d1) Android/touch usability and robustness

### 08d2a
- [ ] **FPS-05** (08d2a) toParams() fabricates performance values for every built-in aircraft
- [ ] **FPS-07** (08d2a) localStorage: unguarded writes, unvalidated reads, hydration mismatch
- [ ] **FPS-08** (08d2a) Elevation lookup for markers is unreliable and unlabelled

### 08d2b
- [ ] **FPS-12** (08d2b) No validation of aircraft numbers; decimals cannot be typed
- [ ] **FPS-13** (08d2b) "Auto-Calculated" range/endurance/fuel weight are wrong or misleading
- [ ] **FPS-14** (08d2b) Modals not usable on phones (fixed width, tiny targets, no dismiss)

### 08d2c
- [ ] **FPS-18** (08d2c) Coordinate inputs: decimals/negatives cannot be typed; 0 treated as empty
- [ ] **FPS-21** (08d2c) Destructive actions with no confirm / tiny targets; panel fixed 340 px

### 08d2d
- [ ] **FPS-26** (08d2d) CB tile mislabels temperature as "ISA"
- [ ] **FPS-27** (08d2d) "Near Aircraft" / corridor lists look like a diversion aid but are a static, unverified list
- [ ] **FPS-28** (08d2d) "Start Actual Flight" has no readiness checks, no disclaimer

### 08d3a
- [ ] **WA-07** (08d3a) "Live weather at aircraft position" is surface model data, silently stale, silently failing
- [ ] **WA-08** (08d3a) Alert banner logic
- [ ] **WA-09** (08d3a) GPS handling accepts approximate network location as an origin
- [ ] **WA-10** (08d3a) Direct To creates ambiguous idents and replaces the plan without asking
- [ ] **WA-11** (08d3a) "Active leg" chosen by nearest leg START point

### 08d3b
- [ ] **WA-16** (08d3b) "Next 12 Hours" forecast: time base, timezone and thresholds unverified
- [ ] **WA-18** (08d3b) IMD alerts shown without issue time/validity/area; list capped at 5 titles

### 08d3c
- [ ] **WA-26** (08d3c) Critical in-flight functions hidden behind a 3-dot menu; simulator reachable as "Parameters"

### 09
- [ ] **STO-02** (09) IP-geolocation fallback calls third-party services (ipwho.is, ipapi.co) from a military user...
- [ ] **STO-03** (09) Position watch settings, dropped GPS fields, wrong altitude datum, no native permission flow
- [ ] **STO-04** (09) Offline route cache: single localStorage blob, no age policy, unsafe helpers, unreliable onl...
- [ ] **STO-06** (09) Attachments (approach plates/PDF/photos) stored as base64 in localStorage
- [ ] **STO-07** (09) useMapPreferences: impure updater with event dispatch, unguarded writes, hydration mismatch
- [ ] **STO-08** (09) Everything persistent lives in localStorage under 5+ naming schemes; no backup/export; can b...

### 10
- [ ] **UX-02** (10) Fixed pixel height with overflow-hidden clips content (no scroll)
- [ ] **UX-03** (10) Handles are too small for touch; dragging is only from a 12 px strip
- [ ] **UX-05** (10) Touch-target sizes and type scale are below Android guidance across the app
- [ ] **UX-06** (10) Breakpoint logic treats a phone in landscape as a desktop
- [ ] **UX-07** (10) Too many overlapping floating layers during flight, no collision management
- [ ] **UX-08** (10) Hand-rolled modals bypass the shadcn Dialog/Sheet/Drawer (no focus, Esc, back button, keyboa...
- [ ] **UX-09** (10) A unit system exists but the panels do not use it

## WAVE 5 - P2 and P3 (IDs only; titles in module files)

P2 -> CFG: 06, 07, 08, 09, 10, 11; AND: 08, 09, 10; PWA: 05, 06, 07; SHELL: 08, 09, 10, 11, 12, 13, 15; CSS: 06, 07, 08; SRV: 13, 14, 15, 16, 17, 18; SRVB: 07, 08, 09, 10, 11, 12; CORE: 09, 10, 12; MAP: 11, 12, 13, 14, 15; HUD: 13, 14; DT: 04; IFW: 04; PS: 06; AB: 12, 13; WLP: 05, 06; ATT: 06, 07; WKT: 05, 06, 07, 08, 09; APP: 09; FPS: 09, 10, 15, 22, 29, 30; WA: 12, 13, 19, 20, 27; STO: 09; UX: 04, 10, 11, 12

P3 -> CFG: 12, 13; AND: 11, 12; PWA: 08; SHELL: 16, 17, 18, 19; CSS: 09, 10; SRV: 19; SRVB: 13, 14; CORE: 11; MAP: 16; HUD: 15; PS: 07; AB: 14; ATT: 08; WKT: 10; APP: 10; FPS: 16, 31; WA: 28; UX: 13

## THEMES (fix once, close many)
- Nearest-vs-NEXT waypoint (one shared `getActiveLeg()`): CORE-07, HUD-05, PS-01, WA-11, WA-17.
- Heading/track/altitude datum labels: HUD-03, HUD-04, PS-03, STO-03.
- Unit system not used: UX-09, WA-14, DT-04, AB-12, SRVB-08, SHELL-17, CORE-09.
- Touch targets / safe-area / landscape / modals: UX-01..08, SHELL-06/14/15, CSS-01..04, AND-05/06, HUD-07, AB-10, WKT-09, FPS-14/21, WLP-03/04.
- Storage (localStorage -> Capacitor Preferences/Filesystem, validated reads, try/catch): STO-04..08, FPS-07, ATT-05/06, CORE-10.
- Aircraft source of truth (single store): CORE-05/06, APP-05, FPS-05/06/11/12/13, WA-24.
- Hard-coded static aviation data needs a real source or removal: SRV-06, SRV-18, MAP-14, AB-01/02/07.
- Supply-chain/legal: MAP-05 (Google tiles ToS), MAP-06, WLP-06, SRVB-10.
- Wording: remove imperative commands and 'EGPWS/LIVE/Active' names from a non-certified app (APP-09, HUD-01, FPS-28) + add a disclaimer.

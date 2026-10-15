# AGENT HANDOFF PROMPT — SKY NAVIGATOR FIX PHASE

(Owner: paste this whole file, or just say: "Read D:\Sky Navigator\sky-navigator\AUDIT\AGENT_HANDOFF_PROMPT.md and continue the fixes.")

## 0. WHO / WHAT
You are continuing work on **Sky Navigator**, an Android flight-weather / flight-planning app for helicopter and flight crews (Indian use: Himalayan ops, military users). It is a TanStack Start + React 19 + TS + Vite 7 + Tailwind 4 + shadcn app wrapped with Capacitor 8 (Android, package com.skynavigator.app).
- Project root: `D:\Sky Navigator\sky-navigator`
- Audit folder: `D:\Sky Navigator\sky-navigator\AUDIT` (287 findings across 24 files, all audited; nothing fixed before this phase)
- You have a Filesystem tool on the owner's computer (allowed dirs: `D:\Sky Navigator`, plus others). Use `list_allowed_directories` once first. Read small files with read_text_file; for big files use copy_file_user_to_claude then bash (grep/sed) on Claude's side. Edit files with edit_file / write_file.
- Owner is on a usage-limited plan: **do not waste tokens.** Do not re-read files you already read this session, do not re-explain the audit back to the owner, keep replies short.

## 1. OWNER DECISIONS (final, do not ask again)
1. **Architecture = CLIENT-SIDE SPA.** No server. Remove dependence on TanStack `createServerFn` (`*.functions.ts`) and on `capacitor.config.ts` `server.url`. All upstream calls (Open-Meteo, NOAA aviationweather.gov, IMD RSS, Open-Elevation, Nominatim, RainViewer, NASA GIBS) are made from the client; use `CapacitorHttp` (or `@capacitor/core` http plugin enabled in config) for any API that blocks CORS. The build must output a real `index.html` into `webDir` (`dist/client` or change webDir) so `npx cap sync android` bundles it and the app works with no laptop/no server.
2. Safety first: **the app must never show invented, default, or "all clear" data.** Missing data = visible "NO DATA". Model/simulated data must be labelled as such with age.
3. Brand: UI header says "Trilok" in places; same product. Do not rename anything unless asked.

## 2. HOW THE AUDIT FOLDER WORKS
- `00_INDEX_AND_STATUS.md` = status + log. Read it first (7 KB).
- Module files `01_..` to `10_..` contain findings: `## ID — SEVERITY — title`, then File / Problem / Fix / Status.
- IDs: CFG, AND, PWA, SHELL, CSS, SRV, SRVB, CORE, MAP, HUD, IFW, DT, PS (param strip, 08b; was FPS-01..07 in that file), AB, WLP, ATT, WKT, APP, FPS (FlightPlanPanel, 08d2*), WA (WeatherApp), STO, UX.
- Severity: P0-SAFETY (can show invented/all-clear data) > P0 (crash/data loss/security) > P1-SAFETY > P1 > P2 > P3.
- `99_MASTER_FIX_LIST.md` (if present in AUDIT) = ordered waves. If it is missing, use the wave order in section 4 below and rebuild a list with: grep '^## ' on the module files.
- Find a finding fast: copy the module file to Claude's side and `grep -n -A12 '^## SRV-01' file`; do not read whole files.

## 3. WORKING RULES (strict)
1. One finding at a time. Read only the code the finding names. Fix it. Verify (see 6). Then immediately:
   a. In the module file change `Status: OPEN` to `Status: FIXED (YYYY-MM-DD, what changed, files)`. Never delete findings. Keep IDs.
   b. Append one line to the LOG in `00_INDEX_AND_STATUS.md` and to `AUDIT/FIX_LOG.md` (create if missing): `date | ID | files changed | verified how`.
   Write these BEFORE starting the next finding, so progress is never only in your head if tokens run out.
2. **Validate before coding** (owner's philosophy): for every external API, call it with curl/fetch first and look at the real response shape (note: Claude's bash may have no internet; if so, ask the owner to run the curl and paste the output, or write a tiny node script for them to run). Do not guess response formats.
3. Prefer root-cause fixes that close many findings (section 4 Wave 0). When a fix closes other IDs, mark them all FIXED with "closed by <ID>".
4. Do not invent data to replace invented data. If no real source exists: remove the feature or show "NOT AVAILABLE (no data source)".
5. Do not refactor unrelated code. Keep diffs small. Keep the dark cockpit look.
6. Never put API keys in URLs; never log keys. Keys stay on device only.
7. If a change needs a package, say which, add it to package.json, and tell the owner to run `npm install` (you cannot run it on their PC). Same for `npx cap sync android` and Android Studio builds: give the owner the exact commands.
8. If unsure about an owner-level decision, ask ONE short question, otherwise decide and note it in FIX_LOG.md.
9. Tell the owner at the end of each work block: what is FIXED, what to run/test, what is next (max 10 lines).

## 4. FIX ORDER
### Wave 0 — root causes (do first, in this order)
1. **CFG-01/CFG-02/AND-02 (client-side architecture).** (a) Remove `server` block (url/cleartext) from `capacitor.config.ts` (keep a dev-only variant behind env var). (b) Convert TanStack Start to SPA output (enable SPA mode / prerender shell so `index.html` exists in `webDir`; check vite.config.ts, remove Cloudflare/Nitro server target for the Android build; keep `server.ts/start.ts/error-capture.ts` out of the SPA build). (c) Move every `*.functions.ts` body (aviation, ground, marine, geo, grid) into client modules (e.g. `src/lib/api/*.ts`) with plain `fetch` + 10 s `AbortController` timeout; keep the same function signatures so components change minimally; replace `createServerFn` usages/imports. (d) Set `android:usesCleartextTraffic="false"` and `allowBackup="false"` (AND-02/AND-03). (e) Service worker: register only on plain web, not inside Capacitor (SHELL-04/PWA-07); never cache API responses (PWA-01).
2. **AND-01 + CFG-03**: add `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` to AndroidManifest; add `@capacitor/geolocation`, `@capacitor/network`, `@capacitor/preferences`, `@capacitor/app`, `@capacitor-community/keep-awake`, `@capacitor/status-bar`; add npm scripts (CFG-05).
3. **CORE-01**: replace `crypto.randomUUID()` with a safe id helper (`src/lib/id.ts`).
4. **FPS-17**: numeric aircraft inputs must tolerate empty string / decimals (FPS-12, FPS-18 same pattern). Also guard persisted bad state so the panel cannot stay crashed.
5. **No-data type (SRV-05/SRVB-05 root)**: stop `?? 0`. Return `null`/`undefined` for missing values and make every renderer show "NO DATA". Do this in the new client API modules first, then in components.
6. **`<DataBadge>` component**: shows source, kind (OBSERVED / MODEL / SIMULATED / CACHED), and age. Use it to fix every "LIVE" mislabel (HUD-01, IFW-02, WLP-01/02, MAP-04, WA-07).
### Wave 1 — P0-SAFETY (a→b→c→d)
a. Delete fabricated data: SRV-01 (fake METAR), SRV-06 (fake navaids), MAP-01/AB-03/WA-21 (fake NOTAMs), AB-01/AB-02 (generated radio freqs/ILS), AB-04 (fake TAF), AB-07 (hard-coded runways), IFW-01 (invented cloud base/CB tops), APP-01 (fake EGPWS terrain 2,400 ft), APP-04.
b. Missing data shown as benign: SRV-02/03/04, MAP-02, AB-05/06, WA-01/23/22/04/05/15, FPS-01/02/03/23 (FlightPlanPanel ones), PWA-01.
c. Simulated shown as real: HUD-01/02, APP-02/03, WLP-01, STO-01.
d. Wrong math/labels: DT-01 (ETE uses wind speed), FPS-06 (aircraft edits never reach plan: build ONE aircraft store, see CORE-05/06, APP-05, FPS-11, WA-24), FPS-24, WA-02, WA-03, WA-14 (mixed units).
### Wave 2 — other P0: SHELL-01/SRVB-01/STO-05 (API keys in URLs/localStorage → header/body only, Capacitor Preferences), and anything P0 left.
### Wave 3 — P1-SAFETY (list: grep `P1-SAFETY` in module files). Shared fixes: one `getActiveLeg()`/NEXT waypoint (CORE-07, HUD-05, PS-01, WA-11, WA-17); label GPS track vs heading and altitude datum (HUD-03/04, PS-03).
### Wave 4 — P1 (touch targets ≥48 dp, safe areas, landscape phone breakpoint, hand-rolled modals → shadcn Dialog/Sheet with back-button, units system used everywhere, storage hardening).
### Wave 5 — P2, P3.

## 5. KNOWN FACTS (verified from files; don't re-derive)
- Stack/versions: Capacitor 8, AGP 8.13, Java 21, minSdk 24, targetSdk 36. Maps: Leaflet + react-leaflet + leaflet-velocity AND maplibre-gl. Two lockfiles (bun + npm); use **npm**.
- `capacitor.config.ts` currently has `server: { url: 'http://10.93.118.177:8080', cleartext: true }` (dev laptop). `webDir: 'dist/client'` has no index.html from the SSR build.
- No Python/FastAPI backend exists in this project. Earlier notes about AIS/INSAT/Glide/P2P do not match the code on disk.
- Aviation data sources: NOAA AWC (METAR/TAF/SIGMET — use `isigmet`, not `airsigmet`, for non-US), Open-Meteo (model winds/clouds; hourly times are GMT without "Z" — SRV-11), Open-Elevation, Nominatim (needs proper identification; 1 req/s), IMD RSS (HTML-ish text, sanitise), RainViewer (limited India coverage).
- FPS-xx = FlightPlanPanel; the param-strip ones are PS-xx.

## 6. VERIFICATION (what "done" means)
- `npx tsc --noEmit` and `npm run build` pass (ask the owner to run if you cannot; paste only errors back).
- For client-API changes: the real response was inspected first and the parser handles empty/failed responses by returning explicit "no data".
- For UI changes: no value displays 0/VFR/Calm/green when the source is null.
- For Android changes: give the owner the exact commands: `npm install`, `npm run build`, `npx cap sync android`, `npx cap run android` (or open in Android Studio) and what to look at on the phone.
- Never claim a fix works on-device unless the owner confirmed.

## 7. WHERE WORK STANDS (update this section at the end of every work block)
- 2026-10-10: STEP 2 dependencies installed; typecheck/build pass; `dist/client/index.html` verified against `webDir` `dist/client`. Required Capacitor packages already declared.
- 2026-10-10: SRV-02/03/04/05/06, MAP-01/02, AB-01/02/03/04/05/06/07, WA-01/03/04/05/14/15/21/22/23, FPS-01/02/03/06/23/24, PWA-01, APP-01/02/03/04, HUD-01/02, WLP-01, SRV-01 comment cleanup, IFW-01, DT-01, STO-01, and SRVB-05 fixed. Offline aviation observations remain unavailable when not cached. DataBadge added. Latest typecheck/build pass; see `AUDIT/FIX_LOG.md`.
- 2026-10-10: Reconciled 27 master-list checkboxes against finding files already marked FIXED; 43 fixed finding IDs are now reflected in the list. No code changed during reconciliation.
- 2026-10-10: SHELL-01 fixed; the client-only API compatibility layer keeps user keys off the app server and the Settings disclosure reflects direct HTTPS provider requests.
- 2026-10-10: SRVB-01 fixed; Google key uses a header, WAQI URL-token requests were removed, and Google/OWM map tiles requiring URL keys were disabled. No key-bearing query URLs remain in app source. Typecheck/build pass.
- 2026-10-10: STO-05 fixed; keys no longer persist in web localStorage, Android stores them in app-private Preferences, SSR hydration is stable, and storage errors/Clear all are handled. The UI states Preferences is not hardware-backed encrypted storage. Typecheck/build pass.
- 2026-10-10: HUD-03 fixed; GPS course over ground is now labeled TRK (TRUE), not aircraft heading. Typecheck/build pass.
- 2026-10-10: HUD-04 fixed; GPS altitude is labeled WGS84 ellipsoid height, vertical accuracy and selected ft/m units are shown, and the UI warns against treating it as MSL/barometric altitude or for clearance. Typecheck/build pass.
- 2026-10-10: HUD-05 fixed in ActualFlightHUD (new shared hook src/lib/weather/routeProgress.ts: useRouteProgress, forward-only active waypoint). Typecheck NOT yet run for this change. Still to switch to the same hook: LiveFlightHUD, FlightParamStrip (PS-01), CORE-07, WA-11, WA-17.
- 2026-10-15: Map Page Android-first audit and redesign completed (AUDIT/11_MAP_PAGE_AUDIT.md and AUDIT/12_MAP_PAGE_REDESIGN_PLAN.md).
- Root causes and solutions documented for defects S1–S6 and Android requirements A1–A11 (safe areas, predictive back, basemap failover, city declutter, layer registry, and alert sheet).
- Next: execute phases in order from 12_MAP_PAGE_REDESIGN_PLAN.md (starting with Phase 0 prerequisites).
- Progress detail lives in `AUDIT/FIX_LOG.md` and the module files' Status lines.

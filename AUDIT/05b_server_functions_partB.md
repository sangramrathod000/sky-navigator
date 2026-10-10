# 05b — SERVER FUNCTIONS PART B (ground / marine / geo / grid / types)

Audited: 2026-10-10 | Files: ground.functions.ts, marine.functions.ts, geo.functions.ts, grid.functions.ts, types.ts
(Part A = 05_server_functions.md. IDs here are `SRVB-xx`.)

---

## SRVB-01 — P0 (SECURITY) — User API keys are placed in GET query strings (URLs)
- Files: `ground.functions.ts` (`getAqi`, `getGroundAlerts`), `geo.functions.ts` (`geocode`, `reverseGeocode`) — all declared `createServerFn({ method: "GET" })` with `userKeys` (IMD key, WAQI token, Google Maps key) inside `data`.
- Problem: TanStack GET server functions serialise the input into the request URL. Secrets in URLs end up in: server/proxy/CDN access logs, browser/WebView history, and (see PWA-01) the Service Worker Cache Storage because SW caches same-origin GETs. This directly contradicts the Settings page claim "Keys are never logged".
- Fix: Switch these to `method: "POST"` (body) at minimum; best fix = client-side direct provider calls (CFG-02 option A) so keys never reach any server. Rotate any key already used in the current build.
- Status: FIXED (2026-10-10, credential-bearing provider functions use POST semantics; client-only handlers avoid app-server GET serialization; Google geocoding sends its key in `X-Goog-Api-Key`; WAQI's URL-token endpoint is no longer called; Google/OWM map tiles requiring URL keys are disabled. Typecheck/build pass.)

## SRVB-02 — P1 (SECURITY) — SSRF + key exfiltration through `imdApiBaseUrl`
- File: `ground.functions.ts` `fetchImdApi(key, baseUrl)`; schema `z.string().url()`.
- Problem: The server fetches ANY URL a client supplies (including `http://169.254.169.254/…`, `http://localhost:…`, internal hosts, non-https) and sends `Authorization: Bearer <key>` + `X-API-Key` to it. `z.url()` accepts any scheme. On any self-hosted/Node deployment this is a textbook SSRF.
- Fix: Allow only `https:` and a host allow-list (`*.imd.gov.in`); reject private/loopback IP ranges; or remove the override field. Disappears if calls move client-side.
- Status: OPEN

## SRVB-03 — P1 — IMD alert severity is classified by naive substring matching ("red" matches "scattered")
- File: `ground.functions.ts` `getGroundAlerts` RSS branch: `text.includes("red") || text.includes("severe") ? "severe" : text.includes("orange") || text.includes("warning") ? "warning" : "info"` on the lowercased description.
- Problem: "red" is contained in "scattered", "covered", "centred", "hundred", "required", "expected…red"; "warning" is in nearly every bulletin. Result: most alerts show as SEVERE/WARNING, so crews learn to ignore the severity colour (alarm fatigue) — or genuinely severe ones are not distinguishable.
- Fix: Use word-boundary regex `/\bred (alert|warning)\b/i` or, better, parse IMD's colour-code field/category from the feed; unit-test with sample bulletins.
- Status: OPEN

## SRVB-04 — P1 — `getCyclones` / `getGroundAlerts`: everything "severe", no age filter, outage looks like "no warnings"
- `getCyclones` marks every item `severity:"severe"` (even routine "no cyclone in the region" bulletins); no `pubDate` freshness filter (stale bulletins from weeks ago shown as active); any failure returns `[]` (= "all clear"). IMD's `mausam.imd.gov.in` RSS is also frequently slow/blocked for non-Indian server IPs (Cloudflare Workers etc.) — another reason to call from the device.
- Fix: return `{status, fetchedAt, items}`; drop items older than N hours or show age; classify by content; show "ALERT FEED UNAVAILABLE" on error.
- Status: OPEN

## SRVB-05 — P1 — Ports/waves over land or failed calls become `0 m` waves ("calm")
- Files: `marine.functions.ts` `getPorts`, `getWaves`, `getOceanCurrent`; `grid.functions.ts` marine variables.
- Problem: Open-Meteo marine returns `null` for land/harbour/river grid cells (Kolkata, Haldia, Kandla creek ports, inside harbours). Code does `?? 0` → "0.0 m waves, Beaufort from wind" looks like a calm sea. `getPorts`: `windRes.ok ? json : []` then `windList[i]?.current ?? {}` → ALL ports silently show wind 0 when the wind call fails. For naval helicopter operations (deck landing, sea-state limits) wrong "calm" data is dangerous.
- Fix: `null` + "no marine data (land/harbour cell)"; move port sample point offshore or use nearest-valid-cell search; propagate call failure as error state.
- Status: FIXED (2026-10-10, marine fields preserve null, failed port feeds no longer become calm conditions, map and marine cards show NO DATA; `marine.functions.ts`, `types.ts`, `WeatherApp.tsx`, `MapShell.tsx`)

## SRVB-06 — P1 — `getOverlayGrid` down-sampling destroys grid regularity (holes in wind/overlay layers)
- File: `grid.functions.ts`: when `lats.length > 400` it keeps every `stride`-th element of the flattened row-major list.
- Example: bbox India 6–37.5 / 68–97.5 at default resolution 1.5 → 22 × 20 = 440 points → stride 2 → with an even row length (20) the same alternate columns are kept in EVERY row → entire odd columns missing; other resolutions produce moiré patterns. `leaflet-velocity` / interpolation expects a regular lattice → streaks, holes, wrong flow.
- Also: marine overlay land cells `null → 0` (SRVB-05); `bbox` is not validated (latMin<latMax, ranges) → empty arrays → 400 error.
- Fix: choose resolution so that rows×cols ≤ 400 (compute `resolution = max(resolution, sqrt(area/400))`) instead of striding; validate bbox; skip null cells.
- Status: OPEN

## SRVB-07 — P2 — Open-Meteo free-tier quota can be exhausted quickly; no client cache, no 429 handling
- Grid call = up to 400 locations per request; Open-Meteo counts each location (and big requests extra) against the free daily limit (order of 10,000 weighted calls/day, plus per-minute limits) and the free API is for non-commercial use. Aviation airports (23), ground grid (45), ports (15) are refreshed per panel open. A handful of active devices (if all calls go through one server IP) can hit HTTP 429 → whole app shows errors. Server cache is only in-memory per isolate (`Map`, 10 min), lost on every restart/cold start.
- Fix: Client-side direct calls (each device has own quota) + local cache with TTL (15-30 min) + exponential backoff on 429/5xx + show "data age". Consider a paid/self-hosted Open-Meteo for production.
- Status: OPEN

## SRVB-08 — P2 — Unit and type inconsistencies between functions and `types.ts`
- Wind: aviation fns = knots; ground/marine/grid fns = m/s; `WindsAloft` legacy fields m/s but `altitudes` kt (SRV-10). `GroundCurrent` / `CityWeather` types declare plain `number` but handlers return `c.temperature_2m` etc. WITHOUT `?? default`, so values may be `undefined` at runtime (UI shows `NaN`, "undefined°"). `AviationCeiling` is named "ceiling" but contains only cloud-cover percentages (no ceiling height) and `AirportStatus.ceiling` is a heuristic (SRV-04). `UserKeys` type duplicates the zod schemas.
- Fix: One internal unit set (kt, m, hPa, °C) + display conversion; types `number | null`; rename `AviationCeiling` → `AviationCloudCover`; derive `UserKeys` from zod.
- Status: OPEN

## SRVB-09 — P2 — `getTides` is a stub returning empty predictions (dead feature)
- Comment: "Open-Meteo doesn't ship tides; return stub structure for now". UI that calls it shows no tides without saying why.
- Fix: Hide tide UI or show "Tide data not available"; optional later: bundle harmonic constants for key ports / NHO tables.
- Status: OPEN — NEEDS-VERIFY where used (08)

## SRVB-10 — P2 — Geocoding: Nominatim policy and Android client constraints
- Nominatim usage policy: valid identifying User-Agent/Referer, max 1 req/s, NO search-as-you-type. Current code sets UA server-side; once calls move to the device the WebView cannot set `User-Agent` (forbidden header) and typed-ahead queries will get the app blocked. `countrycodes: "in"` blocks searching Sri Lanka/Maldives/Nepal/UAE/Gulf (naval deployments, ferry flights). Google branch returns `(0,0)` when geometry missing ("Null Island" marker). `reverseGeocode` input lat/lon not range-validated. Result limited to 8, no dedupe, no bias to current map view.
- Fix: debounce ≥600 ms + submit-on-enter; use CapacitorHttp for UA; add Photon/OpenAIP/offline airport+city index as primary (fast, offline); make country filter optional.
- Status: OPEN

## SRVB-11 — P2 — IMD RSS descriptions are untrusted HTML/text; XML unbounded
- Alert `title`/`description` come from a third-party feed and may contain markup/entities. If any component renders them with `dangerouslySetInnerHTML` → XSS (and keys in localStorage are readable by that script). `XMLParser.parse` on unbounded response.
- Fix: render as text only (or sanitise with DOMPurify); cap response size/length.
- Status: OPEN — NEEDS-VERIFY in 08 (search for `dangerouslySetInnerHTML`)

## SRVB-12 — P2 — `getAqi` problems
- WAQI `data.aqi` can be a string like "-" for no data; `?? 0` defaults make missing pollutants "0" (looks excellent air quality). Token in URL (SRVB-01). `pm25ToAqi` must be checked against India NAQI vs US EPA breakpoints (see 06 scales.ts) — the app is India-specific and CPCB NAQI uses different breakpoints.
- Status: OPEN

## SRVB-13 — P3 — Time strings from `timezone: "auto"` have no offset
- `getGroundCurrent.time`, daily `sunrise/sunset` are local-time ISO strings without offset (e.g. `2026-10-10T18:12`). Parsing with `new Date()` assumes device time zone — correct only when the device is in the same zone as the location. Sunrise/sunset also needed in UTC for aviation (night definition, VFR night limits).
- Fix: request `timeformat=unixtime` and format with explicit `Intl.DateTimeFormat(timeZone)` and UTC.
- Status: OPEN

## SRVB-14 — P3 — Heavy use of `any`, repeated boilerplate (`Array.isArray(arr) ? arr : [arr]`), duplicated `latLonSchema` and `OPEN_METEO` constants in 4 files
- Fix: shared `lib/weather/http.ts` (fetchJson with timeout/retry/cache) and `lib/weather/schemas.ts`.
- Status: OPEN

## SRVB-15 — INFO — Features listed in project notes are NOT in these functions
- AIS vessel tracking (aisstream.io), INSAT-3DS tiled imagery, obstruction/OpenAIP integration, Glide Advisor, Trilok P2P sync: none appear in `lib/weather/*.functions.ts`. Check `WeatherLayerPanel.tsx`, `MapShell.tsx`, `MapLibreTileLayer.tsx`, `ProximityAlerts.tsx`, `AttachmentManager.tsx` in 07/08 to see which exist; if a different/older project folder holds those, tell the owner (possible wrong folder / older Lovable rebuild).

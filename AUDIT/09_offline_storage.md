# 09 — OFFLINE / STORAGE / GEOLOCATION / ATTACHMENTS / SETTINGS STORE

Audited: 2026-10-10 | Files: lib/geolocation.ts, lib/offline/routeCache.ts, lib/settings/apiKeys.ts, lib/weather/attachments.ts, lib/weather/mapPreferences.ts
(UI consumers — how position / cache / attachments are actually used — still to verify in 08.)

---

## STO-01 — P0-SAFETY — `getCurrentPositionReliable` can return a position up to 10 minutes old (and low accuracy) as "current position"
- File: `geolocation.ts` `GET_PRESETS[0] = { enableHighAccuracy:false, timeout:25000, maximumAge:600000 }` is tried FIRST.
- Problem: The browser/WebView happily returns a cached fix up to 600 s old. A helicopter at 100-130 kt moves 17-22 nm in 10 minutes; nearest-airport, proximity alerts, direct-to start point, "my position" marker would all be wrong with no indication. High accuracy is attempted only after two low-accuracy presets fail. The file header says "desktop-first (Windows laptops)" — this is a desktop-development choice, wrong for aviation.
- Fix: For any aviation use: `enableHighAccuracy:true, maximumAge:0..2000`; return and DISPLAY `timestamp` and `accuracyM`; reject fixes older than ~10 s for navigation features; show "GPS ACCURACY ±X m / FIX AGE Y s" in HUD. Keep the desktop-friendly presets only behind an explicit "approximate location" action for weather-at-my-location.
- Status: FIXED (2026-10-10, current-position requests now use high accuracy with maximumAge 0/2000 ms, reject browser fixes older than 10 s, and include the browser fix timestamp in the returned position. HUD-02 already displays accuracy and fix time. Typecheck/build pass.)

## STO-02 — P1 (OPSEC/PRIVACY) — IP-geolocation fallback calls third-party services (ipwho.is, ipapi.co) from a military user's device
- File: `geolocation.ts` `getApproximateLocationFromNetwork` (enabled by default: `allowNetworkFallback = true`).
- Problem: When GPS fails (no fix in a hangar/indoors/cockpit shield), the app silently sends the device IP to two public commercial services and accepts a ~50 km-accuracy result (`approximate:true`). For serving personnel this is an OPSEC leak (IP, time, location city) and a data-integrity risk if any consumer ignores `approximate`. Also fails when offline (the exact scenario).
- Fix: Default `allowNetworkFallback=false`; remove third-party IP lookups entirely (or require explicit user tap "Use approximate location" with a warning); never allow `approximate` positions into HUD/proximity/route logic (enforce in type: separate `ApproxPosition` type).
- Status: OPEN — NEEDS-VERIFY who passes `allowNetworkFallback`

## STO-03 — P1 — Position watch settings, dropped GPS fields, wrong altitude datum, no native permission flow
- `GEO_WATCH_STANDARD = { enableHighAccuracy:false, maximumAge:5000, timeout:25000 }` ("start with network-friendly settings"): on Android `enableHighAccuracy:false` uses network/Wi-Fi location — unavailable in flight (no cell/Wi-Fi) so tracking dies exactly when needed. Check which constant `LiveFlightHUD/ActualFlightHUD` use (08).
- `positionFromResult` drops `coords.speed`, `coords.heading`, `altitudeAccuracy` and `timestamp`: ground speed / track must be derived by differencing positions (noisy) although the GPS already provides them.
- `altitudeM` from WebView geolocation is height above the WGS-84 ellipsoid, NOT mean sea level; the difference (geoid undulation) is tens of metres over India (≈ 100-300 ft) — shown on a HUD as "altitude" it can mislead terrain/obstacle clearance. No barometric altitude/QNH option.
- No permission pre-check; with `@capacitor/geolocation` missing (CFG-03, AND-01) permission prompts/denied state are unhandled; error text says "browser settings" (web wording).
- Fix: use `@capacitor/geolocation` (`watchPosition` with `enableHighAccuracy:true`), expose full fix object, apply EGM96 geoid correction (small grid or Android `getMslAltitudeMeters` via plugin) and label datum, surface "GPS lost > N s" state, Android wording in errors.
- Status: OPEN

## STO-04 — P1 — Offline route cache: single localStorage blob, no age policy, unsafe helpers, unreliable online detection
- `routeCache.ts`: whole cache (weather for every waypoint, stations, METARs, notams, warnings) serialised into ONE key `sky_navigator_offline_route_cache`; `saveRouteOfflineCache` swallows quota errors with `console.error` (user believes route is cached; it is not). Only ONE route cached (overwrites). `cachedAt` is one timestamp for everything; consumers must show AGE — not enforced. `JSON.parse(...) as OfflineRouteCache` without validation; many `any` fields. `hasOfflineCache()` calls `localStorage` with NO `typeof window` guard and NO try/catch → ReferenceError on SSR and SecurityError in restricted contexts (NEEDS-VERIFY if called during render).
- `useOfflineStatus` trusts `navigator.onLine`, which on Android is `true` on any connected Wi-Fi even with no internet (typical for a hotspot/cockpit router/ship LAN) → app shows "ONLINE" while every fetch fails. Initial state differs between server (`true`) and client → hydration mismatch when offline.
- Also the cache stores only weather/station JSON — no map tiles (see PWA-04) so "offline" still has no map.
- Fix: IndexedDB (idb-keyval/Dexie) with per-entry `fetchedAt`, TTL, size accounting, multiple saved routes; return `ok:false` to UI on write failure; use `@capacitor/network` plus "last successful fetch" heuristic; display age badge (green <30 min, amber <3 h, red older) everywhere cached data is shown.
- Status: OPEN

## STO-05 — P0 (SECURITY) — API keys/tokens in plain `localStorage`, no error handling, hydration mismatch (clarifies SHELL-12)
- `apiKeys.ts` stores IMD/Google/WAQI/OWM/AVWX/CheckWX/RapidAPI secrets as JSON under `wx.apiKeys` (plain text). With `allowBackup=true` (AND-03) they can be exfiltrated via Google backup/adb; any XSS in the page (see SRVB-11) can read them; they are then sent in URLs (SRVB-01).
- `saveApiKeys` calls `localStorage.setItem` with no try/catch (quota/private-mode/SecurityError → uncaught exception in click handler, key silently not saved).
- `useUserKeys`: `useState(() => readFromStorage())` — on the server returns `{}`, on the client returns stored keys ⇒ hydration mismatch for every component that renders key-dependent text (settings page badges "Active/Free fallback", Active Server Data Sources list). This also supersedes the "stale draft" part of SHELL-12: drafts are initialised from the client value, but React still logs mismatch errors (#418/#423) and re-renders the tree.
- `getApiKeys()` is exported for use outside React — means keys are likely read in many components to build `userKeys` for server calls (grep in 08).
- Fix: store secrets with `@capacitor/preferences` at minimum, preferably Android Keystore-backed secure storage plugin; set `allowBackup=false`; initialise state in `useEffect` (or `useSyncExternalStore` with server snapshot `{}`); wrap writes in try/catch and toast failures; add "Clear all keys" confirmation (exists as `clearAllApiKeys` but not surfaced).
- Status: FIXED (2026-10-10, web builds no longer persist keys and remove the legacy localStorage record; Android migrates credentials to app-private Capacitor Preferences with backup disabled; key state hydrates after mount to avoid SSR mismatch, async storage errors are surfaced, drafts sync after hydration, and a confirmed Clear all action is available. Preferences are not hardware-backed encrypted storage; the Settings page states this limitation. Typecheck/build pass.)

## STO-06 — P1 — Attachments (approach plates/PDF/photos) stored as base64 in localStorage
- `attachments.ts`: files become `data:` URLs inside ONE JSON string at `skyNav.attachments.v1`; limits 2 MB per file, 4.5 MB total (character-count based).
- Problems: (1) Approach plates/AIP charts and phone-camera photos usually exceed 2 MB (camera JPEG 3-12 MB) → rejected; real capacity is a handful of files. (2) localStorage quota (~5 MB per origin) is SHARED with flight plan, keys, offline cache, prefs: once attachments fill it, `setItem` fails everywhere (flight plan stops saving without error). (3) `read()` parses the entire multi-MB JSON on every list/get/render and `write()` re-serialises it for each rename/remove (UI jank/ANR on tablets). (4) `removeAttachment`/`renameAttachment` call `write` without try/catch. (5) Android WebView cannot render PDFs inline and Chromium blocks `data:` PDFs in frames/top-level navigation — need to verify how `AttachmentManager.tsx` displays PDFs (likely broken on Android). (6) Key `wp:${idOrIdent}`: waypoint ids are regenerated by `setRoute` (CORE-06) so attachments linked by id become orphaned; no cleanup.
- Fix: store blobs in IndexedDB or via `@capacitor/filesystem` (app Documents dir), metadata only in storage; open PDFs with a native viewer intent (`@capacitor-community/file-opener`) or pdf.js; image thumbnails; link attachments by stable ident; storage meter based on real usage.
- Status: OPEN — NEEDS-VERIFY PDF viewing in `AttachmentManager.tsx`

## STO-07 — P1 — `useMapPreferences`: impure updater with event dispatch, unguarded writes, hydration mismatch
- `toggleOverlay` calls `saveMapOverlays(next)` (which does `localStorage.setItem` AND `window.dispatchEvent`) INSIDE the `setOverlaysState` updater; the dispatched event runs `sync()` → `setState` calls on this and other hook instances while React is mid-render ("Cannot update a component while rendering a different component", double-fire in StrictMode, possible loops). Same pattern as SHELL-07 / CORE-10.
- All `save*` helpers lack try/catch (quota/SecurityError). `useState(readStyleId)` etc. read localStorage in the initial render → hydration mismatch (server default style vs client stored) unless the whole map is client-only (verify in 07). Opacity values not clamped to 0..1; `wx.satelliteLock` meaning undocumented.
- Fix: shared persistent store (CORE-10) with `useSyncExternalStore`; clamp inputs; guard writes.
- Status: OPEN

## STO-08 — P1 (SYSTEMIC) — Everything persistent lives in `localStorage` under 5+ naming schemes; no backup/export; can be wiped by Android
- Keys seen so far: `wx.apiKeys`, `wx.mapStyleId`, `wx.mapOverlays`, `wx.satelliteLock`, `wx.satelliteOpacity`, `measurement-units`, `skyNav_hudParams`, `skyNav.attachments.v1`, `sky_navigator_offline_route_cache`, `trilok.flightPlan.v1` (and probably custom markers elsewhere).
- Problem: One shared ~5 MB quota; Android can clear WebView data under storage pressure or when the user taps "Clear storage"; uninstall/reinstall loses flight plans, custom markers (obstructions, helipads), attachments. No export/import (GPX/JSON), no versioned migrations, inconsistent prefixes make a "reset app" impossible to implement cleanly.
- Fix: single `lib/storage/` module: `kv` (Capacitor Preferences) for small settings, IndexedDB for structured/large data, Filesystem for files; namespacing `skynav.<area>.v<N>`; central `quota` monitor; "Backup / Restore (JSON file)" in Settings; one-time migration from legacy keys.
- Status: OPEN

## STO-09 — P2 — Misc.
- `routeCache` key `getCoordKey` rounds to 2 decimals (≈1.1 km) — fine for weather but two legs/waypoints inside 1 km share cached weather; `CachedStation` has `notams?: string[]` and `metar?: string` — confirm the UI labels them as cached copies with timestamp (not "current NOTAM").
- `attachments.ts` ids use `Math.random()` (collision risk negligible) but `Date.now()` ordering only; `file.type` can be empty for some Android file pickers → "Unsupported file type" for valid PDFs/images (fallback: sniff extension / magic bytes).
- Status: OPEN

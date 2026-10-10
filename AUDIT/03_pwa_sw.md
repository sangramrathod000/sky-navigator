# 03 — PWA / SERVICE WORKER

Audited: 2026-10-10 | Files: public/manifest.json, public/sw.js
(Registration code lives in the app shell — see 04 for where/if `sw.js` is registered.)

---

## PWA-01 — P0 (SAFETY) — Service worker may serve STALE weather silently; its API exclusion list likely does not match TanStack's real endpoint
- File: `public/sw.js` fetch handler, lines ~38-44
- Code: skips only if `pathname.includes('/_server/')` or `'/api/'` or cross-origin.
- Problem: TanStack Start server functions are called at `/_serverFn/<id>` (NOT `/_server/`). If the weather `createServerFn` calls use GET, they match neither exclusion and fall into the cache-first / stale-while-revalidate branch: the user receives the OLD cached METAR/TAF/wind JSON immediately and the fresh one only updates the cache for the NEXT request. For flight crews this means weather can be one or more refreshes out of date with NO indication.
- Fix: (a) Replace the `includes` checks with a strict allow-list: only cache same-origin GET requests whose path starts with `/assets/` or is a known static file (`/icon-*.png`, `/manifest.json`). Everything else = network only. (b) Never cache HTML navigations with SWR (see PWA-02). (c) Show data age ("Issued 14:20Z, fetched 14:31Z") in the UI whenever data is served from cache (see 08).
- Status: FIXED (2026-10-10, service worker now caches only same-origin GETs under `/assets/`, `/manifest.json`, and `/icon-*.png`; API/server-function calls, navigations, and all other paths bypass its cache. Exact server-function URL no longer affects safety because there is no RPC-path exception. Typecheck/build pass.)

## PWA-02 — P1 — Cached HTML + hashed JS: after any deploy/rebuild the app can white-screen
- Problem: `'/'` is pre-cached and every navigation is answered from cache first. The cached HTML references hashed bundles (`/assets/index-abc123.js`). After a new build, old hashed files are gone from the server while the cached HTML still points to them; with `skipWaiting()` + `clients.claim()` and cache name never changing (`skynav-v2` is hand-bumped) the app can load mixed old/new files → blank page or hydration mismatch.
- Fix: Navigations = network-first with cache fallback; static `/assets/*` = cache-first (immutable, hashed). Use a build-time cache version (inject build hash) or use `vite-plugin-pwa` / Workbox instead of a hand-written SW.
- Status: OPEN

## PWA-03 — P1 — Offline fallback returns `undefined` for non-HTML requests → TypeError
- Code: `.catch(() => { if (accept includes text/html) return caches.match('/'); })`
- Problem: For JS/CSS/image requests when offline and not cached, the `.catch` returns `undefined`; `respondWith(undefined)` throws "Failed to convert value to Response", logged as network error and breaks the page.
- Fix: Always return `Response.error()` (or a 503 `new Response('', {status: 503})`) in the fallback path.
- Status: OPEN

## PWA-04 — P1 — Third-party map tiles and weather APIs are never cached (no real offline mode)
- Problem: The SW ignores all cross-origin requests (tiles, METAR, Open-Meteo, aviationweather.gov). So "offline" gives an app shell with an empty map and no data. A flight crew in a remote area (or on the ground without signal) gets nothing.
- Fix: Add (a) tile cache for the region of interest (user-selected "Download area" — cache tiles with a size cap/LRU) and (b) last-known-good JSON cache in IndexedDB with timestamps for METAR/TAF/winds. Must be displayed with age and "OFFLINE — DATA OLD" banner. See 09_offline_storage.md.
- Status: OPEN

## PWA-05 — P2 — `cache.addAll(['/', '/manifest.json'])` is atomic: any failure aborts install
- Problem: If `/` redirects (e.g. to `/aviation`) or returns non-200 (cold SSR error) the whole SW install fails and silently never activates.
- Fix: Use individual `cache.add()` inside try/catch; do not precache SSR HTML at all.
- Status: OPEN

## PWA-06 — P2 — SW update has no user prompt and takes over live sessions
- Problem: `skipWaiting()` + `clients.claim()` swaps behaviour mid-session (see PWA-02). No "update available" toast.
- Fix: Standard "waiting → prompt → reload" flow; never reload automatically while the Flight HUD is active.
- Status: OPEN

## PWA-07 — P2 — Registration context / Capacitor
- Problem: Service workers need a secure context. Under CFG-01 (`http://10.x.x.x:8080`) the browser refuses to register the SW (insecure origin), so none of the above even runs on the phone. In bundled Capacitor mode (`https://localhost`) it would run but conflicts with Capacitor's own asset serving. Decide: SW only for the browser/PWA build; disable registration when `Capacitor.isNativePlatform()`.
- Status: OPEN (verify registration code in `__root.tsx`, file 04)

## PWA-08 — P3 — Manifest issues
- File: `public/manifest.json`
- `"purpose": "any maskable"` on one icon entry: Chrome warns; maskable icons need safe-zone padding and a separate entry. Provide separate `any` and `maskable` icons.
- Missing: `id`, `scope`, `lang`, `screenshots`, `shortcuts` (e.g. direct links to /aviation, /ground, /marine), `display_override`.
- `orientation: "any"` OK. `theme_color #0ea5e9` (bright blue) vs dark UI: mismatched status bar colour; use `#020617`.
- Status: OPEN

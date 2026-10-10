# 01 — CONFIG / BUILD / DEPENDENCIES

Audited: 2026-10-10 | Files: package.json, vite.config.ts, capacitor.config.ts, tsconfig.json, eslint.config.js, .gitignore, bunfig.toml, .lovable/plan.md
Status legend: OPEN / FIXED (date, change) / NEEDS-VERIFY

---

## CFG-01 — P0 — APK loads the app from the developer's laptop over HTTP
- File: `capacitor.config.ts` lines 7-10
- Code: `server: { url: 'http://10.93.118.177:8080', cleartext: true }`
- Problem: Capacitor `server.url` makes the WebView load a live URL instead of bundled files. Every installed APK will try to reach one private LAN IP (the dev laptop). Effect: on any other network, on mobile data, in a cockpit/hangar with no Wi-Fi, or when the laptop is off, the app shows a blank/error page. Also `cleartext: true` allows plain HTTP traffic (no encryption, anyone on Wi-Fi can modify the page = can inject false weather data).
- Fix: Remove the `server` block for release builds. Use it only in a dev-only config (e.g. `capacitor.config.dev.ts` or env check `process.env.CAP_LIVE_RELOAD`). Production must load bundled assets from `webDir`.
- Depends on: CFG-02 (bundled mode needs a static build to exist).
- Status: OPEN

## CFG-02 — P0 — Build target cannot produce a bundled Android app (SSR + server functions + Cloudflare target)
- Files: `vite.config.ts`, `capacitor.config.ts` (`webDir: 'dist/client'`), `package.json`
- Problem: The Lovable TanStack config builds an SSR app through Nitro with Cloudflare as default target. `dist/client` from such a build contains JS/CSS assets but NO `index.html` shell (HTML is rendered by the server at request time). Capacitor needs an `index.html` in `webDir`. Additionally the code uses `*.functions.ts` (TanStack `createServerFn`) which only run on a server. In a bundled Android app there is no server, so every weather/airport call would fail. This is likely WHY the author used `server.url` pointing at the laptop (CFG-01) as a workaround.
- Impact: Fundamental. Real offline/bundled Android app is impossible in the current architecture.
- Fix (choose ONE, recommended = A):
  - A) Convert to SPA + client-side fetch: enable TanStack Start SPA mode (`spa: { enabled: true }`) or drop to plain TanStack Router + Vite SPA; move all `*.functions.ts` bodies to client-side `fetch` calls (every upstream used so far — aviationweather.gov, Open-Meteo — supports CORS; verify per API; use `CapacitorHttp` for any that do not). Output a real `index.html` into `dist/client`.
  - B) Keep the server and deploy it (Cloudflare Workers / small VPS over HTTPS); point `server.url` to the HTTPS production URL. App then needs internet always; no offline use.
- Status: OPEN (architecture decision needed; confirm by reading 05_server_functions.md)

## CFG-03 — P1 — No Capacitor native plugins installed (geolocation, network, storage, filesystem, status bar, splash, keep-awake)
- File: `package.json`
- Problem: Only `@capacitor/android`, `cli`, `core`. For a flight app on Android you need at least: `@capacitor/geolocation` (WebView `navigator.geolocation` is unreliable, needs native permission handling and background behaviour), `@capacitor/network` (offline detection), `@capacitor/preferences` or `@capacitor/filesystem` (localStorage in WebView can be cleared by OS), `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/app` (back button, resume), `@capacitor-community/keep-awake` (screen must not sleep in flight HUD), `@capacitor/screen-orientation`.
- Status: OPEN

## CFG-04 — P1 — `@capacitor/cli` listed under dependencies (should be devDependencies)
- File: `package.json`
- Problem: Dev tool shipped as runtime dep; and Capacitor 8 requires Node >= 22 — no `engines` field to enforce.
- Fix: Move `@capacitor/cli` to devDependencies; add `"engines": { "node": ">=22" }`.
- Status: OPEN

## CFG-05 — P1 — No Android-related npm scripts
- File: `package.json` scripts
- Problem: Only dev/build/lint/format. No `cap:sync`, `android:build`, `android:open`, no `typecheck`, no `test`. Another agent/user cannot reproducibly build the APK.
- Fix: Add `"typecheck": "tsc --noEmit"`, `"cap:sync": "npm run build && npx cap sync android"`, `"android:open": "npx cap open android"`, `"android:run": "npx cap run android"`.
- Status: OPEN

## CFG-06 — P2 — Two lockfiles (bun.lock AND package-lock.json)
- Problem: Dependency versions can diverge between bun and npm installs; builds not reproducible. `bunfig.toml` enforces a 24h release-age guard but npm ignores it.
- Fix: Pick ONE package manager (the user's machine is Windows with npm; recommended: keep `package-lock.json`, delete `bun.lock` + `bunfig.toml`, or the reverse) and document it in README.
- Status: OPEN

## CFG-07 — P2 — Pre-release `nitro` pinned: `"nitro": "3.0.260603-beta"`
- Problem: Beta server runtime in the build chain; breaking changes possible. Becomes irrelevant if CFG-02 option A is taken (Nitro removed).
- Status: OPEN

## CFG-08 — P2 — Dev server binds 0.0.0.0
- File: `vite.config.ts` line `host: "0.0.0.0"`
- Problem: Dev server (with source maps and API proxies) is reachable by anyone on the same Wi-Fi. Needed only for phone live-reload.
- Fix: Keep for dev only if testing on phone; otherwise default to localhost. Document.
- Status: OPEN

## CFG-09 — P2 — Type safety and lint are weakened
- Files: `tsconfig.json` (`noUnusedLocals: false`, `noUnusedParameters: false`), `eslint.config.js` (`@typescript-eslint/no-unused-vars: off`)
- Problem: Dead code and leftover variables from AI generation are never reported. `tsconfig` includes only `src` + two config files; `strict: true` is good.
- Fix: Turn the two TS flags on and the ESLint rule to `warn` (with `^_` ignore pattern), then clean up.
- Status: OPEN

## CFG-10 — P2 — `.gitignore` does not ignore `.env*`
- Problem: Any `.env` file with API keys (OpenAIP, aisstream, etc.) would be committed. Also not ignoring `android/app/build`, `android/.gradle`, `android/local.properties` at root level (android/.gitignore may cover; verify in 02).
- Fix: Add `.env`, `.env.*`, `!.env.example`.
- Status: OPEN

## CFG-11 — P2 — Heavy map stack for mobile: both Leaflet (+react-leaflet, leaflet-velocity) AND maplibre-gl (+ maplibre-gl-leaflet bridge)
- Problem: Two rendering engines (~1 MB+ combined JS, WebGL context plus canvas). On low/mid Android tablets this hurts startup and memory. Bridge package `@maplibre/maplibre-gl-leaflet@^0.1.3` is an early version.
- Fix: Audit in 07_map.md; decide to keep Leaflet only (raster tiles, lighter) or MapLibre only.
- Status: OPEN (verify in 07)

## CFG-12 — P3 — Generic package name `tanstack_start_ts`; project README missing at root
- Fix: rename to `sky-navigator`; add root README with build/run steps.
- Status: OPEN

## CFG-13 — P3 — Unused heavy UI deps likely (shadcn kitchen-sink)
- Evidence: package.json includes carousel, calendar/day-picker, input-otp, recharts, react-hook-form, menubar, navigation-menu, context-menu, hover-card, resizable-panels etc. Hover-card/context-menu/menubar/hover are mouse-oriented and make no sense on touch.
- Fix: After 08/10 audits, delete unused `ui/*` files and uninstall unused packages to shrink bundle.
- Status: OPEN (verify usage in 08/10)

## CFG-14 — INFO — `.lovable/plan.md` describes the original spec
- Spec says the flight "Live-flying view" is a SIMULATED timer along the route (not real GPS). Spec calls for `localStorage` key `trilok.flightPlan.v1`. See 06/08/09 to check how real GPS vs simulation is handled — a safety concern if crews mistake simulation for live position.
- Status: NEEDS-VERIFY in 08

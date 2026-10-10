# 04 — APP SHELL / ROUTING / SETTINGS PAGE

Audited: 2026-10-10 | Files: __root.tsx, router.tsx, server.ts, start.ts, routes/{index,aviation,ground,marine,settings}.tsx, lib/{error-capture,error-page,config.server}.ts, lib/api/example.functions.ts, lucide-react.d.ts, hooks/{use-mobile,useMeasurementUnits}.ts(x)
NOT YET AUDITED in this file: `src/styles.css` (see section at bottom — to be appended in 04b file)

---

## SHELL-01 — P0 (SECURITY) — API keys are sent from localStorage to the server on every request, over a cleartext URL in the current config
- Evidence: `settings.tsx` footer text: keys "are sent per-request to the app's server functions, which forward them to the respective provider".
- Problem: With CFG-01 (`http://10.x.x.x:8080`) + AND-02 (cleartext allowed), IMD / Google Maps / AVWX / CheckWX / RapidAPI keys travel unencrypted. The statement "Keys are never logged" is unverifiable and will be false for any host proxy/log.
- Fix: Call providers directly from the client (see CFG-02 option A) so keys never leave the device except to the provider over HTTPS; or if a server is kept, force HTTPS and keep keys in server env, not user-entered. Store keys with `@capacitor/preferences` / Android Keystore plugin instead of plain localStorage (see 09).
- Status: FIXED (2026-10-10, weather-provider functions run locally through the client-only compatibility layer, configured provider calls use HTTPS, and the settings notice now accurately says keys go from this device directly to providers and may be logged there; it no longer claims an app server forwards or never logs them. Typecheck/build pass.)

## SHELL-02 — P1 — Root error boundary only; one crashing component blanks the whole app
- File: `__root.tsx` `errorComponent`
- Problem: A throw inside the map (WebGL/MapLibre failure on a weak GPU, bad coordinates) or any panel unmounts everything including the flight HUD. In flight that is unacceptable.
- Fix: Add `ErrorBoundary` around: map, each side panel, HUD, weather layers. Show "Panel failed — Retry" locally and keep rest alive. Log to local ring buffer for later debugging.
- Status: OPEN

## SHELL-03 — P1 — Google Fonts loaded from the internet at startup (render-blocking)
- File: `__root.tsx` links: `fonts.googleapis.com` stylesheet (JetBrains Mono, Space Grotesk)
- Problem: Offline (or poor-signal) devices block/delay first paint waiting on the external stylesheet; fonts fall back unpredictably, changing layout. For an offline-capable cockpit app this is wrong.
- Fix: `npm i @fontsource-variable/space-grotesk @fontsource-variable/jetbrains-mono`, import in `styles.css`, delete the three `<link>` entries. Consider system font stack for faster load.
- Status: OPEN

## SHELL-04 — P1 — Service worker registered unconditionally (dev, Capacitor, everywhere)
- File: `__root.tsx` `useEffect` → `navigator.serviceWorker.register("/sw.js")`
- Problem: (a) In `vite dev` the SW (cache-first) serves stale transformed modules → confusing "my fix does nothing" bugs for any developer/agent. (b) In Capacitor it conflicts with native asset serving. (c) `console.log` in production.
- Fix: Register only when `import.meta.env.PROD && !Capacitor.isNativePlatform()`. Unregister existing SWs in dev. See PWA-01..07.
- Status: OPEN

## SHELL-05 — P1 — Mode routes (/aviation, /ground, /marine) each mount a fresh `WeatherApp`
- Files: `routes/aviation.tsx`, `ground.tsx`, `marine.tsx`: `component: () => <WeatherApp mode="..." />`
- Problem: Switching mode navigates to a different route → React unmounts and remounts the entire map and all state (flight plan in progress, selected layers, GPS watch, HUD). Map re-initialisation is slow on tablets.
- Fix: Single route with `mode` in search params or a shared layout route that keeps `WeatherApp` mounted and only changes mode state; or lift persistent state into a store that survives remount.
- Status: OPEN — NEEDS-VERIFY after reading WeatherApp (08)

## SHELL-06 — P1 — `useIsMobile` breakpoint logic is wrong for phones in landscape and for tablets
- File: `hooks/use-mobile.tsx` (`max-width: 767px`)
- Problem: Phone in landscape (e.g. 915×412) counts as desktop → desktop layout with ~400px height; tablets in portrait (768-834px) also desktop. Returns `false` on first render (undefined coerced) → desktop layout flashes then switches (layout shift, hydration mismatch risk).
- Fix: Use `(pointer: coarse)` + `min(height,width) < 600` for "compact", separate `isTouch`, `isLandscape`, `isShortHeight`; render nothing layout-dependent until measured, or use CSS container/media queries instead of JS.
- Status: OPEN (cross-check 10)

## SHELL-07 — P1 — `useMeasurementUnits` hydration mismatch + impure state updater
- File: `hooks/useMeasurementUnits.ts`
- Problems:
  1. `useState(() => localStorage...)` → server renders defaults, client first render uses saved units → React hydration mismatch (units text differs) for anyone with non-default units.
  2. `updateUnits` performs side effects (`localStorage.setItem`, `dispatchEvent`) INSIDE the `setUnits` updater. Updaters must be pure; React StrictMode runs them twice, and the dispatched event makes OTHER components call `setState` while this one is rendering ("Cannot update a component while rendering a different component").
  3. Every component calling the hook keeps its own copy of state and syncs through window events — easy to desync.
  4. Stray `"use client"` (Next.js directive, meaningless here).
- Fix: Use `useSyncExternalStore` with a tiny module-level store (getSnapshot reads cache; subscribe to `storage` + custom event); default on server; write to storage outside the updater. Remove `"use client"`.
- Status: OPEN

## SHELL-08 — P2 — Leftover Lovable branding / bad metadata
- File: `__root.tsx` head meta: title "Lovable App", description "Lovable Generated Project", author "Lovable", `twitter:site @Lovable`, og tags.
- Also: viewport meta lacks `viewport-fit=cover` (needed for edge-to-edge, AND-06) and there is no `theme-color` meta. `apple-touch-icon` uses 192px icon.
- Fix: Set proper title ("Sky Navigator"), remove social/og/twitter tags, add `<meta name="theme-color" content="#020617">`, viewport `width=device-width, initial-scale=1, viewport-fit=cover`. Page titles in routes say "India Weather Intelligence" / "India Weather" — unify with app name.
- Status: OPEN

## SHELL-09 — P2 — Default landing route is `/ground`, not aviation
- File: `routes/index.tsx` → `redirect({ to: "/ground" })`; settings Back link also hardcoded to `/ground`.
- Problem: Product is for helicopter/flight crews; opens on ground weather; Back from settings after being in aviation drops user into a different mode.
- Fix: Default to `/aviation` (or last-used mode from storage); Back = `router.history.back()` with fallback.
- Status: OPEN

## SHELL-10 — P2 — Error / 404 pages are inconsistent and low quality
- `error-page.ts`: hard-coded LIGHT theme (#fafafa) for a dark app (white flash), message "Something went wrong on our end" (there is no "our end" in an offline app), "Go home" goes to `/` (redirects). 404 page uses `min-h-screen` (100vh) – wrong on Android WebView (use `100dvh`).
- Fix: Dark themed, offline-aware messaging: "Couldn't load. Check connection. [Retry] [Open last saved data]".
- Status: OPEN

## SHELL-11 — P2 — `src/lucide-react.d.ts` (`declare module 'lucide-react';`) turns every icon into `any`
- Problem: Disables TypeScript checking for all icon imports; a mistyped / non-existent icon name compiles fine and crashes at runtime (`undefined` component) — typical AI-generated failure. lucide-react ships its own types, so the shim is unnecessary and harmful.
- Fix: Delete the file; run `npm run typecheck`; fix the (probable) wrong icon names it reveals.
- Status: OPEN — HIGH VALUE (will reveal hidden bugs)

## SHELL-12 — P2 — Settings: API key cards can overwrite/erase stored keys after async load (stale local state)
- File: `settings.tsx` `KeyCard` (`useState(value)`) and `GibsConfigCard`
- Problem: `draft` is initialised once from `value`. If `useApiKeysEditor()` supplies keys after mount (SSR default `{}` → hydrated from localStorage), the field shows empty while a key exists, and `dirty` becomes true so pressing "Save" would store an empty string = silent key deletion.
- Fix: Sync drafts when `value` changes (key the component on `value`, or `useEffect`), and block saving empty values unless user pressed Clear.
- Status: OPEN — NEEDS-VERIFY with `lib/settings/apiKeys.ts` (09)

## SHELL-13 — P2 — User-supplied URLs have no validation (`imdApiBaseUrl`, `maplibreStyleUrl`, `gibsBaseUrl`)
- Problem: Free-text URLs accepted incl. `http://`, `file:`, `javascript:` and local IPs. If any are forwarded to server functions and fetched server-side → SSRF; if used client-side in MapLibre style/tile → mixed content/cleartext.
- Fix: Validate with `new URL()`; allow only `https:`; reject credentials in URL; show inline error.
- Status: OPEN — NEEDS-VERIFY in 05

## SHELL-14 — P1 — Touch targets and text sizes far below Android guidelines (systemic)
- Examples in settings.tsx: buttons `h-8` (32px), tab buttons ~36px, inputs `h-9` (36px), text `text-[9px]`, `text-[10px]`, `text-[11px]`, eye-toggle icon button ~16px hit area.
- Standard: >=48dp touch targets, >=12sp body text (>=14 recommended in turbulence/vibration). Gloved or vibrating use makes this worse.
- Fix: Define design tokens (see 10): `--tap: 48px`; replace `h-8/h-9` on interactive controls with `min-h-12`; no text below 12px; icon buttons 44-48px.
- Status: OPEN (systemic, tracked in 10)

## SHELL-15 — P2 — Settings page ignores safe areas and uses `min-h-screen`
- Header `h-14` has no `padding-top: env(safe-area-inset-top)` → under status bar/camera cutout on Android 15/16 (AND-06). `min-h-screen` = 100vh problem.
- Status: OPEN

## SHELL-16 — P3 — Emoji used as UI icons (📏 ✈️ 🔑 🗺️ 🛰️ 🌤️ 🇺🇸 📦 …)
- Problem: Render differently per Android version/OEM, no consistent size/colour, look "AI-generated". Replace with the lucide icon set already installed.
- Status: OPEN

## SHELL-17 — P3 — Unit settings incomplete for aviation
- Missing: distance (nm / km / sm), pressure (hPa / inHg), visibility (m / sm), vertical speed (fpm / m/s), time (UTC / local — critical in aviation), coordinate format (DD / DMS / DM). "kg" fuel with no density conversion shown. Check conversion code in 06.
- Status: OPEN

## SHELL-18 — P3 — Template leftovers
- `lib/api/example.functions.ts` (getGreeting example) and the explanatory template text in `config.server.ts` are unused. Delete after confirming no imports.
- Status: OPEN

## SHELL-19 — P3 — `scrollbar-none` class used on tab strip (settings.tsx)
- Tailwind v4 has no built-in `scrollbar-none`; works only if defined in styles.css. Verify in 04b.
- Status: NEEDS-VERIFY

## SHELL-20 — INFO — `server.ts`, `start.ts`, `error-capture.ts` exist only to harden Nitro/Cloudflare SSR
- If CFG-02 option A (SPA) is chosen, these three files and `config.server.ts` become dead code and can be removed.

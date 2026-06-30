# Resilience & UX Polish Plan

Add the missing "app feel" layer so Trilok behaves like ForeFlight / Garmin Pilot: branded splash, graceful loading, no white-screen crashes, and automatic data refresh when the network returns.

## 1. Branded Splash / Startup Screen
- New `src/components/weather/SplashScreen.tsx` — full-screen overlay with Trilok logo mark, tagline ("Weather Intelligence · India"), animated radar sweep, and a progress line.
- Mount inside `WeatherApp.tsx`; hide once the map tile layer has fired `load` AND the first ground/aviation query has settled (whichever applies to current mode). Hard timeout: 4s so it never sticks.
- Persist a `trilok.splashSeen` flag — on subsequent loads show a shorter 800ms version.
- Android/Capacitor: also wire `@capacitor/splash-screen` `hide()` call after React mounts so the native splash doesn't double up.

## 2. Global Crash Hardening (no more white screens)
- New `src/components/ErrorBoundary.tsx` (class component) with reset button and "Report" hook (logs to console + localStorage ring buffer).
- Wrap the major panels independently in `WeatherApp.tsx`:
  - MapShell, Sidebar, FlightPlanPanel, LiveFlightHUD/ActualFlightHUD, WeatherLayerPanel, FlightParamStrip.
- A crash in one panel shows an inline "Panel unavailable – Retry" card instead of taking down the whole app.
- Already have route-level `errorComponent` in `__root.tsx`; add `defaultErrorComponent` on the router as belt-and-braces.

## 3. Loading States Everywhere
- New `src/components/weather/LoadingShell.tsx` — skeleton card variants (sidebar row, HUD strip, briefing block).
- Replace bare `Loader2` spinners with skeletons in: AirportBriefingPanel, FlightPlanPanel waypoint rows, InFlightWeatherPanel, ground sidebar forecast list.
- Add a subtle top-of-screen progress bar (`src/components/weather/TopProgress.tsx`) that lights up whenever any `useQuery` is fetching (driven by `useIsFetching()`).

## 4. Network Awareness + Auto-Refresh
- New hook `src/hooks/useOnlineStatus.ts` — listens to `online`/`offline` events + `navigator.onLine`.
- New `src/components/weather/NetworkBanner.tsx` — slim banner at top: red "Offline – showing cached data" / green "Back online – refreshing…" (auto-dismisses after 2s).
- In `WeatherApp.tsx`: on `online` transition call `queryClient.invalidateQueries()` to pull fresh METAR / winds / radar.
- Configure React Query defaults in `router.tsx`:
  - `refetchOnReconnect: true`
  - `refetchOnWindowFocus: true` for weather queries
  - `retry: 3`, exponential backoff (`retryDelay: i => Math.min(1000*2**i, 30000)`)
  - `networkMode: 'offlineFirst'` so cached data still renders offline.
- Add a "Last updated 2 min ago" timestamp under METAR / winds / forecast cards using stored `dataUpdatedAt`.

## 5. Service Worker Hardening (already registered in prod)
- Extend `public/sw.js` to cache last-good responses for `/api/*` server-fn calls (stale-while-revalidate). On offline, return cached JSON so panels stay populated instead of crashing.
- Cache map tiles in a separate bucket with LRU cap (~50 MB) so users can pan over recently-viewed regions offline.

## 6. Settings Tab — "Reliability"
New section in `/settings`:
- Toggle: auto-refresh on focus (default on)
- Toggle: show network banner (default on)
- Toggle: skip splash on launch
- Button: "Clear cached weather data"
- Button: "Reset app state" (clears localStorage namespaced under `trilok.*`)

## Technical Notes
- All new components SSR-safe: any `navigator`/`window` access goes inside `useEffect` or behind `useHydrated()`.
- Splash and NetworkBanner use `position: fixed` + high z-index (above Leaflet's 1000).
- Skeletons reuse existing `bg-slate-800/50 animate-pulse` palette to match dark ops-center theme.
- No new dependencies required (everything uses already-installed `@tanstack/react-query`, `lucide-react`, `sonner`).

## Files Touched
**New:** SplashScreen.tsx, ErrorBoundary.tsx, LoadingShell.tsx, TopProgress.tsx, NetworkBanner.tsx, useOnlineStatus.ts
**Edited:** WeatherApp.tsx, router.tsx, routes/settings.tsx, public/sw.js, AirportBriefingPanel.tsx, FlightPlanPanel.tsx, InFlightWeatherPanel.tsx

Ship in this order so each step is independently useful: 2 → 3 → 4 → 1 → 5 → 6.
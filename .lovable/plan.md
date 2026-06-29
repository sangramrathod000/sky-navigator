ns# Trilok → ForeFlight / Garmin Pilot Parity Plan

Goal: stop crashes, survive bad networks and GPS dropouts, and add the safety/feature set pilots expect from a Class‑1 EFB.

---

## 1. Crash & Stability Hardening (do first)

**Current pain seen in logs**
- Repeated `Open-Meteo error 429` (rate limit) bubbling as uncaught errors.
- SSR hydration mismatch on `/aviation` (winds button vs DraggablePanel swap).
- Service worker registered on a TanStack/Lovable preview (against PWA rules) — can serve stale shells on Android WebView.

**Fixes**
1. Global React **ErrorBoundary** around `WeatherApp`, each panel (FlightPlan, HUD, Layers, Winds, Briefing) so one bad panel never blanks the map.
2. **Query hardening** in every `useQuery`: `retry: 3` with exponential backoff, `retryDelay`, `staleTime`, `gcTime`, `refetchOnWindowFocus:false`, and `throwOnError:false` — surface a small inline "data unavailable, retry" chip instead of throwing.
3. **API rate‑limit guard**: central `fetchWithBackoff` for Open‑Meteo / IMD / RainViewer (429/503 → backoff, jitter, request coalescing, in‑memory + IndexedDB cache, 10‑min TTL for METAR, 60‑min for winds aloft).
4. Fix hydration mismatch: render the winds/layers buttons only after mount (`useIsClient`) or move persisted‑state reads behind a hydration‑safe wrapper.
5. Remove `/sw.js` registration in dev/preview per Lovable PWA rule; keep only the kill‑switch worker until offline is intentionally rebuilt with `vite-plugin-pwa`.
6. Capacitor **WebView crash recovery**: native `onRenderProcessGone` handler in `MainActivity` that recreates the WebView instead of killing the app.
7. Memory: cap attachment localStorage (already 4.5 MB) and migrate to **IndexedDB** so PDFs/plates don't evict flight‑plan state.

---

## 2. GPS & Sensor Resilience

ForeFlight/Garmin never "lose" the airplane. We need the same.

- Use the existing `GnssPlugin` to read **raw GNSS** (multi‑constellation, HDOP, sat count, fix type).
- **Kalman filter** on lat/lon/alt/speed/heading; fall back to last good fix for up to 30 s with a "GPS DEGRADED" banner instead of jumping.
- **Background location** (Capacitor `@capacitor-community/background-geolocation`) + wake lock so the HUD keeps logging when screen sleeps.
- **Dead‑reckoning** from last GS/TRK during dropouts (e.g. tunnels, hangar departure).
- Support **external GPS / ADS‑B** receivers (Stratux, Sentry, GDL‑style) over Wi‑Fi/Bluetooth — at minimum parse GDL90 UDP on port 4000.

---

## 3. Offline‑First (must‑have for aviation)

- Switch tile loading to **MBTiles / PMTiles** packs stored on device (sectional, IFR low/high, terrain, OSM).
- Pre‑download bundles per region (currently `OfflineCacheWidget` exists — extend to: tiles + METAR snapshot + winds aloft + airport DB + obstacles + terrain DEM).
- All flight‑plan data, attachments, and last weather brief usable with **zero network**.
- Service worker (production only) with NetworkFirst HTML, CacheFirst hashed assets, BackgroundSync for telemetry uploads.

---

## 4. Aviation Feature Parity (phased)

**Phase A – Charts & Data**
- Geo‑referenced **approach plates / SIDs / STARs** with ownship overlay (you already have attachments → add georeferencing metadata).
- **Sectional / IFR Low / IFR High** raster overlays.
- **AIRAC cycle** awareness with expiry banner.
- Full Indian airport/navaid DB (AAI/IAF) instead of hard‑coded list.

**Phase B – Planning**
- Rubber‑band route editing on the map (drag a leg to insert waypoint).
- Auto‑routing along **airways**, SID/STAR insertion, alternates, **TOC/TOD**.
- W&B, takeoff/landing distance, **performance** per aircraft profile.
- File flight plan (ICAO format export, EUROCONTROL/AAI submission if API allows).

**Phase C – In‑flight**
- **Synthetic Vision** (terrain + obstacles using your existing DEM + obstacle services).
- **Terrain & obstacle alerting** (TAWS‑style: caution / warning by closure rate).
- **Traffic** display from ADS‑B In (GDL90).
- **CDI / HSI** widget, glide‑range ring, nearest‑airport in emergency mode (one‑tap).
- Track‑up vs north‑up, declutter levels.

**Phase D – Weather**
- SIGMET/AIRMET polygons, PIREPs, lightning, icing, turbulence, freezing level.
- Radar **time animation** with playhead.
- Route profile view: terrain + clouds + freezing level + winds aloft along course.

**Phase E – Logbook & Post‑flight**
- Auto **flight detection** (takeoff/landing from GS + AGL).
- Track log export GPX/KML/CSV, debrief replay.
- Sync to cloud (Lovable Cloud) with conflict resolution.

---

## 5. Safety‑Critical UX

- **Night / Day / Dusk** themes auto by sun angle; red‑shift cockpit mode.
- Large hit targets (≥48 dp), glove‑friendly.
- **Confirm destructive actions** (clear plan, delete attachment).
- "Brick mode": if battery <15 %, dim map, pause animations, keep HUD only.
- Don't‑sleep / keep‑screen‑on during active flight.
- All units configurable (kt/mph/kmh, ft/m, inHg/hPa, °C/°F, nm/sm/km) — extend `useMeasurementUnits`.
- Crash/error telemetry (Sentry) gated by user opt‑in.

---

## 6. Security & Privacy

- Move all third‑party keys (IMD, OWM, Google Maps, OpenAIP) into **Capacitor SecureStorage / Android Keystore**, never plain localStorage on device.
- Network: **certificate pinning** for IMD and any paid APIs via Capacitor HTTP plugin.
- AndroidManifest: `usesCleartextTraffic=false`, scoped storage, request only needed permissions (FINE_LOCATION, BACKGROUND_LOCATION with rationale screen, FOREGROUND_SERVICE for active flight).
- ProGuard/R8 enabled, native lib stripping, signed release with Play App Signing.
- Sanitize all user input (Zod) before persistence; cap attachment sizes and MIME‑sniff PDFs/images.
- Add `/api/public/*` webhook signature verification if any cloud sync endpoints are added.
- Offline auth: PIN/biometric lock for the app if it stores flight data.
- Clear "no warranty / not for primary navigation" splash on first run — legal must‑have for EFBs.

---

## 7. Quality Gates

- Vitest unit tests for `flightMath`, `windTriangle`, fuel calcs, unit conversions.
- Playwright smoke tests for: route plan, sim flight, actual flight, panel persistence, offline mode.
- Android instrumentation test for WebView crash recovery and background GPS.
- CI: typecheck, eslint, tests, Lighthouse PWA score, APK size budget.

---

## Suggested execution order

1. Stability pack (Section 1) + GPS resilience (Section 2) — ~1 sprint.
2. Offline tiles + data (Section 3).
3. Aviation Phase A → B → C → D → E incrementally.
4. Safety UX + Security (Sections 5–6) folded into every sprint.

Tell me which sections to schedule first and I'll turn the chosen ones into concrete implementation plans (file‑level).

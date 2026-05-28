
## Goal

A full-screen, Leaflet-based weather intelligence platform covering India with three modes (Ground, Aviation, Marine), animated wind particles, 7-day forecasts, IMD alerts, cyclone tracking, and live GPS location. All free APIs, no keys exposed to the browser — every external call goes through TanStack Start server functions.

## Tech adaptation (vs. the masterplan)

| Masterplan | This build |
|---|---|
| FastAPI (Python) | TanStack Start server functions (`createServerFn`) |
| Vanilla JS + Leaflet | React 19 + `react-leaflet` v4 + Leaflet |
| `widgets.json` for OpenBB | Omitted (not relevant on web) |
| `start.bat` | Already runs via Lovable preview |

All other architecture (modes, endpoints, color scales, overlays, particle animation, Beaufort scale, VFR/MVFR/IFR/LIFR) is preserved.

## API layer — server functions (`src/lib/weather/*.functions.ts`)

Each masterplan endpoint becomes a server function. Server-side fetch avoids CORS issues and lets us cache. Keys (`WAQI_TOKEN`, `IMD_KEY`) live in `process.env` only.

Ground (`ground.functions.ts`)
- `getGroundCurrent({ lat, lon })` → Open-Meteo current weather
- `getGroundForecast({ lat, lon })` → 7-day forecast
- `getGroundGrid()` → batched call for all `INDIA_CITIES` for marker layer
- `getGroundAlerts()` → IMD RSS warnings (server fetch + XML parse)
- `getAqi({ lat, lon })` → Open-Meteo Air Quality + WAQI fallback

Aviation (`aviation.functions.ts`)
- `getWindsAloft({ lat, lon })` → 10m/80m/120m/180m wind speed+dir
- `getCeiling({ lat, lon })` → cloud_low/mid/high + visibility + freezing level
- `getStability({ lat, lon })` → CAPE, lifted index
- `getMetar({ icao })` → aviationweather.gov METAR JSON
- `getSigmets()` → aviationweather.gov SIGMET GeoJSON over India bbox
- `getAirports()` → all `AVIATION_STATIONS` with VFR/MVFR/IFR/LIFR category

Marine (`marine.functions.ts`)
- `getWaves({ lat, lon })` → Open-Meteo Marine
- `getOceanCurrent({ lat, lon })`
- `getPorts()` → all `COASTAL_POINTS` with Beaufort category
- `getCyclones()` → IMD cyclone bulletin RSS
- `getTides({ port })` → tide predictions

Grid overlay (`grid.functions.ts`)
- `getOverlayGrid({ variable, bbox, resolution })` → returns a 2D grid of values for canvas interpolation; uses Open-Meteo's multi-location batching. Cached server-side (in-memory LRU) per `{variable, bbox, hour}` key.

Geocoding (`geo.functions.ts`)
- `geocode({ q })` → Nominatim search restricted to India
- `reverseGeocode({ lat, lon })`

Constants (`src/lib/weather/config.ts`)
- `INDIA_BOUNDS`, `INDIA_CITIES` (40+), `AVIATION_STATIONS` (all major ICAO), `COASTAL_POINTS` (all major ports), `SCALES`, Beaufort thresholds, VFR thresholds.

## Routes (TanStack file-based)

```
src/routes/
  __root.tsx               (shared layout, header, mode switcher)
  index.tsx                → redirect to /ground
  ground.tsx               → Ground mode
  aviation.tsx             → Aviation mode
  marine.tsx               → Marine mode
  about.tsx
```

Each mode route owns its overlay set, sidebar content, and forecast panel. The map component is shared.

## UI structure

- **Top bar**: logo + mode switcher (Ground / Aviation / Marine) + global search (Nominatim autocomplete) + GPS button.
- **Left sidebar (collapsible)**: location card (current conditions), mode-specific quick stats, layer toggles.
- **Main**: full-screen `react-leaflet` map, dark Carto base, India-bounds locked.
- **Right panel (collapsible)**: 7-day forecast (Ground), wind aloft profile (Aviation), wave/Beaufort + tide (Marine).
- **Bottom**: legend + color scale for active overlay.
- **Alert banner**: red bar at top when IMD warnings active.

## Map + overlay system

- `MapShell` component (react-leaflet): base layer (Carto Dark), India bbox lock, click-to-query handler, custom panes.
- `GridOverlay`: canvas layer that fetches `getOverlayGrid`, bilinear-interpolates between grid points, paints pixels per active `SCALE`.
- `WindParticleLayer`: Windy-style particle system. Use `leaflet-velocity` (canvas, GPU-friendly) seeded with Open-Meteo wind grid (u/v components computed from speed+dir). Used in Ground (10m), Aviation (80m/120m/180m selectable), Marine (wave direction).
- `CityMarkers`, `AirportMarkers`, `PortMarkers`: divIcon markers colored by category; click opens popup with full data.
- `SigmetLayer`, `CycloneLayer`: GeoJSON polygons / tracks.

## Navigator / live location

- "Use my location" button in top bar → `navigator.geolocation.getCurrentPosition` (client-only, gated by `useHydrated`).
- Pans map to user, drops a marker, opens sidebar with current conditions for that exact lat/lon (Ground/Aviation/Marine data for that point in the active mode).
- Continuous watch mode toggle (uses `watchPosition` while page is open).

## Phased delivery (matches masterplan phases)

1. **Phase 1 — Server fns + config**: all endpoints stubbed, returning real Open-Meteo data for Ground; Aviation/Marine endpoints scaffolded.
2. **Phase 2 — Map shell + routing + mode switcher**: full-screen Leaflet, dark theme, three routes, working geocoder + GPS.
3. **Phase 3 — Ground mode complete**: temp/rain/wind/pressure/clouds/UV/AQI overlays, wind particles, city markers, 7-day forecast, IMD alert banner.
4. **Phase 4 — Aviation mode complete**: winds aloft layer w/ altitude selector, ceiling/visibility/CAPE overlays, airport cards with VFR/MVFR/IFR/LIFR, METAR popup, SIGMET polygons, freezing level, turbulence index.
5. **Phase 5 — Marine mode complete**: wave height + direction (particles), swell vs wind-wave toggle, SST, port cards w/ Beaufort, cyclone tracker, tide table, coastal warnings.
6. **Phase 6 — Polish**: refined particle tuning, dark/light theme toggle, keyboard shortcuts (G/A/M to switch modes), share-by-URL (`?lat=&lon=&mode=&layer=`), legend animation, route lazy-loading.

Each phase ends with a usable build; we can ship after any phase.

## Design direction

Windy.com-inspired but Indian: dark slate base (`oklch(0.18 0.02 250)`), high-contrast accent gradient for active mode (saffron→white→green tri-stripe glow on the active mode tab), JetBrains Mono for numeric readouts, Space Grotesk for UI labels. Color scales come straight from the masterplan.

## Technical notes (for review)

- **No Python**: server functions handle every external call. Free APIs (Open-Meteo, Marine, AQI, Nominatim, aviationweather.gov, IMD RSS) are key-less. `WAQI_TOKEN` is the only optional secret — we'll skip it unless you want WAQI fallback.
- **Caching**: in-memory LRU on the server for grid overlays (TTL = 10 min, matching Open-Meteo hourly resolution). React Query on client with `staleTime: 5min`.
- **No DB needed** unless you later want saved locations / user accounts. Not enabling Lovable Cloud for this build.
- **Packages to add**: `leaflet`, `react-leaflet`, `leaflet-velocity`, `@types/leaflet`, `fast-xml-parser` (IMD RSS), `zod` (already present).
- **Bundle/runtime**: Leaflet is client-only — `MapShell` rendered inside `<ClientOnly>` to avoid SSR `window` errors. Server fns run on Cloudflare Workers; only Web `fetch` used.
- **Animated particles**: `leaflet-velocity` is the cleanest path; if you want a custom canvas implementation matching the masterplan's `WindParticleSystem` snippet exactly, we can swap it in Phase 6.

## Out of scope (call out explicitly)

- Native mobile app
- Push notifications for alerts (requires backend + service worker)
- Historical data / climatology charts
- User accounts / saved locations (would need Lovable Cloud)

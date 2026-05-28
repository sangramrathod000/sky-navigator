## Goal

Keep all current free APIs (Open-Meteo, Nominatim, aviationweather.gov, IMD RSS, WAQI) as the default data sources, and add a **Settings** panel where you can plug in your own private API keys (IMD API, Google Maps, and room for more later). When a private key is present, the app prefers it; otherwise it silently falls back to the free source.

## What gets built

### 1. Settings store (client-side, no backend secrets)
- New file `src/lib/settings/apiKeys.ts` — a tiny Zustand store persisted to `localStorage` under key `wx.apiKeys`.
- Shape:
  ```ts
  {
    imdApiKey?: string;
    imdApiBaseUrl?: string;   // optional, defaults to IMD public endpoint
    googleMapsApiKey?: string;
    waqiToken?: string;       // bonus slot, also free-tier
  }
  ```
- Helpers: `getApiKeys()`, `setApiKey(name, value)`, `clearApiKey(name)`, `hasKey(name)`.
- Keys live only in the browser (localStorage). They are sent per-request to our TanStack server functions as a typed `userKeys` payload — never persisted server-side, never logged.

### 2. Settings UI
- New route `src/routes/settings.tsx` — accessible from a gear icon added to the top bar in `WeatherApp.tsx`.
- Sections:
  1. **Private APIs** — cards for each provider with: label, description, "where to get this key" link, masked input (show/hide toggle), Save, Clear, and a green "Active" / gray "Using free fallback" status pill.
     - IMD API (key + optional base URL)
     - Google Maps Platform (key)
     - WAQI token (optional)
  2. **Data source status** — read-only list showing, for each feature (forecast, alerts, geocoding, map tiles, AQI), which provider is currently active.
  3. **Privacy note** — short paragraph clarifying keys are stored locally in your browser only.

### 3. Server-function changes (provider routing)
Each relevant server function gains an optional `userKeys` input field and picks the provider at runtime:

- `geo.functions.ts` → `searchPlaces` / `reverseGeocode`
  - If `userKeys.googleMapsApiKey` present → call Google Geocoding API via the user's key.
  - Else → current Nominatim path.
- `ground.functions.ts` → `getGroundAlerts`
  - If `userKeys.imdApiKey` present → call IMD API (using provided base URL or default).
  - Else → current IMD RSS parser.
- `ground.functions.ts` → `getAirQuality`
  - If `userKeys.waqiToken` present → WAQI with that token.
  - Else → Open-Meteo AQI (current behavior).
- Forecast, marine, aviation, winds aloft → unchanged (already free, no private equivalent requested).

All inputs validated with Zod; keys are never echoed back in responses or error messages.

### 4. Map tiles (Google Maps option)
- `MapShell.tsx` stays on Leaflet + CARTO dark tiles by default.
- If `googleMapsApiKey` is set in settings, swap the tile layer to Google Raster Tiles (via the Map Tiles API) using that key. No SDK swap, no rewrite — just a different `TileLayer` URL chosen at render time. Falls back automatically if the key is missing/invalid.

### 5. Wiring
- A small `useUserKeys()` hook reads the store and passes `userKeys` into every `useServerFn` call site that supports it (search bar, alerts panel, AQI panel).
- No env vars, no Lovable Cloud, no secrets tool — this is fully user-supplied at runtime.

## Out of scope
- Server-side storage of keys (would require auth + DB).
- Replacing aviationweather.gov / Open-Meteo forecast with paid equivalents.
- Validating keys by pinging the provider on save (can add later if you want).

## File checklist
- create `src/lib/settings/apiKeys.ts`
- create `src/routes/settings.tsx`
- edit `src/components/weather/WeatherApp.tsx` (gear icon + link)
- edit `src/components/weather/MapShell.tsx` (conditional Google tile layer)
- edit `src/lib/weather/geo.functions.ts` (Google geocoding branch)
- edit `src/lib/weather/ground.functions.ts` (IMD API + WAQI branches)
- edit `src/lib/weather/types.ts` (add `UserKeys` type)

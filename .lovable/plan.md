## Aviation flight-planning module

Add a dedicated flight-planning workflow to the existing **Aviation** mode. Users will pick an aircraft, build a route from airports/waypoints, see computed flight metrics, then enter a "live flying" view that follows progress along the route with weather + performance parameters.

---

### 1. Aircraft catalog

Create `src/lib/weather/aircraft.ts` with a typed catalog of common GA, turboprop, jet and helicopter models used in India:

```ts
{ id, name, category: "GA"|"Turboprop"|"Jet"|"Helo",
  cruiseKts, climbFpm, descentFpm, serviceCeilingFt,
  fuelBurnGph, fuelCapacityGal, range_nm, vne, vno,
  maxCrosswindKts, icingCapable, pressurized }
```

Models: C172, PA-28, DA40, C208 Caravan, King Air B200, ATR 72, Q400, A320, B737-800, Bell 407, AW139, helicopters, 

### 2. Flight-plan store

`src/lib/weather/flightPlan.ts` — small zustand/Context store holding:

- selected `aircraftId`
- `waypoints[]` — array of `{ id, ident, name, lat, lon, type: "airport"|"vor"|"fix"|"user", altitudeFt? }`
- derived `legs[]` — distance (nm, great-circle), magnetic bearing, ETE at cruise, fuel burn, cumulative time & fuel
- `totals` — distance, ETE, fuel required + 45-min reserve check

Pure functions for: haversine distance, initial bearing, magnetic variation approximation (IGRF lookup table for India bbox or simple constant), wind-corrected groundspeed (using closest winds-aloft sample).

### 3. Server function — winds-along-route

`getRouteWinds(waypoints, altitudeFt)` — for each leg midpoint, fetch winds at the chosen cruise altitude (reuse Open-Meteo pressure-level call from `getWindsAloft`). Returns headwind/tailwind component and crosswind per leg.

### 4. UI: Flight Plan panel

New collapsible right-hand panel (aviation mode only), opens via a "✈ Flight Plan" floating button on the map:

- **Aircraft picker** — dropdown of catalog with key specs preview
- **Cruise altitude** — slider 500–10000 ft snapped to the 7 levels we already fetch
- **Waypoint list** — add by clicking map / searching airport ICAO / picking VOR. Reorder, delete. Drag-to-reorder.
- **Leg table** — From → To, distance, true course, mag course, wind, GS, ETE, fuel
- **Totals card** — total distance, total ETE, fuel required, reserve OK indicator, max altitude vs ceiling
- **Warnings** — crosswind > aircraft limit, alt > service ceiling, fuel > capacity-reserve, icing risk if freezing level < cruise alt

### 5. Map integration

- Draw `Polyline` connecting waypoints (great-circle approximated by 32 segments per leg)
- Numbered waypoint markers
- Map-click in "add waypoint" mode appends a user waypoint
- Clicking an airport/VOR marker offers "Add to flight plan"

### 6. Live-flying view

"▶ Start flight" button switches the right panel into a live HUD:

- Simulated progress along the route at `cruiseKts` (×N speed multiplier slider) — purely client-side timer
- Position marker glides along the polyline
- HUD shows: current waypoint, next waypoint, distance to next, time to next, ETA destination, current altitude, GS (cruise ± wind component at current leg), heading, fuel remaining, fuel flow, OAT (from winds-aloft temperature at altitude), wind, crosswind component vs nearest runway
- Auto-pans map to follow position
- "Pause / Reset" controls

### 7. Persistence

Save current flight plan + selected aircraft to `localStorage` under `trilok.flightPlan.v1` so a reload restores it.

---

### Technical notes

- All math is pure TS in `src/lib/weather/flightMath.ts` (haversine, bearing, wind triangle solving for ground speed/heading).
- The live HUD uses `requestAnimationFrame` + a `useRef` start-time, not setInterval, to stay smooth.
- Reuse existing `getWindsAloft` server fn — no new external API needed.
- Aircraft catalog is static (no backend). Future: let users add custom aircraft.
- Polyline uses `react-leaflet` `Polyline` already shipped with the leaflet bundle.

### Files added

- `src/lib/weather/aircraft.ts`
- `src/lib/weather/flightMath.ts`
- `src/lib/weather/flightPlan.ts` (store + hook)
- `src/components/weather/FlightPlanPanel.tsx`
- `src/components/weather/LiveFlightHUD.tsx`
- `src/components/weather/RouteLayer.tsx` (Polyline + numbered markers)

### Files edited

- `src/lib/weather/aviation.functions.ts` — add `getRouteWinds`
- `src/components/weather/WeatherApp.tsx` — mount FlightPlanPanel / LiveFlightHUD when `mode === "aviation"`, add floating "✈ Flight Plan" button
- `src/components/weather/MapShell.tsx` — render `<RouteLayer />` and support add-waypoint click mode

### Out of scope (can come later)

- Real NOTAM / TFR overlays
- Filing a flight plan with AAI
- Multi-aircraft fleet management
- Weight & balance calculator
- Vertical profile chart
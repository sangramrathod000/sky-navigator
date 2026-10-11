# MERGE PROGRESS (git merge origin/main into audit-fixes)
State at last update: ALL conflict hunks edited on disk EXCEPT AircraftParametersPanel.tsx (needs `git checkout --theirs`). Nothing `git add`ed or committed yet; typecheck/build NOT yet run on the merged tree.
Backup of pre-merge folder: D:\Sky Navigator\sky-navigator-BACKUP. Abort: git merge --abort.

## RESOLVED (by Claude, 2026-10-10)
- AndroidManifest.xml: union (GitHub permissions + networkSecurityConfig; ours cleartext=false, allowBackup=false). network_security_config.xml only allows cleartext for local dev hostnames: OK.
- capacitor.config.ts: GitHub config + CapacitorHttp; env var CAP_SERVER_URL; no server url by default; appName stays "Trilok".
- package.json: union of deps (keep-awake, sqlite, filesystem, local-notifications, share, geolocation ^8.2.3...).
- public/sw.js: rewritten, no API caching, no radar/satellite tile caching.
- ActualFlightHUD.tsx: our GPS-loss/NO DATA/useRouteProgress + GitHub MSA & boundary alerts (MSA alert only with usable GPS fix, text says WGS84 not MSL).
- DirectToPanel.tsx: kept GitHub isMobile; DROPPED GitHub's `eteH` (it divided by wind speed = DT-01). If typecheck says eteH is used, use ground speed (fp.aircraft cruise or GPS GS), never wind speed.
- FlightPlanPanel.tsx, LiveFlightHUD.tsx, WeatherApp.tsx asides: our <1100 px overlay classes kept.
- WeatherLayerPanel.tsx: GitHub "Flight History Tracks" toggle + our availableOverlays list.
- apiKeys.ts: GitHub openaipKey field kept. settings.tsx: ours disabled={!ready} + GitHub async onSave.
- __root.tsx: GitHub PROD/dev service-worker logic + our "never inside Capacitor" guard.
- RouteLayer.tsx: our route/waypoint click menu + GitHub routeWidth/color/opacity/aircraftSize + SIM label.
- MapShell.tsx: GitHub drawing tools/custom markers/real airports/OWM layers + our onRouteClick/onRouteWaypointClick; useServerFn from "@/lib/clientFn"; airport category default changed from "VFR" to null; category colour default grey.
- WeatherApp.tsx: imports union (tracks, DrawingShape, isPointInPolygon...), isMounted + offline cache state, customMarkers prop + our route menu.

## MUST DO NEXT (owner runs in PowerShell, in the project folder)
git checkout --theirs src/components/weather/AircraftParametersPanel.tsx
git grep -nE "^(<<<<<<<|=======|>>>>>>>)"        (must print nothing)
npm install
npm run typecheck
npm run build
Then: git add -A ; git commit -m "Merge origin/main into audit-fixes"

## KNOWN SAFETY PROBLEMS BROUGHT IN BY GITHUB (not yet fixed; audit them next)
1. AircraftParametersPanel.tsx (theirs version): `terrainHeight = 2400` fake terrain + "Mini-Terrain awareness" box (APP-01); simulated fuel `useState(42)` / fuelRemaining ticking down and "LOW FUEL ... DIVERT IMMEDIATELY" (APP-02/03); weights ratio "Thrust Margin" estimates. Must show NO DATA / remove or label as simulation. Our APP-01..04 fixes were applied to the old simulated panel version and are superseded.
2. MapShell.tsx: generateMockNotams() and generateMockWarnings() still exist (fake NOTAMs/warnings, MAP-01/02, AB-03). Remove them and every use; show "NOTAMs: NOT AVAILABLE".
3. MapShell/AirportMarker: any other `?? "VFR"`/green defaults for missing flight category; getReal* functions in aviation.functions.ts (new from GitHub) need the SRV-05 "no `?? 0`" and NO DATA treatment, and must use fetchT/clientFn (check imports!).
4. settings.tsx imports `saveOpenAipKeyToServer` from aviation.functions: with the client-only architecture there is no server; store the key on device only (Capacitor Preferences) and use it client-side.
5. New GitHub features not yet audited: SQLite DB layer + Data tab, tracks (src/lib/weather/tracks), drawing tools, custom markers, local notifications, Share/Filesystem plugins, ACCESS_BACKGROUND_LOCATION + foreground service permissions (needs a justification/foreground service or remove them).
6. Re-check: `grep -rn "@tanstack/react-start" src` (must only be allowed where intended), `grep -rn "randomUUID" src` (use newId() from src/lib/id.ts), `grep -rn "?? 0" src/lib/weather/*.functions.ts`.

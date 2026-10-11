## Goal
Make Trilok build and run as a native Android app (APK/AAB) using the existing Capacitor setup, and lock down the config so `npx cap sync android` + Android Studio produces a shippable binary.

## Current state
- Capacitor is already wired: `capacitor.config.ts`, `android/` project, SQLite/Geolocation/Notifications plugins, `PermissionGate`, AndroidManifest with location/notifications/storage/foreground-service permissions.
- Problem: `capacitor.config.ts` points `server.url` at a dev LAN IP (`http://10.93.118.177:8080`) with `cleartext: true`. That makes the installed APK a thin shell over your laptop — it won't work off your network and will be rejected for release.
- `webDir` is `dist/client`, but TanStack Start's SSR build doesn't emit a plain static SPA there by default — we need a client-only build path for Capacitor.
- No app icons / splash assets generated, no signing config, no release build type hardening.

## Plan

### 1. Static client build for Capacitor
- Add a Capacitor-specific build script (`build:capacitor`) that runs Vite in SPA/client mode and outputs to `dist/client` (no SSR server bundle needed on-device).
- Add a tiny `index.html` fallback / ensure the router boots purely client-side when `window.Capacitor` is present (no SSR calls, no server functions at first paint — those already require network anyway; guard loaders so offline cold-start renders the shell).
- Confirm `vite.config.ts` allows a client-only build target without breaking the existing SSR dev flow.

### 2. Fix `capacitor.config.ts` for shippable builds
- Remove `server.url` and `cleartext` for release; keep them behind an env flag so you can still live-reload during dev (`CAP_SERVER_URL`).
- Add `android.allowMixedContent: false`, `webContentsDebuggingEnabled: false` in release, `backgroundColor` matching splash.
- Keep `appId: com.skynavigator.app`, rename `appName` to "Trilok" (matches in-app branding) and update `android/app/src/main/res/values/strings.xml`.

### 3. Android project hardening
- `android/app/build.gradle`: bump `versionCode`/`versionName`, enable `minifyEnabled true` + `shrinkResources true` for release with the shipped `proguard-rules.pro` (add Capacitor + SQLite keep rules).
- Ensure `compileSdk`/`targetSdk` = 34 (Play Store requirement) in `android/variables.gradle`.
- Add network security config that disallows cleartext in release (`res/xml/network_security_config.xml`) and reference it from the manifest `<application>`.
- Confirm `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`, background-location rationale strings.

### 4. App identity + assets
- Generate launcher icons and splash via `@capacitor/assets` from a single 1024×1024 Trilok logo (I'll add a placeholder in `resources/` and wire the npm script).
- Configure `@capacitor/splash-screen` (already implied by permissions) with dark background matching the ops-center theme; auto-hide after first paint.

### 5. Runtime guards for on-device
- Wrap every `createServerFn` caller in a "requires network" check; when `navigator.onLine === false` fall back to cached data from the SQLite repo (`weather_cache`, `attachments`, `flight_plans`) — infrastructure already exists, this just plugs it in for the cold-start path.
- Ensure `openDb()` is awaited before `PermissionGate` decides visibility (already close — verify no race).
- Force `StatusBar` style dark and lock orientation to portrait+landscape sensor.

### 6. Build + run instructions (documented in `README-android.md`)
- `bun run build:capacitor`
- `npx cap sync android`
- `npx cap open android` → Android Studio → Run (debug) or Build > Generate Signed Bundle (release).
- Signing: create `android/keystore.properties` (git-ignored) with keystore path/alias/passwords; `build.gradle` reads it for the `release` signingConfig. I'll add the gradle wiring and the `.gitignore` entry, but you generate the keystore locally with `keytool`.

## Technical details
- Files to add: `resources/icon.png` (placeholder), `resources/splash.png`, `android/app/src/main/res/xml/network_security_config.xml`, `README-android.md`, gradle keystore block.
- Files to edit: `capacitor.config.ts`, `package.json` (scripts + `@capacitor/assets` devDep), `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`, `android/variables.gradle`, `android/app/src/main/res/values/strings.xml`, `vite.config.ts` (client-only mode flag), `src/components/weather/WeatherApp.tsx` (offline cold-start guard).
- New npm deps: `@capacitor/assets` (dev), `@capacitor/splash-screen`, `@capacitor/status-bar`, `@capacitor/app` (runtime).
- No changes to server functions or business logic.

## Out of scope
- Publishing to Play Store (account, listing, screenshots).
- Actually generating the signing keystore (must be done on your machine so the private key never leaves it).
- iOS build.

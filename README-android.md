# Trilok / Sky Navigator — Android build

This project ships with a Capacitor Android wrapper. Trilok is a TanStack Start
(SSR) app, so the Android app runs as a native WebView shell that either loads
the hosted web app or serves a bundled build.

## Prerequisites (once)

1. Install **Android Studio** (Giraffe or newer) and open it once so the SDK
   downloads.
2. Install **JDK 21** (Android Studio bundles one; the Gradle wrapper expects
   Java 21).
3. From this project directory: `bun install` (or `npm install`).

## Choose how the app loads its web content

The APK needs to know where to fetch the UI. Set `CAP_SERVER_URL` before
running `cap sync`:

| Scenario | `CAP_SERVER_URL` |
|---|---|
| Live-reload from your laptop while developing | `http://<your-lan-ip>:8080` (start `bun dev` first) |
| Release build against the published Lovable URL | `https://<your-project>.lovable.app` |
| Release build against a custom domain | `https://app.example.com` |
| Leave unset | WebView tries bundled `dist/client` assets (only works once you wire a static SPA build) |

Cleartext HTTP is auto-enabled only when the URL starts with `http://` and the
host is in the LAN allowlist (`network_security_config.xml`).

## Build & run — debug

```bash
CAP_SERVER_URL="https://your-project.lovable.app" bun run cap:sync
bun run android:open
```

In Android Studio press **Run ▶** with a connected device or emulator.

## Build & run — release (signed AAB)

1. Create a signing keystore once:
   ```bash
   keytool -genkey -v -keystore ~/trilok-release.jks \
     -keyalg RSA -keysize 2048 -validity 10000 -alias trilok
   ```
2. Create `android/keystore.properties` (git-ignored):
   ```
   storeFile=/absolute/path/to/trilok-release.jks
   storePassword=…
   keyAlias=trilok
   keyPassword=…
   ```
3. Build:
   ```bash
   CAP_SERVER_URL="https://your-project.lovable.app" bun run cap:sync
   cd android && ./gradlew bundleRelease
   ```
   The signed AAB lands at `android/app/build/outputs/bundle/release/app-release.aab`.

## App identity

- Package: `com.skynavigator.app`
- Display name: **Trilok** (`android/app/src/main/res/values/strings.xml`)
- Version: `versionCode` / `versionName` in `android/app/build.gradle` — bump
  both before each Play Store upload.

## Permissions

Requested at first launch by `PermissionGate`:

- Fine + coarse + background location (aircraft position, tracking with screen off)
- Post notifications (proximity alerts)
- Media / Files (attach approach plates, backups)

Declared in `AndroidManifest.xml` alongside `FOREGROUND_SERVICE_LOCATION` and
`WAKE_LOCK` so background tracking survives screen-off.

## Data storage

SQLite via `@capacitor-community/sqlite` (WAL mode on Android). Backups can be
exported/imported from **Settings → Data & Permissions**.

## Regenerating launcher icons / splash (optional)

```bash
bunx @capacitor/assets generate --android
```
Point it at `resources/icon.png` (1024×1024) and `resources/splash.png` (2732×2732).

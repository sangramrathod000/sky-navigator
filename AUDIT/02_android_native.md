# 02 — ANDROID NATIVE (Capacitor 8 wrapper)

Audited: 2026-10-10 | Files: AndroidManifest.xml, MainActivity.java, app/build.gradle, android/build.gradle, variables.gradle, gradle.properties, styles.xml, strings.xml, activity_main.xml, file_paths.xml, proguard-rules.pro, capacitor.*.gradle
Toolchain seen: AGP 8.13.0, compileSdk/targetSdk 36, minSdk 24 (Android 7.0), Java 21, Capacitor 8.3.x

---

## AND-01 — P0 — No location permission declared; GPS can never work on the device
- File: `android/app/src/main/AndroidManifest.xml` (only `INTERNET` permission present)
- Problem: Flight HUD / proximity alerts / "my position" need `navigator.geolocation`. Without `ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION` in the manifest, Android refuses location to the WebView at all (no permission prompt is even shown). Every location feature is dead on a real phone.
- Fix: Add inside `<manifest>`:
  ```xml
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
  <uses-feature android:name="android.hardware.location.gps" android:required="false" />
  ```
  AND install `@capacitor/geolocation` and use it instead of raw `navigator.geolocation` (it triggers the runtime permission dialog). See CFG-03, 09_offline_storage.md (geolocation.ts).
- Status: OPEN

## AND-02 — P0 — Cleartext (HTTP) traffic allowed for the whole app
- File: `AndroidManifest.xml` `android:usesCleartextTraffic="true"`
- Problem: Paired with CFG-01. Any HTTP request (including weather data if an API is called over http) can be read/modified on the network. For safety data (weather/NOTAM-like), tampering is a real risk.
- Fix: Set to `false` for release. If dev live-reload is needed, use a debug-only `src/debug/AndroidManifest.xml` + `network_security_config` that allows only the dev IP.
- Status: OPEN

## AND-03 — P1 — `allowBackup="true"` leaks app data (incl. any stored API keys)
- File: `AndroidManifest.xml`
- Problem: Android auto-backs up WebView localStorage / IndexedDB to the user's Google account and allows `adb backup`. `src/lib/settings/apiKeys.ts` stores API keys client-side (check 09) so keys are exposed.
- Fix: `android:allowBackup="false"` and add `android:dataExtractionRules` / `fullBackupContent` exclusions.
- Status: OPEN

## AND-04 — P1 — Release build is unminified, unsigned, version fixed at 1
- File: `android/app/build.gradle`
- Problem: `minifyEnabled false`; no `signingConfigs`; `versionCode 1 / versionName "1.0"`. Cannot publish an update and cannot install a release APK.
- Fix: Add release signing config reading from `keystore.properties` (git-ignored); bump versionCode each release; consider enabling R8 once the app is bundled (`minifyEnabled true`, keep Capacitor rules).
- Status: OPEN

## AND-05 — P1 — App theme is a LIGHT theme with an action bar for a dark cockpit app
- File: `styles.xml`
- Problem: `AppTheme` parent = `Theme.AppCompat.Light.DarkActionBar`. The web UI is dark (manifest bg #020617). On launch/rotation/overscroll and behind system bars you get white flashes; status/navigation bars are white with dark icons. Bad in night flying (loss of night vision) — a real aviation human-factors issue.
- Fix: Use `Theme.AppCompat.DayNight.NoActionBar` or a forced dark theme; set `android:statusBarColor`, `android:navigationBarColor` to the app background; set WebView background color via `capacitor.config.ts` (`backgroundColor: '#020617'`) and the Capacitor `StatusBar` plugin; set `windowLightStatusBar=false`.
- Status: OPEN

## AND-06 — P1 — No edge-to-edge / safe-area handling for Android 15/16 (targetSdk 36)
- Problem: With targetSdk 35+ edge-to-edge is enforced; the WebView draws behind status bar, nav bar and display cutouts. The web layer must use `env(safe-area-inset-*)` and `viewport-fit=cover` (check `__root.tsx` in 04). Otherwise top controls sit under the status bar and bottom controls under the gesture bar.
- Status: OPEN (cross-check 04_shell_routes_styles.md and 10_mobile_ux_design.md)

## AND-07 — P1 — Screen can sleep during flight HUD; no keep-awake, no orientation policy
- Problem: No `FLAG_KEEP_SCREEN_ON` / plugin. Phone locks mid-flight and (when GPS watch is in WebView) location updates stop. No `android:screenOrientation` policy / no `@capacitor/screen-orientation`; tablets in cockpit mounts rely on landscape.
- Fix: `@capacitor-community/keep-awake`; call enable when HUD active. Handle `configChanges` already declared (good).
- Status: OPEN

## AND-08 — P2 — `file_paths.xml` exposes all external storage
- File: `res/xml/file_paths.xml` `<external-path name="my_images" path="." />`
- Problem: Template default; grants FileProvider access to the whole shared storage root. Not exploitable unless the app shares URIs, but least-privilege violation.
- Fix: Limit to the specific sub-folder used for attachments/exports or remove the provider if unused.
- Status: OPEN

## AND-09 — P2 — No network security config (no certificate/host pinning, no domain whitelist)
- Fix: Add `res/xml/network_security_config.xml` with `cleartextTrafficPermitted="false"` base config; referenced from `<application android:networkSecurityConfig=...>`.
- Status: OPEN

## AND-10 — P2 — Gradle JVM heap small for AGP 8.13 + Capacitor 8
- File: `gradle.properties` `org.gradle.jvmargs=-Xmx1536m`
- Fix: `-Xmx3g -Dfile.encoding=UTF-8`; add `org.gradle.caching=true`, `org.gradle.parallel=true`. Requires JDK 21 (capacitor.build.gradle sets Java 21) — document in README.
- Status: OPEN

## AND-11 — P3 — `google-services` classpath declared but no google-services.json (harmless; build prints info only)
- Status: OPEN

## AND-12 — P3 — Back button / app-lifecycle handling absent
- Problem: No `@capacitor/app` listener; hardware Back exits the app (singleTask) from the map screen, instead of closing open panels first.
- Status: OPEN

## AND-13 — INFO — Native side is otherwise stock Capacitor
- MainActivity is empty `BridgeActivity` (fine). Splash drawables present for all densities. No custom native code to audit.

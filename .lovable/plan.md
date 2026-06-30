
# Crash-Proof On-Device Database + Android Permissions

Goal: every piece of user data (flight plans, routes, attachments, settings, telemetry logs, cached weather, API keys) is stored in the Android app's private storage using a real database, survives crashes/upgrades/offline use, and is requested through a clean first-run permission flow.

## 1. Storage engine

Use **SQLite via `@capacitor-community/sqlite`** as the single source of truth on Android, with a thin web fallback so dev preview keeps working.

- Android: native SQLite file in app-private storage (`/data/data/com.skynavigator.app/databases/`) — survives crashes, app kills, reboots; not visible to other apps.
- Web/dev: `jeep-sqlite` wasm shim (already supported by the plugin) so the same code runs in the Lovable preview.
- Optional **encryption at rest** using the plugin's SQLCipher mode; passphrase generated once and stored in Android Keystore via `capacitor-secure-storage-plugin`.

Why not just localStorage? It's ~5 MB, synchronous, wiped by Android when low on space, and corrupts silently. SQLite is transactional and durable.

## 2. Schema (v1)

One DB file `trilok.db`, versioned migrations:

```text
settings(key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER)
api_keys(name TEXT PRIMARY KEY, value TEXT)            -- mirrored to secure storage
flight_plans(id TEXT PK, name, aircraft_id, created_at, updated_at, payload JSON)
waypoints(id TEXT PK, plan_id FK, seq INT, ident, name, lat, lon, alt)
attachments(id TEXT PK, owner_key TEXT, name, kind, mime, size,
            blob BLOB, note, added_at)                 -- replaces localStorage cap
flight_history(id TEXT PK, started_at, ended_at, aircraft_id, summary JSON)
flight_track(id INTEGER PK, history_id FK, ts, lat, lon, alt, gs, hdg)
wx_cache(url TEXT PK, fetched_at INTEGER, expires_at INTEGER, body TEXT)
crash_log(id INTEGER PK, at INTEGER, label, message, stack)
kv(key TEXT PK, value TEXT)                            -- generic small state
schema_meta(version INT)
```

Indexes on `waypoints(plan_id, seq)`, `flight_track(history_id, ts)`, `wx_cache(expires_at)`, `attachments(owner_key)`.

## 3. Migrations & integrity

- `src/lib/db/migrations/` holds ordered SQL files (`001_init.sql`, `002_…`).
- On boot the DB layer checks `schema_meta.version` and runs missing migrations inside a transaction. Failure rolls back and surfaces a recoverable error (no crash).
- Run `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL`, `PRAGMA foreign_keys=ON`. WAL = no corruption on power loss.
- Nightly `PRAGMA wal_checkpoint(TRUNCATE)` and `PRAGMA integrity_check` on app start; if integrity fails, auto-restore latest backup (see §6) instead of throwing.

## 4. Data-access layer (uncrashable)

`src/lib/db/index.ts` exposes a typed repository API (`db.flightPlans.list()`, `db.attachments.add(...)`, etc.). Rules:

- Every call wrapped in `try/catch`; errors logged to `crash_log` and surfaced as a typed `Result<T, DbError>` — never thrown to React render.
- All multi-row writes go through `db.transaction(async tx => …)` so a mid-write crash leaves no partial state.
- One global mutex serializes writes (SQLite single-writer model) to avoid `database is locked` on Android.
- All reads go through TanStack Query with `networkMode: "always"` and `gcTime: Infinity`, so UI stays mounted even when DB is briefly busy.

## 5. Migration of existing browser state

One-shot importer on first launch of the native build:

- Read existing `localStorage` keys (`skyNav.attachments.v1`, `trilok.*`, `apiKeys`, plan-panel persisted state, etc.).
- Insert into the new tables inside a single transaction.
- Mark `kv['migration.v1'] = done` so it never re-runs.
- Keep the existing `usePersistedState` web fallback unchanged; on native it transparently reads/writes `kv`.

## 6. Backups

- Weekly + on-demand export: `trilok-backup-YYYYMMDD.db` written to app-private `Documents/` via `@capacitor/filesystem`.
- "Export / Import" buttons in Settings → Data. Import validates schema_meta before swapping the live DB.
- Optional user-triggered share to Drive/email via `@capacitor/share` (no automatic cloud sync in v1).

## 7. Android permission bootstrapper

New `src/lib/native/permissions.ts` plus a first-run modal `PermissionGate.tsx`. On native (`Capacitor.isNativePlatform()`), before the app shell mounts:

1. **Location** — `@capacitor/geolocation` `requestPermissions({ permissions: ['location'] })`. Required for Navigator + Actual Flight.
2. **Background location** (Android 10+) — requested separately and only when the user enables actual-flight tracking, with an in-app explainer screen (Play Store policy requirement).
3. **Storage / Photos** — `@capacitor/filesystem` + `@capacitor/camera` for attachment uploads (approach plates). Android 13+ uses scoped `READ_MEDIA_IMAGES` / `READ_MEDIA_VISUAL_USER_SELECTED`.
4. **Notifications** (Android 13+) — `@capacitor/local-notifications` for proximity / weather alerts.
5. **Network state** — no runtime prompt, just `ACCESS_NETWORK_STATE` in manifest.
6. Manifest also adds `INTERNET` (already present), `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `POST_NOTIFICATIONS`, `READ_MEDIA_IMAGES`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `WAKE_LOCK`.

UX rules:

- Show purpose-strings BEFORE the OS prompt ("Trilok needs your location to show winds at your aircraft position").
- Each permission is independently skippable; the app keeps working with reduced features and the gate can be re-opened from Settings → Permissions.
- Status cached in `kv` so we don't re-prompt on every launch.

## 8. Crash protection around native bridges

- Wrap every Capacitor call in a helper that resolves to `{ ok, value | error }` — never lets a rejected promise bubble into React.
- Global `window.onerror` + `unhandledrejection` writes to `crash_log` (already partially done) AND now also into the SQLite `crash_log` table for post-mortem on device.
- Existing `ErrorBoundary` stays; add a "Send diagnostics" button that exports `crash_log` as JSON.

## 9. Settings → Data tab

New section in `/settings`:

- DB size, row counts per table, last backup time.
- Buttons: Export backup, Import backup, Vacuum, Reset (with confirm).
- Permissions status list with re-request buttons.

## 10. Phased delivery

1. **Plumbing** — install `@capacitor-community/sqlite` + `capacitor-secure-storage-plugin`; add DB layer, migrations, web shim, repository API, unit-style smoke tests.
2. **Migrate features** — switch attachments, flight plans/history, persisted UI state, api keys, wx cache to repos. Remove the 4.5 MB localStorage cap.
3. **Permissions gate** — manifest entries, `PermissionGate.tsx`, settings panel.
4. **Backups + diagnostics** — export/import, integrity check, crash-log viewer.
5. **Hardening** — WAL checkpoints, auto-recovery from corrupt DB, optional SQLCipher.

## Technical notes

- Packages to add: `@capacitor-community/sqlite`, `jeep-sqlite`, `capacitor-secure-storage-plugin`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/local-notifications` (geolocation + camera already implied by current features).
- No server changes required; this is fully on-device. Lovable Cloud is not enabled and isn't needed for this plan.
- Web preview keeps working through `jeep-sqlite`; the same repository API serves both runtimes so no component code needs platform branches.

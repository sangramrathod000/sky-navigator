// Ordered schema migrations. Each entry is run inside a transaction.
// Append-only: never modify or remove a past migration.

export interface Migration {
  version: number;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS schema_meta (
        version INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv (
        key   TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS settings (
        key        TEXT PRIMARY KEY,
        value      TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        name  TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS flight_plans (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        aircraft_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload    TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS waypoints (
        id      TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL,
        seq     INTEGER NOT NULL,
        ident   TEXT,
        name    TEXT,
        lat     REAL NOT NULL,
        lon     REAL NOT NULL,
        alt     REAL,
        FOREIGN KEY(plan_id) REFERENCES flight_plans(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_waypoints_plan_seq ON waypoints(plan_id, seq);

      CREATE TABLE IF NOT EXISTS attachments (
        id         TEXT PRIMARY KEY,
        owner_key  TEXT NOT NULL,
        name       TEXT NOT NULL,
        kind       TEXT NOT NULL,
        mime       TEXT NOT NULL,
        size       INTEGER NOT NULL,
        data_url   TEXT NOT NULL,
        note       TEXT,
        added_at   INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_key);

      CREATE TABLE IF NOT EXISTS flight_history (
        id         TEXT PRIMARY KEY,
        started_at INTEGER NOT NULL,
        ended_at   INTEGER,
        aircraft_id TEXT,
        summary    TEXT
      );
      CREATE TABLE IF NOT EXISTS flight_track (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        history_id TEXT NOT NULL,
        ts         INTEGER NOT NULL,
        lat        REAL NOT NULL,
        lon        REAL NOT NULL,
        alt        REAL,
        gs         REAL,
        hdg        REAL,
        FOREIGN KEY(history_id) REFERENCES flight_history(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_track_history_ts ON flight_track(history_id, ts);

      CREATE TABLE IF NOT EXISTS wx_cache (
        url        TEXT PRIMARY KEY,
        fetched_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        body       TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wx_expires ON wx_cache(expires_at);

      CREATE TABLE IF NOT EXISTS crash_log (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        at      INTEGER NOT NULL,
        label   TEXT,
        message TEXT,
        stack   TEXT
      );
    `,
  },
];

export const CURRENT_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

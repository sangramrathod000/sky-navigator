/**
 * SQLite bootstrap for Trilok / Sky Navigator.
 *
 * Works in three runtimes:
 *  - SSR (Node, during prerender): refuses to open; callers must guard.
 *  - Browser / Lovable preview: uses jeep-sqlite (wasm + IndexedDB persistence).
 *  - Capacitor Android: uses native @capacitor-community/sqlite.
 *
 * Single shared connection. A serialized write mutex prevents "database is locked".
 * All errors are caught and never thrown to React render.
 */

import { MIGRATIONS, CURRENT_SCHEMA_VERSION } from "./migrations";

const DB_NAME = "trilok";
const DB_VERSION = 1; // capacitor-sqlite's own schema-version (not our migrations)

export type SqlValue = string | number | null;

export interface DbHandle {
  query<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  exec(sqlBatch: string): Promise<void>;
  transaction<T>(fn: (tx: DbHandle) => Promise<T>): Promise<T>;
}

let openPromise: Promise<DbHandle | null> | null = null;
let writeChain: Promise<unknown> = Promise.resolve();

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeChain.then(fn, fn);
  // Swallow the rejection in the chain so one failure doesn't poison subsequent writes.
  writeChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** Lazy-open the database. Returns null in SSR. */
export function openDb(): Promise<DbHandle | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!openPromise) {
    openPromise = bootstrap().catch((err) => {
      console.error("[db] bootstrap failed", err);
      openPromise = null;
      return null;
    });
  }
  return openPromise;
}

async function bootstrap(): Promise<DbHandle> {
  const [{ CapacitorSQLite, SQLiteConnection }, { Capacitor }] = await Promise.all([
    import("@capacitor-community/sqlite"),
    import("@capacitor/core"),
  ]);
  const isNative = Capacitor.isNativePlatform();
  const sqlite = new SQLiteConnection(CapacitorSQLite);

  if (!isNative) {
    // Web: register jeep-sqlite custom element and back it with IndexedDB.
    const { defineCustomElements } = await import("jeep-sqlite/loader");
    await defineCustomElements(window);

    if (!document.querySelector("jeep-sqlite")) {
      const el = document.createElement("jeep-sqlite");
      document.body.appendChild(el);
    }
    // Wait for the element to be defined and ready.
    await customElements.whenDefined("jeep-sqlite");
    await sqlite.initWebStore();
  }

  // Avoid "already in connection" on hot-reload.
  try {
    const ret = await sqlite.checkConnectionsConsistency();
    const exists = (await sqlite.isConnection(DB_NAME, false)).result;
    if (ret.result && exists) {
      await sqlite.closeConnection(DB_NAME, false);
    }
  } catch {
    /* ignore */
  }

  const conn = await sqlite.createConnection(DB_NAME, false, "no-encryption", DB_VERSION, false);
  await conn.open();
  await conn.execute("PRAGMA foreign_keys = ON;");
  if (isNative) {
    // WAL is native-only; jeep-sqlite ignores or warns.
    try {
      await conn.execute("PRAGMA journal_mode = WAL;");
      await conn.execute("PRAGMA synchronous = NORMAL;");
    } catch {
      /* ignore */
    }
  }

  const handle: DbHandle = {
    async query<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []) {
      const res = await conn.query(sql, params as never);
      return (res.values ?? []) as T[];
    },
    async run(sql, params = []) {
      await withWriteLock(() => conn.run(sql, params as never));
      if (!isNative) {
        // Persist web-store after every write.
        try {
          await sqlite.saveToStore(DB_NAME);
        } catch {
          /* ignore */
        }
      }
    },
    async exec(sqlBatch) {
      await withWriteLock(() => conn.execute(sqlBatch));
      if (!isNative) {
        try {
          await sqlite.saveToStore(DB_NAME);
        } catch {
          /* ignore */
        }
      }
    },
    async transaction<T>(fn: (tx: DbHandle) => Promise<T>) {
      return withWriteLock(async () => {
        await conn.execute("BEGIN");
        try {
          const result = await fn(handle);
          await conn.execute("COMMIT");
          if (!isNative) {
            try {
              await sqlite.saveToStore(DB_NAME);
            } catch {
              /* ignore */
            }
          }
          return result;
        } catch (e) {
          try {
            await conn.execute("ROLLBACK");
          } catch {
            /* ignore */
          }
          throw e;
        }
      });
    },
  };

  await runMigrations(handle);
  return handle;
}

async function runMigrations(db: DbHandle): Promise<void> {
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_meta (version INTEGER NOT NULL);`);
  const rows = await db.query<{ version: number }>(`SELECT version FROM schema_meta LIMIT 1;`);
  const current = rows[0]?.version ?? 0;
  if (current >= CURRENT_SCHEMA_VERSION) return;

  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      if (current === 0 && m.version === MIGRATIONS[0].version) {
        await tx.run(`INSERT INTO schema_meta(version) VALUES (?);`, [m.version]);
      } else {
        await tx.run(`UPDATE schema_meta SET version = ?;`, [m.version]);
      }
    });
  }
}

/** True when the database has been booted and is usable. */
export async function dbReady(): Promise<boolean> {
  const db = await openDb();
  return !!db;
}

/** Last-resort logger: persists crash info to SQLite so it survives restart. */
export async function logCrash(label: string, error: unknown): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    const msg = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack ?? null : null;
    await db.run(`INSERT INTO crash_log(at,label,message,stack) VALUES (?,?,?,?);`, [
      Date.now(),
      label,
      msg,
      stack,
    ]);
  } catch {
    /* never throw */
  }
}

/**
 * High-level repository API. Every method is safe to call from React render —
 * errors are caught, logged to `crash_log`, and returned as a typed Result.
 *
 * In SSR or when the DB fails to open, mutating calls become no-ops and
 * reads return empty arrays / null.
 */

import { openDb, logCrash, type DbHandle, type SqlValue } from "./sqlite";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

async function safe<T>(label: string, fn: (db: DbHandle) => Promise<T>): Promise<Result<T>> {
  try {
    const db = await openDb();
    if (!db) return { ok: false, error: "db-unavailable" };
    const value = await fn(db);
    return { ok: true, value };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[db:${label}]`, e);
    void logCrash(`db:${label}`, e);
    return { ok: false, error: msg };
  }
}

// ---------- key/value ----------

export const kv = {
  async get(key: string): Promise<string | null> {
    const r = await safe("kv.get", async (db) => {
      const rows = await db.query<{ value: string | null }>(
        `SELECT value FROM kv WHERE key = ?;`,
        [key],
      );
      return rows[0]?.value ?? null;
    });
    return r.ok ? r.value : null;
  },
  async set(key: string, value: string): Promise<void> {
    await safe("kv.set", (db) =>
      db.run(
        `INSERT INTO kv(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
        [key, value],
      ),
    );
  },
  async remove(key: string): Promise<void> {
    await safe("kv.del", (db) => db.run(`DELETE FROM kv WHERE key = ?;`, [key]));
  },
};

// ---------- attachments ----------

export interface DbAttachment {
  id: string;
  owner_key: string;
  name: string;
  kind: "image" | "pdf";
  mime: string;
  size: number;
  data_url: string;
  note: string | null;
  added_at: number;
}

export const attachmentsRepo = {
  async list(ownerKey: string): Promise<DbAttachment[]> {
    const r = await safe("att.list", (db) =>
      db.query<DbAttachment>(
        `SELECT * FROM attachments WHERE owner_key = ? ORDER BY added_at DESC;`,
        [ownerKey],
      ),
    );
    return r.ok ? r.value : [];
  },
  async add(a: DbAttachment): Promise<Result<void>> {
    return safe("att.add", (db) =>
      db.run(
        `INSERT INTO attachments(id,owner_key,name,kind,mime,size,data_url,note,added_at)
         VALUES (?,?,?,?,?,?,?,?,?);`,
        [a.id, a.owner_key, a.name, a.kind, a.mime, a.size, a.data_url, a.note, a.added_at],
      ),
    );
  },
  async remove(id: string): Promise<void> {
    await safe("att.del", (db) => db.run(`DELETE FROM attachments WHERE id = ?;`, [id]));
  },
  async usage(): Promise<{ count: number; bytes: number }> {
    const r = await safe("att.usage", async (db) => {
      const rows = await db.query<{ c: number; b: number | null }>(
        `SELECT COUNT(*) as c, SUM(LENGTH(data_url)) as b FROM attachments;`,
      );
      return { count: rows[0]?.c ?? 0, bytes: rows[0]?.b ?? 0 };
    });
    return r.ok ? r.value : { count: 0, bytes: 0 };
  },
};

// ---------- weather cache ----------

export const wxCache = {
  async get(url: string): Promise<{ body: string; fetchedAt: number } | null> {
    const r = await safe("wx.get", async (db) => {
      const rows = await db.query<{ body: string; fetched_at: number; expires_at: number }>(
        `SELECT body, fetched_at, expires_at FROM wx_cache WHERE url = ?;`,
        [url],
      );
      const row = rows[0];
      if (!row) return null;
      if (row.expires_at < Date.now()) return null;
      return { body: row.body, fetchedAt: row.fetched_at };
    });
    return r.ok ? r.value : null;
  },
  async put(url: string, body: string, ttlMs: number): Promise<void> {
    const now = Date.now();
    await safe("wx.put", (db) =>
      db.run(
        `INSERT INTO wx_cache(url,fetched_at,expires_at,body) VALUES (?,?,?,?)
         ON CONFLICT(url) DO UPDATE SET fetched_at = excluded.fetched_at,
           expires_at = excluded.expires_at, body = excluded.body;`,
        [url, now, now + ttlMs, body],
      ),
    );
  },
  async sweepExpired(): Promise<void> {
    await safe("wx.sweep", (db) =>
      db.run(`DELETE FROM wx_cache WHERE expires_at < ?;`, [Date.now()]),
    );
  },
};

// ---------- crash log ----------

export interface CrashRow {
  id: number;
  at: number;
  label: string | null;
  message: string | null;
  stack: string | null;
}

export const crashLog = {
  async list(limit = 50): Promise<CrashRow[]> {
    const r = await safe("crash.list", (db) =>
      db.query<CrashRow>(`SELECT * FROM crash_log ORDER BY at DESC LIMIT ?;`, [limit]),
    );
    return r.ok ? r.value : [];
  },
  async clear(): Promise<void> {
    await safe("crash.clear", (db) => db.run(`DELETE FROM crash_log;`));
  },
};

// ---------- diagnostics ----------

export interface DbStats {
  ready: boolean;
  tables: Array<{ name: string; rows: number }>;
}

const TABLES = [
  "kv",
  "settings",
  "api_keys",
  "flight_plans",
  "waypoints",
  "attachments",
  "flight_history",
  "flight_track",
  "wx_cache",
  "crash_log",
];

export async function getDbStats(): Promise<DbStats> {
  const r = await safe("stats", async (db) => {
    const out: Array<{ name: string; rows: number }> = [];
    for (const t of TABLES) {
      try {
        const rows = await db.query<{ c: number }>(`SELECT COUNT(*) as c FROM ${t};`);
        out.push({ name: t, rows: rows[0]?.c ?? 0 });
      } catch {
        out.push({ name: t, rows: -1 });
      }
    }
    return out;
  });
  return { ready: r.ok, tables: r.ok ? r.value : [] };
}

export async function vacuum(): Promise<Result<void>> {
  return safe("vacuum", (db) => db.exec(`VACUUM;`));
}

/** Exports the entire database content as a JSON object for backup. */
export async function exportBackup(): Promise<Result<string>> {
  return safe("backup.export", async (db) => {
    const payload: Record<string, unknown> = { exportedAt: Date.now(), version: 1, tables: {} };
    const tables = payload.tables as Record<string, unknown[]>;
    for (const t of TABLES) {
      try {
        tables[t] = await db.query(`SELECT * FROM ${t};`);
      } catch {
        tables[t] = [];
      }
    }
    return JSON.stringify(payload);
  });
}

/** Replaces all data with the contents of a previously exported backup. */
export async function importBackup(json: string): Promise<Result<void>> {
  return safe("backup.import", async (db) => {
    const parsed = JSON.parse(json) as { tables?: Record<string, Array<Record<string, SqlValue>>> };
    if (!parsed?.tables) throw new Error("Invalid backup file");
    await db.transaction(async (tx) => {
      for (const t of TABLES) {
        const rows = parsed.tables?.[t];
        if (!rows) continue;
        await tx.run(`DELETE FROM ${t};`);
        for (const row of rows) {
          const cols = Object.keys(row);
          if (!cols.length) continue;
          const placeholders = cols.map(() => "?").join(",");
          const values = cols.map((c) => row[c] as SqlValue);
          await tx.run(
            `INSERT INTO ${t}(${cols.join(",")}) VALUES (${placeholders});`,
            values,
          );
        }
      }
    });
  });
}

export { openDb, logCrash };

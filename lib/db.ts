import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// Seed timestamps are TIMESTAMP WITHOUT TIME ZONE holding Asia/Manila wall-clock time.
// Return them as ISO strings with the +08:00 offset so the browser and server agree on the instant.
types.setTypeParser(1114, (v: string) => v.replace(" ", "T") + "+08:00");
// TIMESTAMPTZ (e.g. reservations.hold_until) also becomes an ISO string.
types.setTypeParser(1184, (v: string) => new Date(v).toISOString());
// DATE columns stay plain "YYYY-MM-DD" strings (a calendar date, not an instant).
types.setTypeParser(1082, (v: string) => v);
// NUMERIC stays a string (money); bigint counts become numbers.
types.setTypeParser(20, (v: string) => Number(v));

/** DATABASE_URL without `channel_binding`, which Neon adds to its strings but node-postgres does not use. */
export function dbUrl(raw = process.env.DATABASE_URL) {
  return raw ? raw.replace(/([?&])channel_binding=[^&]*&?/, "$1").replace(/[?&]$/, "") : raw;
}

const g = globalThis as unknown as { __rtPool?: Pool };
export const pool =
  g.__rtPool ??
  new Pool({
    connectionString: dbUrl(),
    options: "-c timezone=Asia/Manila",
    max: 10,
  });
if (process.env.NODE_ENV !== "production") g.__rtPool = pool;

export async function q<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []) {
  const r = await pool.query<T>(sql, params);
  return r.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []) {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

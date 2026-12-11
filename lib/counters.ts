import type { PoolClient } from "pg";
import { pool } from "./db";

export type Counter =
  | "failed_login" | "access_denied" | "rejected_permit" | "permit_upload"
  | "duplicate_payment" | "assignment_conflict" | "application_flagged" | "server_error";

/** Error and conflict counters (03 10.9). Adds one row; thresholds are checked by the caller. */
export async function bump(counter: Counter, subject: string | null, detail: string | null, c?: PoolClient) {
  await (c ?? pool).query(
    "INSERT INTO system_counters (counter, subject, detail, created_at) VALUES ($1, $2, $3, NOW())",
    [counter, subject, detail],
  );
}

/** How many rows of a counter for a subject in the last `minutes`. */
export async function countSince(counter: Counter, subject: string, minutes: number): Promise<number> {
  const r = await pool.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM system_counters
     WHERE counter = $1 AND subject = $2 AND created_at > NOW() - make_interval(mins => $3)`,
    [counter, subject, minutes],
  );
  return r.rows[0].n;
}

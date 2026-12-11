import type { PoolClient } from "pg";
import { pool } from "./db";

export type AuditEntry = {
  actorId: number | null;
  action: string;
  entity: string;
  ip?: string | null;
  result?: "success" | "denied" | "blocked" | "failed";
  before?: unknown;
  after?: unknown;
};

/** One audit_log row for every write, job run, login and blocked action (03 1.1). */
export async function audit(e: AuditEntry, c?: PoolClient): Promise<number> {
  const r = await (c ?? pool).query<{ id: number }>(
    `INSERT INTO audit_log (actor_id, action, entity, ip_address, result, before_val, after_val, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING id`,
    [
      e.actorId,
      e.action,
      e.entity,
      e.ip ?? null,
      e.result ?? "success",
      e.before === undefined ? null : JSON.stringify(e.before),
      e.after === undefined ? null : JSON.stringify(e.after),
    ],
  );
  return r.rows[0].id;
}

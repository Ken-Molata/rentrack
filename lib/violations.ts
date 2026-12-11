// Violations (03 10.1, 10.2). M3 creates late-payment violations from the overdue job.
// The escalation check (10.4: warning, final warning, suspension and termination recommended) is added in M7.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { notify } from "./notify";
import { setting } from "./settings";

export const VTYPE_LABEL: Record<string, string> = {
  late_payment: "Late payment", expired_permit: "Expired permit", missing_permit: "Missing permit",
  conditional_permit_missed: "Conditional permit missed", space_misuse: "Space misuse", subleasing: "Subleasing",
  safety_rule: "Safety rule", sanitation: "Sanitation", other_rule: "Other rule",
};

/** Active violations counted for escalation: last 12 months, not under dispute (10.4 step 1). */
export async function activeViolationCount(vendorId: string, c: PoolClient): Promise<number> {
  const months = await setting("violation_window_months");
  return (await c.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM violations WHERE vendor_id = $1 AND status = 'active'
        AND recorded_at > NOW() - make_interval(months => $2)`, [vendorId, months])).rows[0].n;
}

export async function recordViolation(c: PoolClient, v: { vendorId: string; vtype: string; description: string; source: "system" | "staff"; actorId: number | null; ip?: string }) {
  const r = (await c.query<{ id: number }>(
    `INSERT INTO violations (vendor_id, vtype, description, status, source, recorded_by, recorded_at)
     VALUES ($1, $2, $3, 'active', $4, $5, NOW()) RETURNING id`,
    [v.vendorId, v.vtype, v.description, v.source, v.actorId])).rows[0];
  const n = await activeViolationCount(v.vendorId, c);
  const limit = await setting("termination_at");
  const ven = (await c.query<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = $1", [v.vendorId])).rows[0];
  if (ven?.user_id) await notify(ven.user_id, "violation", "Violation recorded", `${VTYPE_LABEL[v.vtype]}; you now have ${n} of ${limit} violations`, c);
  await audit({ actorId: v.actorId, action: "VIOLATION_RECORDED", entity: `${v.vendorId} violation ${r.id}`, ip: v.ip ?? null,
    after: { vtype: v.vtype, source: v.source, description: v.description, active_count: n } }, c);
  return { id: r.id, count: n };
}

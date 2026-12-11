// Daily violation check (03 10.1 steps 1.2 and 1.3, 10.4; 08 D3). Runs after the permit expiry check. Idempotent.
// 1. A permit Expired for 7 days with no new upload: one "expired permit" violation per expiry.
// 2. An active lease with no permit on file for 7 days: one "missing permit" violation per lease.
// 3. A conditional lease whose permit deadline passed without an approved permit: one violation per lease.
// 4. The escalation check for every vendor, so levels follow violations that age out and 90-day balances.
import { audit } from "../lib/audit";
import { tx } from "../lib/db";
import { setting } from "../lib/settings";
import { escalate, recordViolation } from "../lib/violations";
import { addDays, mediumDate, todayISO } from "../lib/time";

export async function runViolations(today = todayISO()) {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:violations'))");
    const grace = await setting("expired_permit_grace_days");
    const cutoff = addDays(today, -grace);
    let recorded = 0;

    // 1. Newest permit expired at least `grace` days ago, nothing uploaded since, no violation for it yet.
    const expired = (await c.query<{ vendor_id: string; permit_no: string; expires_on: string }>(
      `SELECT DISTINCT ON (p.vendor_id) p.vendor_id, p.permit_no, p.expires_on
         FROM v_permit_status p JOIN vendors v ON v.id = p.vendor_id
        WHERE v.standing <> 'banned'
          AND EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = p.vendor_id AND l.status IN ('active','conditional','ending'))
        ORDER BY p.vendor_id, p.expires_on DESC`)).rows
      .filter((p) => p.expires_on < cutoff);
    for (const p of expired) {
      const newer = (await c.query(
        `SELECT 1 FROM permits WHERE vendor_id = $1 AND (uploaded_at::date > $2::date OR status IN ('approved','expiring','pending_review','city_verification'))`,
        [p.vendor_id, p.expires_on])).rowCount;
      if (newer) continue;
      const done = (await c.query(
        "SELECT 1 FROM violations WHERE vendor_id = $1 AND vtype = 'expired_permit' AND recorded_at::date >= $2::date", [p.vendor_id, p.expires_on])).rowCount;
      if (done) continue;
      await recordViolation(c, { vendorId: p.vendor_id, vtype: "expired_permit", source: "system", actorId: null,
        description: `Permit ${p.permit_no} expired ${mediumDate(p.expires_on)}, no renewed permit within ${grace} days` });
      recorded++;
    }

    // 2. Active lease, started at least `grace` days ago, no permit on file at all.
    const missing = (await c.query<{ id: number; vendor_id: string; unit_code: string; start_date: string }>(
      `SELECT l.id, l.vendor_id, l.unit_code, l.start_date FROM leases l JOIN vendors v ON v.id = l.vendor_id
        WHERE l.status IN ('active','ending') AND l.start_date <= $1::date AND v.standing <> 'banned'
          AND NOT EXISTS (SELECT 1 FROM permits p WHERE p.vendor_id = l.vendor_id AND p.status <> 'rejected')`, [cutoff])).rows;
    for (const l of missing) {
      const done = (await c.query(
        "SELECT 1 FROM violations WHERE vendor_id = $1 AND vtype = 'missing_permit' AND recorded_at::date >= $2::date", [l.vendor_id, l.start_date])).rowCount;
      if (done) continue;
      await recordViolation(c, { vendorId: l.vendor_id, vtype: "missing_permit", source: "system", actorId: null,
        description: `No permit on file for Unit ${l.unit_code} ${grace} days after the lease started (${mediumDate(l.start_date)})` });
      recorded++;
    }

    // 3. Conditional assignment past its permit deadline (03 3.4, 5.9).
    const conditional = (await c.query<{ id: number; vendor_id: string; unit_code: string; permit_due: string }>(
      `SELECT l.id, l.vendor_id, l.unit_code, l.permit_due FROM leases l JOIN vendors v ON v.id = l.vendor_id
        WHERE l.status = 'conditional' AND l.permit_due < $1::date AND v.standing <> 'banned'
          AND NOT EXISTS (SELECT 1 FROM permits p WHERE p.vendor_id = l.vendor_id AND p.status IN ('approved','expiring'))`, [today])).rows;
    for (const l of conditional) {
      const done = (await c.query(
        "SELECT 1 FROM violations WHERE vendor_id = $1 AND vtype = 'conditional_permit_missed' AND recorded_at::date >= $2::date", [l.vendor_id, l.permit_due])).rowCount;
      if (done) continue;
      await recordViolation(c, { vendorId: l.vendor_id, vtype: "conditional_permit_missed", source: "system", actorId: null,
        description: `Permit for Unit ${l.unit_code} was due ${mediumDate(l.permit_due)} and none was approved` });
      recorded++;
    }

    // 4. Escalation check for everyone else (aging out, 90 days unpaid). The daily run does not repeat alerts.
    const all = (await c.query<{ id: string }>("SELECT id FROM vendors WHERE standing <> 'banned' ORDER BY id")).rows;
    let changed = 0;
    for (const v of all) if ((await escalate(c, v.id, null, false))?.changed) changed++;

    const result = { recorded, levelsChanged: changed, date: today };
    await audit({ actorId: null, action: "JOB_VIOLATIONS", entity: "violations", after: result }, c);
    return result;
  });
}

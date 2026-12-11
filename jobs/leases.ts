// Lease ending check (03 3.5 step 4, 3.6 step 6, 9.2). Daily:
//  1. Active leases ending in 60 days or less move to Ending, and leasing staff get a "Lease ending" notification.
//  2. Leases whose end has come are closed: an assignment ended with a reason closes on its effective date,
//     a lease that simply runs out closes the day after its end date. The unit becomes Available.
import { audit } from "../lib/audit";
import { tx } from "../lib/db";
import { notifyRole } from "../lib/notify";
import { mediumDate, todayISO } from "../lib/time";

export async function runLeaseEnding() {
  const today = todayISO();
  return tx(async (c) => {
    const moved = await c.query<{ id: number; unit_code: string; end_date: string; business_name: string }>(
      `UPDATE leases l SET status = 'ending' FROM vendors v
        WHERE v.id = l.vendor_id AND l.status = 'active' AND l.end_date - $1::date <= 60 AND l.end_date >= $1::date
        RETURNING l.id, l.unit_code, l.end_date, v.business_name`, [today]);
    for (const l of moved.rows) {
      await notifyRole("leasing_officer", "lease", "Lease ending",
        `Unit ${l.unit_code} · ${l.business_name} lease ends ${mediumDate(l.end_date)}. Renew or end it before the date.`, c);
    }
    const closed = await c.query<{ id: number; unit_code: string; vendor_id: string }>(
      `UPDATE leases SET status = 'ended', end_reason = COALESCE(end_reason, 'Lease ended')
        WHERE status IN ('active','conditional','ending')
          AND ((end_reason IS NOT NULL AND end_date <= $1::date) OR end_date < $1::date)
        RETURNING id, unit_code, vendor_id`, [today]);
    for (const l of closed.rows) {
      // Only if no other live lease or hold uses the unit (a follow-on lease may already start).
      await c.query(
        `UPDATE units SET status = 'available' WHERE code = $1 AND status = 'occupied'
           AND NOT EXISTS (SELECT 1 FROM leases WHERE unit_code = $1 AND status IN ('active','conditional','ending'))`, [l.unit_code]);
      await audit({ actorId: null, action: "LEASE_ENDED", entity: `Lease ${l.id} · Unit ${l.unit_code}`, after: { status: "ended", by: "lease ending check" } }, c);
    }
    const result = { moved_to_ending: moved.rowCount ?? 0, ended: closed.rowCount ?? 0 };
    await audit({ actorId: null, action: "JOB_LEASE_ENDING", entity: "leases", after: result }, c);
    return result;
  });
}

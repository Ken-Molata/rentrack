// Reservation holds (03 4.8; 08 D7, D10). A Leasing Officer reserves an Available unit for a Verified vendor; the
// hold lasts `reservation_hold_days`, pauses while a proof is in review, and is released by the job when it lapses.
// Server only.
import { audit } from "./audit";
import { q, q1, tx } from "./db";
import { LeaseError } from "./leases";
import { peso } from "./money";
import { notify, notifyRole } from "./notify";
import { setting } from "./settings";
import { clock, mediumDate } from "./time";
import { LIVE_LEASE, LIVE_RESERVATION } from "./units";

type Actor = { userId: number; ip: string };

export type Reservation = {
  id: number; vendor_id: string; unit_code: string; fee: string; created_at: string; hold_until: string; status: string; closed_at: string | null;
  business_name?: string;
};

/** "Dec 12, 6:00 PM" in Manila. */
export const stamp = (iso: string) => `${mediumDate(iso)}, ${clock(iso)}`;

/** Vendors that can be offered a reservation (08 D10): Verified, no open lease, not Suspended or Banned, no live hold. */
export async function reservableVendors() {
  return q<{ id: string; name: string }>(
    `SELECT v.id, v.business_name AS name FROM vendors v
      WHERE v.identity_status = 'verified' AND v.standing NOT IN ('suspended','banned')
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ${LIVE_LEASE})
        AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.vendor_id = v.id AND r.status IN ${LIVE_RESERVATION} AND closed_at IS NULL)
      ORDER BY v.business_name`);
}

/** 03 4.8 steps 1 and 2. */
export async function reserveUnit(actor: Actor, unitCode: string, vendorId: string) {
  const days = await setting("reservation_hold_days");
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const unit = (await c.query<{ code: string; status: string; base_rent: string }>(
      "SELECT code, status, base_rent FROM units WHERE code = $1 FOR UPDATE", [unitCode])).rows[0];
    if (!unit || unit.status === "archived") throw new LeaseError("Unit not found", "The unit may have been moved or archived.", 404);
    const busy = (await c.query(
      `SELECT 1 FROM leases WHERE unit_code = $1 AND status IN ${LIVE_LEASE} AND start_date <= CURRENT_DATE
       UNION ALL SELECT 1 FROM reservations WHERE unit_code = $1 AND status IN ${LIVE_RESERVATION} AND closed_at IS NULL`, [unitCode])).rowCount;
    if (unit.status !== "available" || busy) {
      await audit({ actorId: actor.userId, action: "RESERVATION_REFUSED", entity: `Unit ${unitCode}`, ip: actor.ip, result: "blocked", after: { reason: "unit not available" } }, c);
      blocked = new LeaseError("Unit not available", `Unit ${unitCode} is no longer available. Refresh and pick another unit.`, 409);
      return null;
    }
    const ok = (await c.query<{ id: string; business_name: string; user_id: number | null }>(
      `SELECT v.id, v.business_name, v.user_id FROM vendors v
        WHERE v.id = $1 AND v.identity_status = 'verified' AND v.standing NOT IN ('suspended','banned')
          AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ${LIVE_LEASE})
          AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.vendor_id = v.id AND r.status IN ${LIVE_RESERVATION} AND closed_at IS NULL)`, [vendorId])).rows[0];
    if (!ok) {
      await audit({ actorId: actor.userId, action: "RESERVATION_REFUSED", entity: `Unit ${unitCode} -> ${vendorId}`, ip: actor.ip, result: "blocked", after: { reason: "vendor not eligible" } }, c);
      blocked = new LeaseError("Please fix 1 field", "Choose a verified vendor from the list.", 422, "vendorId");
      return null;
    }
    const r = (await c.query<{ id: number; hold_until: string; fee: string }>(
      `INSERT INTO reservations (vendor_id, unit_code, fee, created_at, hold_until, status)
       VALUES ($1, $2, $3, NOW(), NOW() + make_interval(days => $4), 'holding') RETURNING id, hold_until, fee`,
      [vendorId, unitCode, unit.base_rent, days])).rows[0];
    await c.query("UPDATE units SET status = 'reserved' WHERE code = $1", [unitCode]);
    await audit({ actorId: actor.userId, action: "RESERVATION_CREATED", entity: `Unit ${unitCode} -> ${vendorId}`, ip: actor.ip,
      before: { unit: "available" }, after: { reservation: r.id, fee: Number(r.fee), hold_until: r.hold_until } }, c);
    if (ok.user_id) {
      await notify(ok.user_id, "payment", "Unit reserved",
        `Unit ${unitCode} is held for you until ${stamp(r.hold_until)}. Pay the reservation fee of ${peso(r.fee)} at the property office, then upload your receipt under Payments & Proofs.`, c);
    }
    return { id: r.id, message: `Unit ${unitCode} is held for ${ok.business_name} until ${stamp(r.hold_until)}.` };
  });
  if (blocked) throw blocked;
  return out!;
}

/** 03 4.8 step 7: holds still Holding past their deadline are released (v_holds_to_release). Idempotent. */
export async function releaseHolds() {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:holds'))");
    const due = (await c.query<{ id: number; vendor_id: string; unit_code: string; hold_until: string }>(
      "SELECT id, vendor_id, unit_code, hold_until FROM v_holds_to_release FOR UPDATE")).rows;
    for (const r of due) {
      await c.query("UPDATE reservations SET status = 'lapsed', closed_at = NOW() WHERE id = $1 AND status = 'holding'", [r.id]);
      // The unit goes back to Available unless something else now holds it.
      await c.query(
        `UPDATE units SET status = 'available' WHERE code = $1 AND status = 'reserved'
           AND NOT EXISTS (SELECT 1 FROM reservations WHERE unit_code = $1 AND status IN ${LIVE_RESERVATION} AND closed_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM leases WHERE unit_code = $1 AND status IN ${LIVE_LEASE} AND start_date <= CURRENT_DATE)`, [r.unit_code]);
      await audit({ actorId: null, action: "RESERVATION_LAPSED", entity: `Unit ${r.unit_code} -> ${r.vendor_id}`,
        before: { status: "holding", hold_until: r.hold_until }, after: { status: "lapsed", unit: "available" } }, c);
      const v = (await c.query<{ user_id: number | null; business_name: string }>("SELECT user_id, business_name FROM vendors WHERE id = $1", [r.vendor_id])).rows[0];
      if (v.user_id) {
        await notify(v.user_id, "payment", "Reservation released",
          `No accepted payment by ${stamp(r.hold_until)}. Unit ${r.unit_code} is open to others again. Ask the leasing office for a new reservation.`, c);
      }
      await notifyRole("leasing_officer", "lease", "Reservation released", `Unit ${r.unit_code} hold for ${v.business_name} (${r.vendor_id}) expired without an accepted payment. The unit is Available again.`, c);
    }
    const result = { released: due.length };
    await audit({ actorId: null, action: "JOB_HOLDS", entity: "reservations", after: result }, c);
    return result;
  });
}

/** The vendor's reservation to show on Payments & Proofs: a live one, else the most recent. */
export async function vendorReservation(vendorId: string): Promise<Reservation | null> {
  return q1<Reservation>(
    `SELECT * FROM reservations WHERE vendor_id = $1
      ORDER BY (status IN ${LIVE_RESERVATION} AND closed_at IS NULL) DESC, created_at DESC LIMIT 1`, [vendorId]);
}

/** Holds for screen AS: live ones and those released in the last 7 days. */
export async function holdsForFinance() {
  return q<Reservation>(
    `SELECT r.*, v.business_name FROM reservations r JOIN vendors v ON v.id = r.vendor_id
      WHERE (r.status IN ${LIVE_RESERVATION} AND r.closed_at IS NULL) OR (r.status = 'lapsed' AND r.closed_at > NOW() - interval '7 days')
      ORDER BY (r.status = 'lapsed'), r.hold_until`);
}

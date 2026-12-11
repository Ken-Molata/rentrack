// Assign, renew and end leases (03 3.4 to 3.6). Every write runs in a transaction that locks the unit row,
// so two officers cannot assign the same unit (conflict check, 3.4 step 6).
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { bump } from "./counters";
import { tx } from "./db";
import { vendorBalance } from "./ledger";
import { setting } from "./settings";
import { addDays, mediumDate, relativePast, todayISO } from "./time";
import { LIVE_LEASE } from "./units";

export class LeaseError extends Error {
  constructor(public title: string, message: string, public status = 409, public field?: string) { super(message); }
}

type Actor = { userId: number; ip: string };

async function lockUnit(c: PoolClient, code: string) {
  const r = await c.query<{ code: string; floor: number; status: string; base_rent: string }>(
    "SELECT code, floor, status, base_rent FROM units WHERE code = $1 FOR UPDATE", [code]);
  return r.rows[0] ?? null;
}

/** Overlapping live lease on the same unit, if any. */
async function overlap(c: PoolClient, unit: string, start: string, end: string, exceptLease?: number) {
  const r = await c.query<{ id: number; vendor_id: string; start_date: string; end_date: string }>(
    `SELECT id, vendor_id, start_date, end_date FROM leases
      WHERE unit_code = $1 AND status IN ${LIVE_LEASE} AND ($4::int IS NULL OR id <> $4)
        AND start_date <= $3::date AND end_date >= $2::date
      ORDER BY start_date LIMIT 1`,
    [unit, start, end, exceptLease ?? null]);
  return r.rows[0] ?? null;
}

async function conflict(c: PoolClient, actor: Actor, unit: string, detail: string, title: string, message: string) {
  await bump("assignment_conflict", `Unit ${unit}`, detail, c);
  await audit({ actorId: actor.userId, action: "ASSIGNMENT_CONFLICT", entity: `Unit ${unit}`, ip: actor.ip, result: "blocked", after: { detail } }, c);
  return new LeaseError(title, message);
}

export async function assignVendor(actor: Actor, input: { unit: string; vendorId: string; start: string; end: string; rent: number; deposit: number; conditional: boolean }) {
  // Conflicts are committed even though the assignment is refused, so they are counted (10.9).
  let blocked: LeaseError | null = null;
  const result = await tx(async (c) => {
    const unit = await lockUnit(c, input.unit);
    if (!unit || unit.status === "archived") throw new LeaseError("Unit not found", "The unit may have been moved or archived.", 404);

    const vendor = (await c.query<{ id: string; business_name: string; identity_status: string; standing: string }>(
      "SELECT id, business_name, identity_status, standing FROM vendors WHERE id = $1", [input.vendorId])).rows[0];
    // Only Verified vendors; Banned excluded and refused on the server (3.4 step 3, 10.10 step 5).
    if (!vendor || vendor.identity_status !== "verified" || vendor.standing === "banned") {
      // Logged and committed even though the request is refused (blocked writes are audited too).
      await audit({ actorId: actor.userId, action: "UNIT_ASSIGN_REFUSED", entity: `Unit ${input.unit} -> ${input.vendorId}`, ip: actor.ip, result: "blocked", after: { reason: "vendor not eligible" } }, c);
      blocked = new LeaseError("Vendor can't be assigned", "Choose a registered vendor from the list.", 422, "vendorId");
      return null;
    }

    const ov = await overlap(c, input.unit, input.start, input.end);
    if (ov) {
      // Assigned by someone else within the last day: the "Unit already occupied" case (3.4 step 6.1).
      // Otherwise name the overlapping lease (3.4 step 6.2).
      const recent = (await c.query<{ created_at: string }>(
        `SELECT created_at FROM audit_log WHERE action = 'UNIT_ASSIGNED' AND entity = $1
            AND created_at > NOW() - INTERVAL '24 hours' ORDER BY created_at DESC LIMIT 1`,
        [`Unit ${input.unit} -> ${ov.vendor_id}`])).rows[0];
      blocked = recent
        ? await conflict(c, actor, input.unit, "Second assignment attempt blocked", "Unit already occupied",
            `Unit ${input.unit} was assigned to another vendor ${relativePast(recent.created_at)}. Refresh and pick another unit.`)
        : await conflict(c, actor, input.unit, `Overlaps lease ${ov.id}`, "Overlapping lease blocked",
            `Unit ${input.unit} already has an active lease until ${mediumDate(ov.end_date)}. A new lease can start on ${mediumDate(addDays(ov.end_date, 1))} or later.`);
      return null;
    }
    // A unit Reserved by a confirmed reservation can be leased to that vendor only (03 4.8 step 6).
    const held = unit.status === "reserved" ? (await c.query<{ id: number }>(
      "SELECT id FROM reservations WHERE unit_code = $1 AND vendor_id = $2 AND status = 'confirmed' AND closed_at IS NULL FOR UPDATE",
      [input.unit, input.vendorId])).rows[0] : undefined;
    if (unit.status !== "available" && !held) {
      blocked = await conflict(c, actor, input.unit, `Unit is ${unit.status}`, "Unit already occupied",
        `Unit ${input.unit} is no longer available. Refresh and pick another unit.`);
      return null;
    }

    // Special or Temporary permit: the lease can't end after the permit does (5.11 step 2.2).
    const permits = (await c.query<{ permit_type: string; expires_on: string }>(
      `SELECT permit_type, expires_on FROM v_permit_status WHERE vendor_id = $1 AND live_status IN ('approved','expiring')`,
      [input.vendorId])).rows;
    if (permits.length && permits.every((p) => p.permit_type === "special")) {
      const last = permits.map((p) => p.expires_on).sort().at(-1)!;
      if (input.end > last) {
        throw new LeaseError("Please fix 1 field", `The vendor's Special or Temporary permit ends on ${mediumDate(last)}. The lease can't end after it.`, 422, "end");
      }
    }

    const days = await setting("conditional_permit_days");
    const permitDue = input.conditional ? addDays(todayISO(), days) : null;
    const lease = (await c.query<{ id: number }>(
      `INSERT INTO leases (vendor_id, unit_code, start_date, end_date, monthly_rent, deposit, status, permit_due)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [input.vendorId, input.unit, input.start, input.end, input.rent, input.deposit, input.conditional ? "conditional" : "active", permitDue])).rows[0];
    await c.query("UPDATE units SET status = 'occupied' WHERE code = $1", [input.unit]);
    if (held) await c.query("UPDATE reservations SET closed_at = NOW() WHERE id = $1", [held.id]);
    await audit({
      actorId: actor.userId, action: "UNIT_ASSIGNED", entity: `Unit ${input.unit} -> ${input.vendorId}`, ip: actor.ip,
      before: { unit: unit.status }, after: { unit: "occupied", lease: lease.id, reservation: held?.id ?? null, start: input.start, end: input.end, rent: input.rent, deposit: input.deposit, conditional: input.conditional, permit_due: permitDue },
    }, c);
    return { leaseId: lease.id, vendorName: vendor.business_name };
  });
  if (blocked) throw blocked;
  return result!;
}

export async function renewLease(actor: Actor, leaseId: number, input: { end: string; rent: number }) {
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const l = (await c.query<{ id: number; unit_code: string; vendor_id: string; end_date: string; monthly_rent: string; status: string }>(
      "SELECT id, unit_code, vendor_id, end_date, monthly_rent, status FROM leases WHERE id = $1", [leaseId])).rows[0];
    if (!l || !["active", "conditional", "ending"].includes(l.status)) throw new LeaseError("Lease can't be renewed", "Only a current lease can be renewed.", 409);
    await lockUnit(c, l.unit_code);
    const ov = await overlap(c, l.unit_code, addDays(l.end_date, 1), input.end, l.id);
    if (ov) {
      blocked = await conflict(c, actor, l.unit_code, `Renewal overlaps lease ${ov.id}`, "Overlapping lease blocked",
        `Unit ${l.unit_code} already has a lease from ${mediumDate(ov.start_date)}. Renew only until ${mediumDate(addDays(ov.start_date, -1))}.`);
      return null;
    }
    const status = l.status === "conditional" ? "conditional" : "active"; // the lease-ending job moves it to Ending again if needed
    await c.query("UPDATE leases SET end_date = $2, monthly_rent = $3, status = $4, end_reason = NULL WHERE id = $1", [l.id, input.end, input.rent, status]);
    await audit({
      actorId: actor.userId, action: "LEASE_RENEWED", entity: `Lease ${l.id} · Unit ${l.unit_code}`, ip: actor.ip,
      before: { end: l.end_date, rent: Number(l.monthly_rent) }, after: { end: input.end, rent: input.rent },
    }, c);
    return l;
  });
  if (blocked) throw blocked;
  return out!;
}

/** End an assignment (3.6). Today or earlier ends it now; a later date ends it on that date (lease-ending job). */
export async function endLease(actor: Actor, leaseId: number, input: { effective: string; reason: string; notes?: string }) {
  return tx((c) => endLeaseIn(c, actor, leaseId, input));
}

/** End Assignment inside an open transaction (03 3.6). Termination (10.6) passes `terminated`. */
export async function endLeaseIn(c: PoolClient, actor: Actor, leaseId: number, input: { effective: string; reason: string; notes?: string }, finalStatus: "ended" | "terminated" = "ended") {
  {
    const l = (await c.query<{ id: number; unit_code: string; vendor_id: string; start_date: string; end_date: string; status: string }>(
      "SELECT id, unit_code, vendor_id, start_date, end_date, status FROM leases WHERE id = $1 FOR UPDATE", [leaseId])).rows[0];
    if (!l || !["active", "conditional", "ending"].includes(l.status)) throw new LeaseError("Lease already ended", "Refresh the page to see its current state.", 409);
    await lockUnit(c, l.unit_code);
    const endDate = input.effective <= l.start_date ? addDays(l.start_date, 1) : input.effective; // CHECK end_date > start_date
    const now = input.effective <= todayISO();
    await c.query("UPDATE leases SET end_date = $2, end_reason = $3, status = $4 WHERE id = $1",
      [l.id, endDate, input.reason, now ? finalStatus : "ending"]);
    if (now) await c.query("UPDATE units SET status = 'available' WHERE code = $1 AND status = 'occupied'", [l.unit_code]);
    const { balance } = await vendorBalance(l.vendor_id, c);
    await audit({
      actorId: actor.userId, action: "LEASE_ENDED", entity: `Lease ${l.id} · Unit ${l.unit_code}`, ip: actor.ip,
      before: { status: l.status, end: l.end_date },
      after: { status: now ? finalStatus : "ending", effective: input.effective, reason: input.reason, notes: input.notes || undefined, balance_left: Number(balance), unit: now ? "available" : "occupied until effective date" },
    }, c);
    return { unit: l.unit_code, endedNow: now, balance };
  }
}

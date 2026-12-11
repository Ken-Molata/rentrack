// Unit writes (03 3.1 to 3.3). Every change is logged with before and after values.
import { audit } from "./audit";
import { tx } from "./db";
import { LeaseError } from "./leases";
import { mediumDate } from "./time";
import { LIVE_LEASE } from "./units";
import { moneyValue, type UnitInput } from "./validation";

type Actor = { userId: number; ip: string };

function row(v: UnitInput) {
  return {
    floor: Number(v.floor), size_m2: moneyValue(v.size), base_rent: moneyValue(v.rent), unit_type: v.type,
    location: v.location?.trim() || null, utilities: [...new Set(v.utilities ?? [])],
  };
}

export async function createUnit(actor: Actor, v: UnitInput) {
  const code = v.code.trim();
  return tx(async (c) => {
    const dup = (await c.query("SELECT 1 FROM units WHERE lower(code) = lower($1)", [code])).rowCount;
    if (dup) throw new LeaseError("Please fix 1 field", `Unit code "${code}" already exists.`, 409, "code");
    const r = row(v);
    await c.query(
      `INSERT INTO units (code, floor, size_m2, base_rent, unit_type, location, status, utilities)
       VALUES ($1, $2, $3, $4, $5, $6, 'available', $7)`,
      [code, r.floor, r.size_m2, r.base_rent, r.unit_type, r.location, r.utilities]);
    await audit({ actorId: actor.userId, action: "UNIT_CREATED", entity: `Unit ${code}`, ip: actor.ip, after: { ...r, status: "available" } }, c);
    return { code, ...r };
  });
}

export async function updateUnit(actor: Actor, code: string, v: UnitInput) {
  return tx(async (c) => {
    const before = (await c.query("SELECT floor, size_m2, base_rent, unit_type, location, utilities, status FROM units WHERE code = $1 FOR UPDATE", [code])).rows[0];
    if (!before || before.status === "archived") throw new LeaseError("Unit not found", "The unit may have been archived.", 404);
    const r = row(v);
    await c.query("UPDATE units SET floor = $2, size_m2 = $3, base_rent = $4, unit_type = $5, location = $6, utilities = $7 WHERE code = $1",
      [code, r.floor, r.size_m2, r.base_rent, r.unit_type, r.location, r.utilities]);
    const { status: _s, ...b } = before;
    await audit({ actorId: actor.userId, action: "UNIT_UPDATED", entity: `Unit ${code}`, ip: actor.ip, before: { ...b, size_m2: Number(b.size_m2), base_rent: Number(b.base_rent) }, after: r }, c);
    return { code, ...r };
  });
}

async function liveLease(c: import("pg").PoolClient, code: string) {
  return (await c.query<{ id: number; end_date: string }>(
    `SELECT id, end_date FROM leases WHERE unit_code = $1 AND status IN ${LIVE_LEASE} ORDER BY end_date DESC LIMIT 1`, [code])).rows[0] ?? null;
}

/** Archive (3.2 step 4): only an Available unit with no open lease. */
export async function archiveUnit(actor: Actor, code: string) {
  let blocked: LeaseError | null = null;
  await tx(async (c) => {
    const u = (await c.query<{ status: string }>("SELECT status FROM units WHERE code = $1 FOR UPDATE", [code])).rows[0];
    if (!u || u.status === "archived") throw new LeaseError("Unit not found", "The unit may have been archived already.", 404);
    const l = await liveLease(c, code);
    if (u.status !== "available" || l) {
      await audit({ actorId: actor.userId, action: "UNIT_ARCHIVE_BLOCKED", entity: `Unit ${code}`, ip: actor.ip, result: "blocked", after: { status: u.status, lease: l?.id } }, c);
      blocked = new LeaseError("Unit can't be archived", "A unit can only be archived when it is Available and has no open lease. End the lease first from Leases.", 409);
      return;
    }
    await c.query("UPDATE units SET status = 'archived' WHERE code = $1", [code]);
    await audit({ actorId: actor.userId, action: "UNIT_ARCHIVED", entity: `Unit ${code}`, ip: actor.ip, before: { status: u.status }, after: { status: "archived" } }, c);
  });
  if (blocked) throw blocked;
}

/** Manual toggle (3.3 steps 3 and 4). Setting Available is blocked while a lease is open. */
export async function setUnitStatus(actor: Actor, code: string, status: "available" | "occupied") {
  let blocked: LeaseError | null = null;
  await tx(async (c) => {
    const u = (await c.query<{ status: string }>("SELECT status FROM units WHERE code = $1 FOR UPDATE", [code])).rows[0];
    if (!u || u.status === "archived") throw new LeaseError("Unit not found", "The unit may have been archived.", 404);
    if (u.status === "reserved") throw new LeaseError("Unit is reserved", `Unit ${code} is on hold for an applicant. It changes when the hold is confirmed or released.`, 409);
    if (status === "available") {
      const l = await liveLease(c, code);
      if (l) {
        await audit({ actorId: actor.userId, action: "UNIT_STATUS_BLOCKED", entity: `Unit ${code}`, ip: actor.ip, result: "blocked", after: { wanted: status, lease: l.id } }, c);
        blocked = new LeaseError("Unit has an active lease", `Unit ${code} has a lease until ${mediumDate(l.end_date)}. Use End Assignment on the lease to free the unit.`, 409);
        return;
      }
    }
    if (u.status === status) return;
    await c.query("UPDATE units SET status = $2 WHERE code = $1", [code, status]);
    await audit({ actorId: actor.userId, action: "UNIT_STATUS_CHANGED", entity: `Unit ${code}`, ip: actor.ip, before: { status: u.status }, after: { status } }, c);
  });
  if (blocked) throw blocked;
}

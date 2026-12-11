// Users & Roles and the Audit log (screen F, 03 6.1, 6.2, 6.5, 10.10 step 7). System Administrator only. Server only.
import { randomBytes } from "node:crypto";
import { audit } from "./audit";
import { pool, q, q1 } from "./db";
import { LeaseError } from "./leases";
import { appUrl, sendEmail } from "./mailer";
import { revokeAllForUser, sha256 } from "./session";

type Actor = { userId: number; ip: string | null };
export const STAFF_ROLES = [
  ["property_manager", "Property Manager"], ["leasing_officer", "Leasing Officer"], ["finance_officer", "Finance Officer"],
  ["compliance_officer", "Compliance Officer"], ["system_admin", "System Administrator"], ["front_desk", "Front Desk"],
] as const;
const SETUP_HOURS = 24;

const fail = (title: string, msg: string, status: number, fields?: Record<string, string>) => {
  const e = new LeaseError(title, msg, status);
  if (fields) (e as LeaseError & { fields?: Record<string, string> }).fields = fields;
  return e;
};

export async function listUsers(search: string, role: string) {
  return q<{ id: number; full_name: string; email: string; role: string; status: string; last_login: string | null }>(
    `SELECT id, full_name, email, role, status, last_login FROM users
      WHERE ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%') AND ($2 = '' OR role = $2)
      ORDER BY (role = 'vendor'), full_name`, [search.trim(), role]);
}

/** 6.1: create a staff account without a password and email a one-time setup link. */
export async function createUser(actor: Actor, input: { name: string; email: string; role: string }) {
  const fields: Record<string, string> = {};
  const name = input.name.trim(), email = input.email.trim().toLowerCase();
  if (name.length < 2) fields.name = "Full name is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter a valid email address.";
  if (!STAFF_ROLES.some(([r]) => r === input.role)) fields.role = "Select a role.";
  if (!fields.email) {
    const old = await q1<{ status: string; full_name: string }>("SELECT status, full_name FROM users WHERE lower(email) = $1", [email]);
    if (old?.status === "deactivated") fields.email = `This email belongs to a deactivated account (${old.full_name}). Reactivate that account instead of creating a new one.`;
    else if (old) fields.email = "This email is already used by another account.";
  }
  if (Object.keys(fields).length) {
    if (fields.email?.includes("deactivated")) await audit({ actorId: actor.userId, action: "USER_CREATE_BLOCKED", entity: email, ip: actor.ip, result: "blocked", after: { reason: "deactivated account" } });
    throw fail(`Please fix ${Object.keys(fields).length} ${Object.keys(fields).length === 1 ? "field" : "fields"}`, Object.values(fields)[0], 422, fields);
  }
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const u = (await c.query<{ id: number }>(
      `INSERT INTO users (full_name, email, role, status, password_hash, email_verified, mobile_verified, failed_logins, created_at)
       VALUES ($1, $2, $3, 'active', '!', FALSE, FALSE, 0, NOW()) RETURNING id`, [name, email, input.role])).rows[0];
    const token = randomBytes(32).toString("base64url");
    await c.query(`INSERT INTO password_reset_tokens (user_id, token_hash, created_at, expires_at) VALUES ($1, $2, NOW(), NOW() + make_interval(hours => $3))`,
      [u.id, sha256(token), SETUP_HOURS]);
    await audit({ actorId: actor.userId, action: "USER_CREATED", entity: `user:${u.id}`, ip: actor.ip, after: { name, email, role: input.role } }, c);
    await c.query("COMMIT");
    await sendEmail(email, "Set up your RentTrack account",
      `An account was created for you. Use this link to set your password. It expires in ${SETUP_HOURS} hours and works once.\n${appUrl()}/reset-password?token=${token}`);
    return { id: u.id, email, link: `${appUrl()}/reset-password?token=${token}`, hours: SETUP_HOURS };
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}

/** Team decision (no email service): the admin issues a one-time password link and gives it to the person
 *  at the office. Earlier unused links for that account stop working. Valid for SETUP_HOURS, works once. */
export async function issueResetLink(actor: Actor, id: number) {
  const u = await q1<{ id: number; full_name: string; status: string }>("SELECT id, full_name, status FROM users WHERE id = $1", [id]);
  if (!u) throw fail("User not found", "Refresh the page.", 404);
  if (u.id === actor.userId) throw fail("Not allowed", "Change your own password from your account page.", 409);
  if (u.status === "banned" || u.status === "deactivated") throw fail("Account not active", "Reactivate the account first.", 409);
  const token = randomBytes(32).toString("base64url");
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL", [id]);
    await c.query(`INSERT INTO password_reset_tokens (user_id, token_hash, created_at, expires_at) VALUES ($1, $2, NOW(), NOW() + make_interval(hours => $3))`,
      [id, sha256(token), SETUP_HOURS]);
    await audit({ actorId: actor.userId, action: "PASSWORD_LINK_ISSUED", entity: `user:${id}`, ip: actor.ip, after: { hours: SETUP_HOURS } }, c);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return { name: u.full_name, link: `${appUrl()}/reset-password?token=${token}`, hours: SETUP_HOURS };
}

/** 6.2: deactivate (typed DEACTIVATE), reactivate and unlock. */
export async function setUserStatus(actor: Actor, id: number, op: "deactivate" | "reactivate" | "unlock", typed = "") {
  const u = await q1<{ id: number; full_name: string; status: string; role: string }>("SELECT id, full_name, status, role FROM users WHERE id = $1", [id]);
  if (!u) throw fail("User not found", "Refresh the page.", 404);
  if (u.id === actor.userId) throw fail("Not allowed", "You can't change your own account here.", 409);
  if (u.status === "banned") throw fail("Banned account", "Banned vendor logins can't be changed here.", 409);
  let next = u.status;
  if (op === "deactivate") {
    if (typed !== "DEACTIVATE") throw fail("Please fix 1 field", "Type DEACTIVATE to confirm.", 422, { typed: "Type DEACTIVATE to confirm." });
    next = "deactivated";
  } else if (op === "reactivate") { if (u.status !== "deactivated") throw fail("Not deactivated", "Refresh the page.", 409); next = "active"; }
  else { if (u.status !== "locked") throw fail("Not locked", "Refresh the page.", 409); next = "active"; }
  await pool.query("UPDATE users SET status = $2, failed_logins = CASE WHEN $2 = 'active' THEN 0 ELSE failed_logins END WHERE id = $1", [id, next]);
  if (op === "deactivate") await revokeAllForUser(id, "deactivated");
  await audit({ actorId: actor.userId, action: op === "deactivate" ? "USER_DEACTIVATED" : op === "reactivate" ? "USER_REACTIVATED" : "USER_UNLOCKED",
    entity: `user:${id}`, ip: actor.ip, before: { status: u.status }, after: { status: next } });
  return { name: u.full_name, status: next };
}

export const ACTION_GROUPS: Record<string, string[]> = {
  Auth: ["LOGIN", "LOGOUT", "ACCESS_DENIED", "PASSWORD", "LOCK", "SESSION"],
  Financial: ["PAYMENT", "CHARGE", "PENALTY", "PROOF", "ADJUST", "INVOICE", "WAIVER", "REVERSAL"],
  Permit: ["PERMIT"],
  Assignment: ["LEASE", "UNIT", "RESERVATION", "ASSIGN"],
};

export async function auditSearch(f: { q: string; group: string; date: string; page: number }) {
  const pats = ACTION_GROUPS[f.group]?.map((p) => `%${p}%`) ?? null;
  const per = 25;
  const rows = await q<{ id: number; created_at: string; actor: string | null; action: string; entity: string | null; ip_address: string | null; result: string }>(
    `SELECT a.id, a.created_at, u.full_name AS actor, a.action, a.entity, a.ip_address, a.result
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE ($1 = '' OR a.action ILIKE '%' || $1 || '%' OR a.entity ILIKE '%' || $1 || '%' OR u.full_name ILIKE '%' || $1 || '%')
        AND ($2::text[] IS NULL OR a.action ILIKE ANY($2)) AND ($3 = '' OR a.created_at::date = $3::date)
      ORDER BY a.created_at DESC, a.id DESC LIMIT $4 OFFSET $5`, [f.q.trim(), pats, f.date, per + 1, (f.page - 1) * per]);
  return { rows: rows.slice(0, per), more: rows.length > per, per };
}

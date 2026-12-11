// Violations, escalation, suspension, termination and ban, disputes (03 10.1 to 10.8, 10.10). Server only.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { pool, q, q1, tx } from "./db";
import { endLeaseIn, LeaseError } from "./leases";
import { vendorBalance } from "./ledger";
import { sendEmail } from "./mailer";
import { notify, notifyRole } from "./notify";
import { revokeAllForUser } from "./session";
import { setting } from "./settings";
import {
  DESC_ERR, disputeFileError, levelFor, MANUAL_TYPES, MIN_TEXT, photoFileError, RANK, REASON_ERR, VTYPE_LABEL,
  type Level, type Thresholds,
} from "./standing-rules";
import { storeUpload } from "./files";
import { dayIndex, mediumDate, todayISO } from "./time";
import { LIVE_LEASE, LIVE_RESERVATION } from "./units";

export { VTYPE_LABEL };
type Actor = { userId: number; ip: string };
type Db = PoolClient | typeof pool;

export async function thresholds(): Promise<Thresholds> {
  return { final: await setting("final_warning_at"), suspension: await setting("suspension_at"), termination: await setting("termination_at") };
}

/** Active violations counted for escalation: last 12 months, not under dispute (10.4 step 1). */
export async function activeViolationCount(vendorId: string, c: Db = pool): Promise<number> {
  const months = await setting("violation_window_months");
  return (await c.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM violations WHERE vendor_id = $1 AND status = 'active'
        AND recorded_at > NOW() - make_interval(months => $2)`, [vendorId, months])).rows[0].n;
}

/** Any balance unpaid for 90 days (10.4 step 5). */
export async function unpaidTooLong(vendorId: string, c: Db = pool): Promise<boolean> {
  const days = await setting("termination_unpaid_days");
  return ((await c.query("SELECT 1 FROM v_overdue WHERE vendor_id = $1 AND unpaid > 0 AND days_late >= $2 LIMIT 1", [vendorId, days])).rowCount ?? 0) > 0;
}

export async function vendorLevel(vendorId: string, c: Db = pool) {
  const count = await activeViolationCount(vendorId, c);
  const unpaid90 = await unpaidTooLong(vendorId, c);
  return { count, unpaid90, level: levelFor(count, unpaid90, await thresholds()) };
}

type VendorRow = { id: string; business_name: string; user_id: number | null; standing: string; final_warning_ack: string | null; email: string | null };
async function lockVendor(c: PoolClient, id: string): Promise<VendorRow | undefined> {
  return (await c.query<VendorRow>(
    `SELECT v.id, v.business_name, v.user_id, v.standing, v.final_warning_ack, u.email
       FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1 FOR UPDATE OF v`, [id])).rows[0];
}

/**
 * Escalation check (10.4). Stores the level in vendors.standing and sends the notice for a level that went up.
 * Suspended and banned vendors keep their status; a suspended vendor reaching termination alerts the admin
 * when `alert` is set (a new or upheld violation), so the daily run does not repeat it.
 */
export async function escalate(c: PoolClient, vendorId: string, actorId: number | null, alert = true, inline = false) {
  const v = await lockVendor(c, vendorId);
  if (!v || v.standing === "banned") return null;
  const { count, unpaid90, level } = await vendorLevel(vendorId, c);
  const limit = (await thresholds()).termination;
  const why = unpaid90 && count < limit ? "Balance unpaid for 90 days" : `${count} violations in 12 months`;
  if (v.standing === "suspended") {
    if (alert && level === "termination_recommended") {
      await notifyRole("system_admin", "violation", `Termination recommended: ${v.business_name}`, why, c);
    }
    return { level: "suspended", count, changed: false };
  }
  if (level === v.standing) return { level, count, changed: false };
  const up = RANK[level] > RANK[v.standing];
  const from = v.standing;
  // A new final warning needs a new acknowledgment, but an upheld dispute on a violation the vendor already
  // acknowledged does not: only a counted violation recorded after the last acknowledgment resets it.
  const resetAck = RANK[level] >= RANK.final_warning && RANK[v.standing] < RANK.final_warning && !!v.final_warning_ack &&
    (await c.query("SELECT 1 FROM violations WHERE vendor_id = $1 AND status = 'active' AND recorded_at > $2 LIMIT 1", [vendorId, v.final_warning_ack])).rowCount! > 0;
  await c.query(`UPDATE vendors SET standing = $2${resetAck ? ", final_warning_ack = NULL" : ""} WHERE id = $1`, [vendorId, level]);
  // M8-3: one status change, one vendor notification and one audit row. Called from another action (`inline`),
  // the caller writes the vendor's notice and its own audit row; staff alerts still go out here.
  if (!inline) await audit({ actorId, action: "STANDING_CHANGED", entity: vendorId, before: { standing: v.standing }, after: { standing: level, count, unpaid90 } }, c);
  if (up) await levelNotice(c, v, level, count, why, !inline);
  return { level, count, changed: true, up, from };
}

async function levelNotice(c: PoolClient, v: VendorRow, level: Level, count: number, why: string, toVendor = true) {
  if (!toVendor) {
    // The caller's notice carries the level; the email still goes out.
    if (level === "warning" && v.email) await sendEmail(v.email, "Warning", `You have ${count} violation in the last 12 months. Another one leads to a final warning.`);
    if (level === "final_warning" && v.email) await sendEmail(v.email, "Final warning", `You have ${count} violations. Log in to the vendor portal and open My Standing to acknowledge.`);
  }
  if (level === "warning" && v.user_id && toVendor) {
    const body = `You have ${count} violation in the last 12 months. Another one leads to a final warning. See My Standing.`;
    await notify(v.user_id, "violation", "Warning", body, c);
    if (v.email) await sendEmail(v.email, "Warning", body);
  }
  if (level === "final_warning" && v.user_id && toVendor) {
    const body = `You have ${count} violations. Please acknowledge.`;
    await notify(v.user_id, "violation", "Final warning", body, c);
    if (v.email) await sendEmail(v.email, "Final warning", `${body} Log in to the vendor portal and open My Standing.`);
  }
  if (level === "suspension_recommended") {
    await notifyRole("property_manager", "violation", `Suspension recommended: ${v.business_name}`, `${count} active violations in 12 months`, c);
  }
  if (level === "termination_recommended") {
    await notifyRole("system_admin", "violation", `Termination recommended: ${v.business_name}`, why, c);
  }
}

export async function recordViolation(c: PoolClient, v: {
  vendorId: string; vtype: string; description: string; source: "system" | "staff"; actorId: number | null; ip?: string;
  fileKey?: string | null; fileName?: string | null; detail?: string;
}) {
  const r = (await c.query<{ id: number }>(
    `INSERT INTO violations (vendor_id, vtype, description, status, source, recorded_by, recorded_at, file_key, file_name)
     VALUES ($1, $2, $3, 'active', $4, $5, NOW(), $6, $7) RETURNING id`,
    [v.vendorId, v.vtype, v.description, v.source, v.actorId, v.fileKey ?? null, v.fileName ?? null])).rows[0];
  const n = await activeViolationCount(v.vendorId, c);
  const limit = await setting("termination_at");
  const ven = (await c.query<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = $1", [v.vendorId])).rows[0];
  const e = await escalate(c, v.vendorId, v.actorId, true, true);
  const rose = e && "up" in e && e.up ? e.level : null;
  if (ven?.user_id) {
    // One notice per violation (M8-3): the level it led to is part of it (HF-Mirror-States 10 and 11).
    const title = rose === "final_warning" ? "Final warning" : v.vtype === "late_payment" ? "Late payment warning" : rose === "warning" ? "Warning" : "Violation recorded";
    const what = v.detail ?? `${VTYPE_LABEL[v.vtype]}: ${v.description}`;
    const next = rose === "final_warning" ? " Please acknowledge it in My Standing." : rose === "warning" ? " Another one leads to a final warning." : "";
    await notify(ven.user_id, "violation", title, `${what} You have ${n} of ${limit} violations.${next}`, c);
  }
  await audit({ actorId: v.actorId, action: "VIOLATION_RECORDED", entity: `${v.vendorId} violation ${r.id}`, ip: v.ip ?? null,
    after: { vtype: v.vtype, source: v.source, description: v.description, active_count: n, photo: v.fileName ?? undefined,
      standing: e && e.changed ? { from: "from" in e ? e.from : undefined, to: e.level } : undefined } }, c);
  return { id: r.id, count: n, level: e?.level ?? null };
}

const fail = (title: string, msg: string, status: number, fields?: Record<string, string>) => {
  const e = new LeaseError(title, msg, status);
  if (fields) (e as LeaseError & { fields?: Record<string, string> }).fields = fields;
  return e;
};

/** 10.2: Property Manager, Compliance Officer (and Admin) record a rule violation. */
export async function recordManual(actor: Actor, input: { vendorId: string; type: string; description: string }, file: File | null) {
  const fields: Record<string, string> = {};
  const t = MANUAL_TYPES.find((m) => m.label === input.type || m.vtype === input.type);
  if (!t) fields.type = "Choose a type.";
  if (input.description.trim().length < MIN_TEXT) fields.description = DESC_ERR;
  const fe = file && file.size ? photoFileError({ name: file.name, size: file.size }) : "";
  if (fe) fields.photo = fe;
  const v = await q1<{ id: string; standing: string }>("SELECT id, standing FROM vendors WHERE id = $1", [input.vendorId]);
  if (!v || v.standing === "banned") fields.vendor = "Choose a vendor from the list.";
  if (Object.keys(fields).length) throw fail(`Please fix ${Object.keys(fields).length} ${Object.keys(fields).length === 1 ? "field" : "fields"}`, Object.values(fields)[0], 422, fields);
  return tx(async (c) => {
    let stored: { key: string; name: string } | null = null;
    if (file && file.size) {
      const s = await storeUpload(file, actor.userId, c);
      if ("error" in s) throw fail("Please fix 1 field", s.error, 422, { photo: s.error });
      stored = s;
    }
    return recordViolation(c, { vendorId: input.vendorId, vtype: t!.vtype, description: input.description.trim(), source: "staff",
      actorId: actor.userId, ip: actor.ip, fileKey: stored?.key, fileName: stored?.name });
  });
}

/** 10.5: Property Manager (or Admin) suspends a vendor. */
export async function suspendVendor(actor: Actor, vendorId: string, reason: string) {
  if (reason.trim().length < MIN_TEXT) throw fail("Please fix 1 field", REASON_ERR, 422, { reason: REASON_ERR });
  return tx(async (c) => {
    const v = await lockVendor(c, vendorId);
    if (!v) throw fail("Vendor not found", "Refresh the page.", 404);
    if (v.standing === "suspended" || v.standing === "banned") throw fail("Already suspended", `${v.business_name} is already ${v.standing}. Refresh the page.`, 409);
    await c.query("UPDATE vendors SET standing = 'suspended', suspended_at = NOW(), suspend_reason = $2 WHERE id = $1", [vendorId, reason.trim()]);
    await audit({ actorId: actor.userId, action: "VENDOR_SUSPENDED", entity: vendorId, ip: actor.ip, before: { standing: v.standing }, after: { standing: "suspended", reason: reason.trim() } }, c);
    const body = "You can view your ledger, pay and upload a permit. Contact the property office to resolve the suspension.";
    if (v.user_id) await notify(v.user_id, "violation", "Your account is suspended", body, c);
    if (v.email) await sendEmail(v.email, "Your account is suspended", body);
    return { vendor: v.business_name };
  });
}

/** 10.7 step 1: the Lift suspension button shows when the balance is ₱0.00 or a new permit was approved since. */
export async function liftReason(vendorId: string, c: Db = pool): Promise<"balance" | "permit" | null> {
  const v = (await c.query<{ standing: string; suspended_at: string | null }>("SELECT standing, suspended_at FROM vendors WHERE id = $1", [vendorId])).rows[0];
  if (!v || v.standing !== "suspended") return null;
  const bal = await vendorBalance(vendorId, c as PoolClient);
  if (Number(bal.balance) <= 0) return "balance";
  const p = (await c.query("SELECT 1 FROM permits WHERE vendor_id = $1 AND status IN ('approved','expiring') AND reviewed_at >= COALESCE($2::timestamp, '-infinity')", [vendorId, v.suspended_at])).rowCount;
  return p ? "permit" : null;
}

export async function liftSuspension(actor: Actor, vendorId: string) {
  return tx(async (c) => {
    const v = await lockVendor(c, vendorId);
    if (!v || v.standing !== "suspended") throw fail("Not suspended", "Refresh the page to see the vendor's current standing.", 409);
    const why = await liftReason(vendorId, c);
    if (!why) throw fail("Can't lift yet", "The balance must be ₱0.00 or a new permit must be approved first.", 409);
    const { level } = await vendorLevel(vendorId, c);
    await c.query("UPDATE vendors SET standing = $2, suspended_at = NULL, suspend_reason = NULL WHERE id = $1", [vendorId, level]);
    await audit({ actorId: actor.userId, action: "SUSPENSION_LIFTED", entity: vendorId, ip: actor.ip, before: { standing: "suspended" }, after: { standing: level, because: why } }, c);
    const { count } = await vendorLevel(vendorId, c);
    const limit = (await thresholds()).termination;
    // HF-Mirror-States 14.
    const body = count === limit - 1 ? "Full access restored. One more violation within 12 months leads to termination."
      : `Full access restored. You have ${count} of ${limit} violations; they stop counting 12 months after they were recorded.`;
    if (v.user_id) await notify(v.user_id, "violation", "Your suspension was lifted", body, c);
    if (v.email) await sendEmail(v.email, "Your suspension was lifted", body);
    return { vendor: v.business_name };
  });
}

/** 10.6 and 10.10 step 1: System Administrator terminates and bans. */
export async function terminateVendor(actor: Actor, vendorId: string, reason: string, typed: string) {
  const fields: Record<string, string> = {};
  if (reason.trim().length < MIN_TEXT) fields.reason = REASON_ERR;
  if (typed !== "TERMINATE") fields.typed = "Type TERMINATE to confirm.";
  if (Object.keys(fields).length) throw fail(`Please fix ${Object.keys(fields).length} ${Object.keys(fields).length === 1 ? "field" : "fields"}`, Object.values(fields)[0], 422, fields);
  const r = reason.trim();
  const out = await tx(async (c) => {
    const v = (await c.query<{ id: string; business_name: string; user_id: number | null; standing: string; id_number: string; tin: string; registration_no: string; owner_name: string; owner_birthdate: string; email: string | null; mobile: string | null }>(
      `SELECT v.id, v.business_name, v.user_id, v.standing, v.id_number, v.tin, v.registration_no, v.owner_name, v.owner_birthdate, u.email, u.mobile
         FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1 FOR UPDATE OF v`, [vendorId])).rows[0];
    if (!v) throw fail("Vendor not found", "Refresh the page.", 404);
    if (v.standing === "banned") throw fail("Already banned", `${v.business_name} is already terminated. Refresh the page.`, 409);
    const today = todayISO();
    const leases = (await c.query<{ id: number; unit_code: string }>(`SELECT id, unit_code FROM leases WHERE vendor_id = $1 AND status IN ${LIVE_LEASE}`, [vendorId])).rows;
    for (const l of leases) {
      await endLeaseIn(c, actor, l.id, { effective: today, reason: `Terminated: ${r}` }, "terminated");
      await c.query("UPDATE units SET status = 'available' WHERE code = $1 AND status <> 'archived'", [l.unit_code]);
    }
    const holds = (await c.query<{ unit_code: string }>(
      `UPDATE reservations SET status = 'lapsed', closed_at = NOW() WHERE vendor_id = $1 AND status IN ${LIVE_RESERVATION} AND closed_at IS NULL RETURNING unit_code`, [vendorId])).rows;
    for (const h of holds) await c.query("UPDATE units SET status = 'available' WHERE code = $1 AND status = 'reserved'", [h.unit_code]);
    await c.query("UPDATE vendors SET standing = 'banned', identity_status = 'banned', suspended_at = NULL WHERE id = $1", [vendorId]);
    if (v.user_id) await c.query("UPDATE users SET status = 'banned' WHERE id = $1", [v.user_id]);
    const ban = (await c.query<{ id: number }>(
      `INSERT INTO bans (vendor_id, id_number, tin, registration_no, owner_name, owner_birthdate, email, mobile, reason, banned_by, banned_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW()) RETURNING id`,
      [vendorId, v.id_number, v.tin, v.registration_no, v.owner_name, v.owner_birthdate, v.email, v.mobile, r, actor.userId])).rows[0];
    const { balance } = await vendorBalance(vendorId, c);
    await audit({ actorId: actor.userId, action: "VENDOR_TERMINATED", entity: vendorId, ip: actor.ip,
      before: { standing: v.standing }, after: { standing: "banned", ban: ban.id, reason: r, leases: leases.map((l) => l.id), units: leases.map((l) => l.unit_code), balance_left: Number(balance) } }, c);
    return { vendor: v.business_name, userId: v.user_id, email: v.email, units: leases.map((l) => l.unit_code) };
  });
  // 10.10 step 1: every session ends at once (08 D12).
  if (out.userId) await revokeAllForUser(out.userId, "banned");
  if (out.email) await sendEmail(out.email, "Lease terminated", "Your lease has ended and your account is no longer active. Contact the property office.");
  return { vendor: out.vendor, units: out.units };
}

/** 10.4 step 3: the vendor acknowledges the final warning. */
export async function acknowledge(actor: Actor, vendorId: string) {
  return tx(async (c) => {
    const v = await lockVendor(c, vendorId);
    if (!v) throw fail("Vendor not found", "Refresh the page.", 404);
    if (v.final_warning_ack) return { at: v.final_warning_ack, already: true };
    const at = (await c.query<{ at: string }>("UPDATE vendors SET final_warning_ack = NOW() WHERE id = $1 RETURNING final_warning_ack AS at", [vendorId])).rows[0].at;
    await audit({ actorId: actor.userId, action: "FINAL_WARNING_ACKNOWLEDGED", entity: vendorId, ip: actor.ip, after: { at } }, c);
    return { at, already: false };
  });
}

/** Must the vendor acknowledge before using the portal (10.4 step 3)? Only at the final-warning level. */
export async function mustAcknowledge(vendorId: string): Promise<boolean> {
  const v = await q1<{ standing: string; final_warning_ack: string | null }>("SELECT standing, final_warning_ack FROM vendors WHERE id = $1", [vendorId]);
  if (!v || v.final_warning_ack || v.standing === "suspended" || v.standing === "banned") return false;
  const { level } = await vendorLevel(vendorId);
  return level === "final_warning";
}

/** Days since a violation was recorded, as Manila calendar days. */
export const daysSince = (recordedAt: string, now: number = Date.now()) => dayIndex(now) - dayIndex(recordedAt);

/** 10.8: the vendor disputes a violation once, within 7 days, after acknowledging. */
export async function fileDispute(actor: Actor, vendorId: string, violationId: number, explanation: string, file: File | null) {
  const fields: Record<string, string> = {};
  if (explanation.trim().length < MIN_TEXT) fields.reason = REASON_ERR;
  const fe = file && file.size ? disputeFileError({ name: file.name, size: file.size }) : "";
  if (fe) fields.proof = fe;
  if (Object.keys(fields).length) throw fail("Dispute not sent", Object.values(fields)[0], 422, fields);
  if (await mustAcknowledge(vendorId)) throw fail("Acknowledge first", "Press I acknowledge on your final warning first.", 409);
  const window = await setting("dispute_window_days");
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const st = (await c.query<{ standing: string }>("SELECT standing FROM vendors WHERE id = $1", [vendorId])).rows[0];
    if (st?.standing === "suspended") { blocked = fail("Not available", "Your account is suspended. Contact the property office.", 403); return null; }
    const v = (await c.query<{ id: number; vendor_id: string; vtype: string; status: string; recorded_at: string }>(
      "SELECT id, vendor_id, vtype, status, recorded_at FROM violations WHERE id = $1 FOR UPDATE", [violationId])).rows[0];
    // Vendors only ever see their own records (CLAUDE.md): another vendor's violation reads as 403.
    if (!v || v.vendor_id !== vendorId) { blocked = fail("Not allowed", "You can only dispute your own violations.", 403); return null; }
    const done = (await c.query("SELECT 1 FROM disputes WHERE violation_id = $1", [violationId])).rowCount;
    if (done) { blocked = fail("Already disputed", "You can only dispute a violation once.", 409); return null; }
    if (v.status !== "active") { blocked = fail("Can't dispute", "This violation can no longer be disputed.", 409); return null; }
    if (daysSince(v.recorded_at) >= window) {
      await audit({ actorId: actor.userId, action: "DISPUTE_REFUSED", entity: `${vendorId} violation ${violationId}`, ip: actor.ip, result: "blocked", after: { reason: "dispute window closed" } }, c);
      blocked = fail("Dispute window closed", `You can dispute a violation within ${window} days of the day it was recorded.`, 409); return null;
    }
    let stored: { key: string; name: string } | null = null;
    if (file && file.size) {
      const s = await storeUpload(file, actor.userId, c);
      if ("error" in s) { blocked = fail("Dispute not sent", s.error, 422, { proof: s.error } as never); return null; }
      stored = s;
    }
    const d = (await c.query<{ id: number; filed_at: string }>(
      "INSERT INTO disputes (violation_id, explanation, filed_at, file_key, file_name) VALUES ($1, $2, NOW(), $3, $4) RETURNING id, filed_at",
      [violationId, explanation.trim(), stored?.key ?? null, stored?.name ?? null])).rows[0];
    await c.query("UPDATE violations SET status = 'under_dispute' WHERE id = $1", [violationId]);
    const name = (await c.query<{ business_name: string }>("SELECT business_name FROM vendors WHERE id = $1", [vendorId])).rows[0].business_name;
    await audit({ actorId: actor.userId, action: "DISPUTE_FILED", entity: `${vendorId} violation ${violationId}`, ip: actor.ip,
      before: { status: "active" }, after: { status: "under_dispute", dispute: d.id, proof: stored?.name } }, c);
    const due = mediumDate(new Date(new Date(d.filed_at).getTime() + 7 * 86400000));
    await notifyRole("property_manager", "violation", `Dispute received: ${name}`, `${VTYPE_LABEL[v.vtype]} violation; decide by ${due.replace(/, \d{4}$/, "")}`, c);
    await escalate(c, vendorId, actor.userId, false, true);
    // HF-Mirror-States 16, vendor side.
    await notify(actor.userId, "violation", "Dispute sent", "Waiting for the Property Manager. This violation doesn't count toward suspension until decided.", c);
    return { id: d.id };
  });
  if (blocked) throw blocked;
  return out!;
}

/** 10.8 steps 3 and 4: the Property Manager upholds or removes a disputed violation, with a reason. */
export async function decideDispute(actor: Actor, disputeId: number, decision: "upheld" | "removed", reason: string) {
  if (reason.trim().length < MIN_TEXT) throw fail("Please fix 1 field", REASON_ERR, 422, { reason: REASON_ERR });
  return tx(async (c) => {
    const d = (await c.query<{ id: number; violation_id: number; decision: string | null; vendor_id: string; vtype: string; business_name: string; user_id: number | null }>(
      `SELECT d.id, d.violation_id, d.decision, v.vendor_id, v.vtype, ve.business_name, ve.user_id
         FROM disputes d JOIN violations v ON v.id = d.violation_id JOIN vendors ve ON ve.id = v.vendor_id
        WHERE d.id = $1 FOR UPDATE OF d`, [disputeId])).rows[0];
    if (!d) throw fail("Dispute not found", "Refresh the page.", 404);
    if (d.decision) throw fail("Already decided", "Another staff member decided this dispute. Refresh the page.", 409);
    await c.query("UPDATE disputes SET decision = $2, decision_reason = $3, decided_by = $4, decided_at = NOW() WHERE id = $1",
      [disputeId, decision, reason.trim(), actor.userId]);
    await c.query("UPDATE violations SET status = $2 WHERE id = $1", [d.violation_id, decision === "upheld" ? "active" : "removed"]);
    await audit({ actorId: actor.userId, action: decision === "upheld" ? "DISPUTE_UPHELD" : "DISPUTE_REMOVED", entity: `${d.vendor_id} violation ${d.violation_id}`, ip: actor.ip,
      before: { status: "under_dispute" }, after: { status: decision === "upheld" ? "active" : "removed", reason: reason.trim() } }, c);
    const e = await escalate(c, d.vendor_id, actor.userId, decision === "upheld", true);
    if (d.user_id) {
      const again = e && "up" in e && e.up && e.level === "final_warning" ? " You are at final warning again." : "";
      await notify(d.user_id, "violation", decision === "upheld" ? "Violation upheld" : "Violation removed",
        `${VTYPE_LABEL[d.vtype]}: reason from the Property Manager: "${reason.trim()}"${decision === "removed" ? " It stays in your history as Removed and never counts." : " It counts again toward your standing."}${again}`, c);
    }
    return { vendor: d.business_name, vendorId: d.vendor_id };
  });
}

// ---------- Reads ----------

export type ViolationRow = {
  id: number; vendor_id: string; vtype: string; description: string; status: string; source: string; recorded_at: string;
  recorded_by_name: string | null; recorded_by_role: string | null; file_name: string | null; has_file: boolean;
  dispute_id: number | null; explanation: string | null; filed_at: string | null; decision: string | null; decision_reason: string | null;
  decided_at: string | null; dispute_file: string | null;
};

const VIOLATION_SELECT = `
  SELECT v.id, v.vendor_id, v.vtype, v.description, v.status, v.source, v.recorded_at,
         u.full_name AS recorded_by_name, u.role AS recorded_by_role, v.file_name, v.file_key IS NOT NULL AS has_file,
         d.id AS dispute_id, d.explanation, d.filed_at, d.decision, d.decision_reason, d.decided_at, d.file_name AS dispute_file
    FROM violations v LEFT JOIN users u ON u.id = v.recorded_by LEFT JOIN disputes d ON d.violation_id = v.id`;

/** A vendor's violations in the counting window, plus decided/removed ones kept in history (newest first). */
export async function vendorViolations(vendorId: string): Promise<ViolationRow[]> {
  const months = await setting("violation_window_months");
  return q<ViolationRow>(`${VIOLATION_SELECT}
    WHERE v.vendor_id = $1 AND (v.recorded_at > NOW() - make_interval(months => $2) OR v.status <> 'expired')
    ORDER BY v.recorded_at DESC, v.id DESC`, [vendorId, months]);
}

export async function allViolations(): Promise<ViolationRow[]> {
  return q<ViolationRow>(`${VIOLATION_SELECT} ORDER BY v.recorded_at DESC, v.id DESC`);
}

export type StaffVendor = {
  id: string; name: string; unit: string | null; standing: string; level: Level; count: number; unpaid90: boolean;
  balance: number; lift: "balance" | "permit" | null; ack: string | null; suspendReason: string | null;
};

/** Vendors on the Violations page: anyone with a violation, or suspended or banned (screen AK). */
export async function staffVendors(): Promise<StaffVendor[]> {
  const rows = await q<{ id: string; business_name: string; standing: string; final_warning_ack: string | null; suspend_reason: string | null; unit: string | null }>(
    `SELECT v.id, v.business_name, v.standing, v.final_warning_ack, v.suspend_reason,
            (SELECT string_agg(l.unit_code, ', ' ORDER BY l.unit_code) FROM leases l WHERE l.vendor_id = v.id AND l.status IN ${LIVE_LEASE}) AS unit
       FROM vendors v
      WHERE v.standing IN ('suspended','banned') OR EXISTS (SELECT 1 FROM violations x WHERE x.vendor_id = v.id AND x.status <> 'expired')
      ORDER BY v.id`);
  const out: StaffVendor[] = [];
  for (const r of rows) {
    const lv = await vendorLevel(r.id);
    const bal = await vendorBalance(r.id);
    out.push({ id: r.id, name: r.business_name, unit: r.unit, standing: r.standing, level: lv.level, count: lv.count, unpaid90: lv.unpaid90,
      balance: Number(bal.balance), lift: await liftReason(r.id), ack: r.final_warning_ack, suspendReason: r.suspend_reason });
  }
  return out;
}

/** Vendors the Record-a-violation form can name: verified, not banned. */
export async function recordableVendors() {
  return q<{ id: string; name: string; count: number }>(
    `SELECT v.id, v.business_name AS name, 0 AS count FROM vendors v
      WHERE v.standing <> 'banned' AND v.identity_status <> 'banned'
        AND (EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ${LIVE_LEASE})
             OR EXISTS (SELECT 1 FROM violations x WHERE x.vendor_id = v.id))
      ORDER BY v.business_name`);
}

export async function banFor(vendorId: string) {
  return q1<{ reason: string; banned_at: string; banned_by_name: string | null }>(
    `SELECT b.reason, b.banned_at, u.full_name AS banned_by_name FROM bans b LEFT JOIN users u ON u.id = b.banned_by
      WHERE b.vendor_id = $1 AND b.lifted_at IS NULL ORDER BY b.banned_at DESC LIMIT 1`, [vendorId]);
}

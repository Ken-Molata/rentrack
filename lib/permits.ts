// Business permits: vendor upload, staff review (approve, reject, mark for city verification) and the queue
// (03 5.1 to 5.4, 5.11, 5.12, 10.9, 10.12; 08 D16). Server only.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { bump, countSince } from "./counters";
import { pool, q, q1, tx } from "./db";
import { storeUpload } from "./files";
import { LeaseError } from "./leases";
import { sendEmail } from "./mailer";
import { notify, notifyRole } from "./notify";
import {
  normName, PERMIT_CHECKS, PERMIT_REJECT_CODES, PERMIT_TYPE_OPTIONS, PERMIT_UPLOADS_PER_HOUR, permitErrors, type PermitForm,
} from "./permit-rules";
import { addDays, clock, mediumDate, todayISO } from "./time";

type Actor = { userId: number; ip: string };

export type PermitRow = {
  id: number; vendor_id: string; permit_type: string; permit_no: string; valid_from: string | null; expires_on: string;
  status: string; live_status: string; days_to_expiry: number; checklist: Record<string, unknown> | null;
  reviewed_by: number | null; reviewed_at: string | null; reject_reason: string | null; review_note: string | null;
  uploaded_at: string; file_key: string | null; file_name: string | null; business_on_permit: string | null; owner_on_permit: string | null;
  business_name: string; owner_name: string; in_person_check_at: string | null; email: string | null; reviewer: string | null;
  size_bytes: number | null; unit: string | null;
};

const SELECT = `SELECT p.id, p.vendor_id, p.permit_type, p.permit_no, p.valid_from, p.expires_on, p.status, p.live_status,
    p.days_to_expiry, p.checklist, p.reviewed_by, p.reviewed_at, p.reject_reason, p.review_note, p.uploaded_at, p.file_key,
    p.file_name, p.business_on_permit, p.owner_on_permit, v.business_name, v.owner_name, v.in_person_check_at, u.email,
    r.full_name AS reviewer, s.size_bytes,
    (SELECT string_agg(l.unit_code, ', ' ORDER BY l.unit_code) FROM leases l
      WHERE l.vendor_id = p.vendor_id AND l.status IN ('active','conditional','ending')) AS unit
  FROM v_permit_status p JOIN vendors v ON v.id = p.vendor_id LEFT JOIN users u ON u.id = v.user_id
  LEFT JOIN users r ON r.id = p.reviewed_by LEFT JOIN stored_files s ON s.key = p.file_key`;

export const typeLabel = (t: string) => PERMIT_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t;

export async function getPermit(id: number): Promise<PermitRow | null> {
  return q1<PermitRow>(`${SELECT} WHERE p.id = $1`, [id]);
}

export async function vendorPermits(vendorId: string): Promise<PermitRow[]> {
  return q<PermitRow>(`${SELECT} WHERE p.vendor_id = $1 ORDER BY p.uploaded_at DESC, p.id DESC`, [vendorId]);
}

export type VendorIdentity = { id: string; business_name: string; owner_name: string; identity_status: string; standing: string; user_id: number | null };

export async function vendorOfUser(userId: number): Promise<VendorIdentity | null> {
  return q1<VendorIdentity>("SELECT id, business_name, owner_name, identity_status, standing, user_id FROM vendors WHERE user_id = $1", [userId]);
}

/** Uploads left this hour and, when none are left, when the next one frees up (03 10.9). */
export async function uploadQuota(vendorId: string) {
  const used = await countSince("permit_upload", vendorId, 60);
  let nextAt: string | null = null;
  if (used >= PERMIT_UPLOADS_PER_HOUR) {
    const r = await q1<{ at: string }>(
      `SELECT created_at + interval '1 hour' AS at FROM system_counters WHERE counter = 'permit_upload' AND subject = $1
         AND created_at > NOW() - interval '1 hour' ORDER BY created_at LIMIT 1 OFFSET $2`, [vendorId, used - PERMIT_UPLOADS_PER_HOUR]);
    nextAt = r?.at ?? null;
  }
  return { left: Math.max(0, PERMIT_UPLOADS_PER_HOUR - used), nextAt };
}

export const quotaMessage = (nextAt: string | null) =>
  `You've used all ${PERMIT_UPLOADS_PER_HOUR} uploads this hour. Try again${nextAt ? ` at ${clock(nextAt)}` : " later"}.`;

/** 03 5.1 step 8: re-check everything, store the file under a random name, save a Pending Review permit. */
export async function submitPermit(actor: Actor, vendorId: string, form: PermitForm, file: File | null) {
  const v = await q1<VendorIdentity>("SELECT id, business_name, owner_name, identity_status, standing, user_id FROM vendors WHERE id = $1", [vendorId]);
  if (!v || v.identity_status === "banned") throw new LeaseError("Upload refused", "Contact the property office.", 403);
  const quota = await uploadQuota(vendorId);
  if (quota.left <= 0) {
    await audit({ actorId: actor.userId, action: "PERMIT_UPLOAD_BLOCKED", entity: vendorId, ip: actor.ip, result: "blocked", after: { reason: "upload limit" } });
    throw new LeaseError("Upload limit reached", quotaMessage(quota.nextAt), 429);
  }
  const today = todayISO();
  const meta = file ? { name: file.name, size: file.size, type: file.type } : null;
  const errs = permitErrors(form, meta, { business: v.business_name, owner: v.owner_name }, today);
  if (Object.keys(errs).length) {
    const n = Object.keys(errs).length;
    const e = new LeaseError(`Please fix ${n} ${n === 1 ? "item" : "items"}`, "Your permit wasn't submitted.", 422);
    (e as LeaseError & { fields?: Record<string, string> }).fields = errs as Record<string, string>;
    throw e;
  }
  return tx(async (c) => {
    const stored = await storeUpload(file!, actor.userId, c);
    if ("error" in stored) {
      const e = new LeaseError("Please fix 1 item", "Your permit wasn't submitted.", 422);
      (e as LeaseError & { fields?: Record<string, string> }).fields = { file: stored.error };
      throw e;
    }
    await c.query("UPDATE stored_files SET claimed = TRUE WHERE key = $1", [stored.key]);
    const p = (await c.query<{ id: number }>(
      `INSERT INTO permits (vendor_id, permit_type, permit_no, valid_from, expires_on, status, uploaded_at, file_key, file_name,
                            business_on_permit, owner_on_permit)
       VALUES ($1, $2, $3, $4, $5, 'pending_review', NOW(), $6, $7, $8, $9) RETURNING id`,
      [vendorId, form.type, form.no.trim().toUpperCase(), form.type === "special" ? form.from : null, form.exp, stored.key, stored.name,
        form.biz.trim(), form.owner.trim()])).rows[0];
    await bump("permit_upload", vendorId, `permit ${p.id}`, c);
    // Amended permit: the vendor needs re-verification until the permit is approved (03 5.11 step 2.3, 5.9 step 4).
    if (form.type === "amended" && v.identity_status === "verified") {
      await c.query("UPDATE vendors SET identity_status = 'reverification_needed' WHERE id = $1", [vendorId]);
      await audit({ actorId: actor.userId, action: "VENDOR_REVERIFICATION_NEEDED", entity: vendorId, ip: actor.ip,
        before: { identity_status: "verified" }, after: { identity_status: "reverification_needed", reason: `amended permit ${p.id}` } }, c);
    }
    await audit({ actorId: actor.userId, action: "PERMIT_UPLOADED", entity: `permit ${p.id}`, ip: actor.ip,
      after: { vendor: vendorId, type: form.type, permit_no: form.no.trim().toUpperCase(), expires_on: form.exp, file: stored.key } }, c);
    if (v.user_id) await notify(v.user_id, "permit", "Permit received", `${stored.name} (exp ${mediumDate(form.exp)}) is waiting for review.`, c);
    await notifyRole("compliance_officer", "permit", "New permit submitted", `${vendorId} · ${v.business_name} uploaded a ${typeLabel(form.type).toLowerCase()} for review.`, c);
    return { id: p.id, name: stored.name, exp: form.exp };
  });
}

async function lockOpen(c: PoolClient, id: number) {
  const p = (await c.query<{ id: number; vendor_id: string; status: string; permit_type: string; permit_no: string; expires_on: string }>(
    "SELECT id, vendor_id, status, permit_type, permit_no, expires_on FROM permits WHERE id = $1 FOR UPDATE", [id])).rows[0];
  if (!p) throw new LeaseError("Permit not found", "Refresh the page.", 404);
  if (!["pending_review", "city_verification"].includes(p.status)) {
    throw new LeaseError("Already decided", "Another reviewer decided this permit. Refresh the page to see its current state.", 409);
  }
  return p;
}

async function vendorContact(c: PoolClient, vendorId: string) {
  return (await c.query<{ user_id: number | null; email: string | null; business_name: string }>(
    "SELECT v.user_id, u.email, v.business_name FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1", [vendorId])).rows[0];
}

/** Other vendors that use the same permit number (03 5.12 item 8). */
export async function sameNumberVendors(permitNo: string, vendorId: string, c?: PoolClient): Promise<string[]> {
  const r = await (c ?? pool).query<{ vendor_id: string }>(
    `SELECT DISTINCT vendor_id FROM permits WHERE vendor_id <> $2 AND status <> 'rejected'
       AND regexp_replace(lower(permit_no), '[^a-z0-9]', '', 'g') = regexp_replace(lower($1), '[^a-z0-9]', '', 'g') ORDER BY 1`,
    [permitNo, vendorId]);
  return r.rows.map((x) => x.vendor_id);
}

export type ReviewInput = { checks: Record<string, boolean>; typedNo: string; typedExp: string };

function checklistJson(i: ReviewInput, unique: string[]) {
  const checks: Record<string, boolean> = {};
  for (const k of PERMIT_CHECKS) checks[k.k] = !!i.checks?.[k.k];
  return { checks, typed_no: i.typedNo?.trim() || null, typed_exp: i.typedExp || null, same_number: unique };
}

/** 03 5.3 and 5.12: every checklist item ticked, typed number and date match, not expired. */
export async function approvePermit(actor: Actor, id: number, i: ReviewInput) {
  return tx(async (c) => {
    const p = await lockOpen(c, id);
    const fields: Record<string, string> = {};
    if (!i.typedNo?.trim()) fields.typedNo = "Type the permit number as printed.";
    else if (normName(i.typedNo) !== normName(p.permit_no)) fields.typedNo = `Doesn't match what the vendor entered (${p.permit_no}).`;
    if (!i.typedExp) fields.typedExp = "Type the expiration date as printed.";
    else if (i.typedExp !== p.expires_on) fields.typedExp = `Doesn't match what the vendor entered (${mediumDate(p.expires_on)}).`;
    else if (i.typedExp < todayISO()) fields.typedExp = "This permit is already expired. Reject it and ask for a current permit.";
    if (Object.keys(fields).length) {
      const e = new LeaseError("Can't approve yet", "Fix the highlighted difference, or reject the permit with a reason.", 422);
      (e as LeaseError & { fields?: Record<string, string> }).fields = fields;
      throw e;
    }
    if (PERMIT_CHECKS.some((k) => !i.checks?.[k.k])) throw new LeaseError("Can't approve yet", "Tick every checklist item before approving.", 422);
    const unique = await sameNumberVendors(p.permit_no, p.vendor_id, c);
    const status = p.expires_on <= addDays(todayISO(), 30) ? "expiring" : "approved";
    await c.query(
      `UPDATE permits SET status = $2, checklist = $3, reviewed_by = $4, reviewed_at = NOW(), reject_reason = NULL WHERE id = $1`,
      [id, status, JSON.stringify(checklistJson(i, unique)), actor.userId]);
    // Clear the in-person flag; an amended permit ends re-verification; a conditional lease becomes regular.
    await c.query("UPDATE vendors SET in_person_check_at = NULL WHERE id = $1", [p.vendor_id]);
    if (p.permit_type === "amended") {
      await c.query("UPDATE vendors SET identity_status = 'verified' WHERE id = $1 AND identity_status = 'reverification_needed'", [p.vendor_id]);
    }
    const cond = await c.query<{ id: number }>("UPDATE leases SET status = 'active' WHERE vendor_id = $1 AND status = 'conditional' RETURNING id", [p.vendor_id]);
    await audit({ actorId: actor.userId, action: "PERMIT_APPROVED", entity: `permit ${id}`, ip: actor.ip,
      before: { status: p.status }, after: { status, vendor: p.vendor_id, same_number: unique, conditional_leases_activated: cond.rows.map((r) => r.id) } }, c);
    const v = await vendorContact(c, p.vendor_id);
    const body = `Your ${typeLabel(p.permit_type).toLowerCase()} ${p.permit_no} is approved. It is valid until ${mediumDate(p.expires_on)}.`;
    if (v.user_id) await notify(v.user_id, "permit", "Permit approved", body, c);
    if (v.email) await sendEmail(v.email, "Permit approved", body);
    return { vendorId: p.vendor_id, status };
  });
}

export type RejectInput = { code: string; note: string; checks?: Record<string, boolean>; typedNo?: string; typedExp?: string };

/** 03 5.4: reason required (10 to 500 characters); three rejections in a row flag an in-person check (10.9). */
export async function rejectPermit(actor: Actor, id: number, i: RejectInput) {
  const note = String(i.note ?? "").trim();
  const fields: Record<string, string> = {};
  if (!PERMIT_REJECT_CODES.includes(i.code)) fields.code = "Choose a reason.";
  if (note.length < 10) fields.note = "Reason must be at least 10 characters";
  else if (note.length > 500) fields.note = "Reason must be at most 500 characters";
  if (Object.keys(fields).length) {
    const e = new LeaseError("Please fix the reason", Object.values(fields)[0], 422);
    (e as LeaseError & { fields?: Record<string, string> }).fields = fields;
    throw e;
  }
  return tx(async (c) => {
    const p = await lockOpen(c, id);
    const label = (await c.query<{ label: string }>("SELECT label FROM rejection_reasons WHERE code = $1", [i.code])).rows[0]?.label ?? i.code;
    const unique = await sameNumberVendors(p.permit_no, p.vendor_id, c);
    await c.query(
      `UPDATE permits SET status = 'rejected', reject_reason = $2, review_note = $3, checklist = $4, reviewed_by = $5, reviewed_at = NOW() WHERE id = $1`,
      [id, i.code, note, JSON.stringify(checklistJson({ checks: i.checks ?? {}, typedNo: i.typedNo ?? "", typedExp: i.typedExp ?? "" }, unique)), actor.userId]);
    await bump("rejected_permit", p.vendor_id, `permit ${id}`, c);
    await audit({ actorId: actor.userId, action: "PERMIT_REJECTED", entity: `permit ${id}`, ip: actor.ip,
      before: { status: p.status }, after: { status: "rejected", vendor: p.vendor_id, reason: i.code, note } }, c);
    // Three decided permits in a row rejected (03 10.9).
    const last = (await c.query<{ status: string }>(
      `SELECT status FROM permits WHERE vendor_id = $1 AND reviewed_at IS NOT NULL AND status <> 'city_verification'
        ORDER BY reviewed_at DESC, id DESC LIMIT 3`, [p.vendor_id])).rows;
    const v = await vendorContact(c, p.vendor_id);
    let flagged = false;
    if (last.length === 3 && last.every((x) => x.status === "rejected")) {
      const r = await c.query("UPDATE vendors SET in_person_check_at = NOW() WHERE id = $1 AND in_person_check_at IS NULL", [p.vendor_id]);
      if (r.rowCount) {
        flagged = true;
        await audit({ actorId: null, action: "VENDOR_IN_PERSON_CHECK", entity: p.vendor_id, after: { reason: "3 rejected permits in a row" } }, c);
        await notifyRole("compliance_officer", "permit", "In-person check needed",
          `${p.vendor_id} · ${v.business_name} had 3 permits rejected in a row. Check the next permit at the office.`, c);
      }
    }
    const body = `${label}. ${note}`;
    if (v.user_id) await notify(v.user_id, "permit", "Permit rejected", body, c);
    if (v.email) await sendEmail(v.email, "Permit rejected", `Your permit ${p.permit_no} was rejected. Reason: ${body} Upload a corrected permit in the portal.`);
    return { vendorId: p.vendor_id, business: v.business_name, flagged };
  });
}

/** 03 5.12 item 7: keep it in review while the city confirms the permit; the checklist so far is saved. */
export async function markCityVerification(actor: Actor, id: number, i: ReviewInput) {
  return tx(async (c) => {
    const p = await lockOpen(c, id);
    const unique = await sameNumberVendors(p.permit_no, p.vendor_id, c);
    await c.query("UPDATE permits SET status = 'city_verification', checklist = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $1",
      [id, JSON.stringify(checklistJson(i, unique)), actor.userId]);
    await audit({ actorId: actor.userId, action: "PERMIT_CITY_VERIFICATION", entity: `permit ${id}`, ip: actor.ip,
      before: { status: p.status }, after: { status: "city_verification", vendor: p.vendor_id } }, c);
    return { vendorId: p.vendor_id };
  });
}

// ---------- Queue (screen E) ----------

export type QueueTab = "pending" | "expiring" | "expired" | "missing" | "approved" | "rejected";
export const QUEUE_TABS: { k: QueueTab; label: string }[] = [
  { k: "pending", label: "Pending Review" }, { k: "expiring", label: "Expiring ≤ 30 days" }, { k: "expired", label: "Flagged – Expired" },
  { k: "missing", label: "Missing" }, { k: "approved", label: "Approved" }, { k: "rejected", label: "Rejected" },
];

// A vendor's current permit is the newest approved one; it is flagged only when no valid permit is left.
const VALID = "live_status IN ('approved','expiring')";
const CURRENT = `NOT EXISTS (SELECT 1 FROM v_permit_status n WHERE n.vendor_id = p.vendor_id AND n.${VALID} AND n.expires_on > p.expires_on)`;
const OPEN_LEASE = "EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending'))";

const TAB_WHERE: Record<Exclude<QueueTab, "missing">, string> = {
  pending: "p.live_status IN ('pending_review','city_verification')",
  expiring: `p.live_status = 'expiring' AND ${CURRENT}`,
  expired: `p.live_status = 'expired' AND NOT EXISTS (SELECT 1 FROM v_permit_status n WHERE n.vendor_id = p.vendor_id AND n.${VALID})
            AND NOT EXISTS (SELECT 1 FROM v_permit_status n WHERE n.vendor_id = p.vendor_id AND n.live_status = 'expired' AND n.expires_on > p.expires_on)
            AND v.identity_status <> 'banned'`,
  approved: `p.${VALID}`,
  rejected: "p.live_status = 'rejected'",
};
const TAB_ORDER: Record<Exclude<QueueTab, "missing">, string> = {
  pending: "p.uploaded_at ASC, p.id ASC", expiring: "p.expires_on ASC", expired: "p.expires_on ASC",
  approved: "p.reviewed_at DESC NULLS LAST, p.id DESC", rejected: "p.reviewed_at DESC NULLS LAST, p.id DESC",
};

export async function queue(tab: Exclude<QueueTab, "missing">, search: string): Promise<PermitRow[]> {
  const s = search.trim();
  return q<PermitRow>(
    `${SELECT} WHERE ${TAB_WHERE[tab]} ${s ? "AND (p.vendor_id ILIKE $1 OR v.business_name ILIKE $1 OR p.permit_no ILIKE $1)" : ""}
     ORDER BY ${TAB_ORDER[tab]} LIMIT 200`, s ? [`%${s}%`] : []);
}

export type MissingRow = { id: string; business_name: string; owner_name: string; unit: string | null; lease_start: string | null; permit_due: string | null };

/** Vendors with an open lease and no valid or pending permit on file (03 5.5 step 1.3). */
export async function missingPermits(search = ""): Promise<MissingRow[]> {
  const s = search.trim();
  return q<MissingRow>(
    `SELECT v.id, v.business_name, v.owner_name,
            (SELECT string_agg(l.unit_code, ', ') FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending')) AS unit,
            (SELECT MIN(l.start_date) FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending')) AS lease_start,
            (SELECT MIN(l.permit_due) FROM leases l WHERE l.vendor_id = v.id AND l.status = 'conditional') AS permit_due
       FROM vendors v
      WHERE ${OPEN_LEASE} AND NOT EXISTS (SELECT 1 FROM v_permit_status p WHERE p.vendor_id = v.id AND p.live_status <> 'rejected')
        ${s ? "AND (v.id ILIKE $1 OR v.business_name ILIKE $1)" : ""}
      ORDER BY v.id`, s ? [`%${s}%`] : []);
}

export async function queueCounts() {
  const r = await q1<{ pending: number; expiring: number; expired: number }>(
    `SELECT (SELECT COUNT(*) FROM v_permit_status p JOIN vendors v ON v.id = p.vendor_id WHERE ${TAB_WHERE.pending})::int AS pending,
            (SELECT COUNT(*) FROM v_permit_status p JOIN vendors v ON v.id = p.vendor_id WHERE ${TAB_WHERE.expiring})::int AS expiring,
            (SELECT COUNT(*) FROM v_permit_status p JOIN vendors v ON v.id = p.vendor_id WHERE ${TAB_WHERE.expired})::int AS expired`);
  const missing = (await missingPermits()).length;
  return { ...r!, missing };
}

// Vendor applications: submit, auto-match, review decisions, send back, verify, reject, resubmit
// (03 5.6 to 5.8, 5.14, 5.15, 10.11). Server only.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { hashPassword } from "./auth";
import { bump } from "./counters";
import { pool, q, tx } from "./db";
import { LeaseError } from "./leases";
import { sendEmail } from "./mailer";
import { notify, notifyRole } from "./notify";
import { banMatch, duplicateMatch, registryHits } from "./registry";
import { applyErrors, BLOCK_MSG, docList, normalizeMobile, type ApplyForm, type DocKey } from "./apply-rules";
import { DOC_LABEL, docChecks, docFields, requiredDocTypes, type AppTyped, type DocType } from "./application-docs";
import { todayISO } from "./time";
import { openUnitCodes } from "./units";

type Actor = { userId: number | null; ip: string };
export type AppRow = AppTyped & {
  id: string; user_id: number | null; registration: string; id_type: string | null; preferred_unit: string | null; status: string;
  check_result: string; check_detail: string | null; submitted_at: string; resubmitted_at: string | null; decided_by: number | null;
  decided_at: string | null; decision_reason: string | null; vendor_id: string | null; representative: boolean; id_two_sides: boolean;
  email: string | null; mobile: string | null; applicant_name: string | null;
};

const APP_SELECT = `SELECT a.*, a.permit_expires::text AS permit_expires, a.owner_birthdate::text AS owner_birthdate,
  u.email, u.mobile, u.full_name AS applicant_name FROM applications a LEFT JOIN users u ON u.id = a.user_id`;

export async function getApplication(id: string, c?: PoolClient): Promise<AppRow | null> {
  const r = await (c ?? pool).query<AppRow>(`${APP_SELECT} WHERE a.id = $1`, [id]);
  return r.rows[0] ?? null;
}

/** The newest application of a login account (screen AQ). */
export async function latestApplicationOf(userId: number): Promise<AppRow | null> {
  return (await q<AppRow>(`${APP_SELECT} WHERE a.user_id = $1 ORDER BY a.submitted_at DESC LIMIT 1`, [userId]))[0] ?? null;
}

async function nextAppId(c: PoolClient, today: string) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('next_app_id'))");
  const r = await c.query<{ n: number }>("SELECT COALESCE(MAX(split_part(id, '-', 3)::int), 0) + 1 AS n FROM applications");
  return `APP-${today.slice(0, 4)}-${String(r.rows[0].n).padStart(4, "0")}`;
}

async function nextVendorId(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('next_vendor_id'))");
  const r = await c.query<{ n: number }>("SELECT COALESCE(MAX(substring(id from 3)::int), 0) + 1 AS n FROM vendors WHERE id ~ '^V-[0-9]+$'");
  return `V-${r.rows[0].n}`;
}

const ocrOn = () => process.env.OCR_ENABLED === "true";

/**
 * Auto-match for one document (03 5.14). Text recognition is optional (08 D6): when it is off, every typed field is
 * stored as "Couldn't read" and staff compare by eye. The permit number is also checked against all vendors.
 */
export async function runAutoMatch(c: PoolClient, docId: number, t: DocType, a: AppTyped, vendorId: string | null) {
  await c.query("DELETE FROM document_matches WHERE document_id = $1", [docId]);
  for (const [field, typed] of docFields(t, a)) {
    await c.query("INSERT INTO document_matches (document_id, field, typed_value, read_value, result, score, checked_at) VALUES ($1, $2, $3, NULL, 'unread', 0, NOW())",
      [docId, field, typed]);
  }
  if (t === "business_permit" && a.permit_no) {
    const other = await c.query<{ vendor_id: string }>(
      `SELECT vendor_id FROM permits WHERE lower(regexp_replace(permit_no, '[\\s-]', '', 'g')) = lower(regexp_replace($1, '[\\s-]', '', 'g'))
         AND vendor_id IS DISTINCT FROM $2 LIMIT 1`, [a.permit_no, vendorId]);
    const hit = other.rows[0]?.vendor_id;
    await c.query("INSERT INTO document_matches (document_id, field, typed_value, read_value, result, score, checked_at) VALUES ($1, 'Used by another vendor', 'n/a', $2, $3, $4, NOW())",
      [docId, hit ? `Used by ${hit}` : "No other vendor", hit ? "mismatch" : "match", hit ? 0 : 100]);
  }
}

export type SubmitInput = { form: ApplyForm; files: Partial<Record<DocKey, string>> };

/**
 * Submit an application (03 5.6 step 11). Every rule runs again on the server (5.13 step 5); nothing is saved unless
 * all pass. A banned match is refused with the generic message, flagged for staff and logged (10.11 step 6).
 * `existingUserId` is a logged-in applicant applying again with the same login (5.15 step 8).
 */
export async function submitApplication(input: SubmitInput, actor: Actor, existingUserId: number | null) {
  const f = input.form;
  const today = todayISO();
  const reg = await registryHits({ email: existingUserId ? "" : f.email, tin: f.tin, idno: f.idno, regno: f.regno, biz: f.biz });
  const units = await openUnitCodes();
  // Files must exist, be unclaimed, and belong to this request's uploads.
  const keys = Object.values(input.files).filter(Boolean) as string[];
  const found = keys.length
    ? new Set((await q<{ key: string }>("SELECT key FROM stored_files WHERE key = ANY($1::text[]) AND NOT claimed", [keys])).map((r) => r.key))
    : new Set<string>();
  const uploaded: Partial<Record<DocKey, boolean>> = {};
  for (const [k, v] of Object.entries(input.files)) if (v && found.has(v)) uploaded[k as DocKey] = true;
  const errors = applyErrors(f, { today, reg, units, uploaded, skipAccount: !!existingUserId });

  if (reg.blocked) {
    const b = await banMatch({ tin: f.tin, id_number: f.idno, registration_no: f.regno });
    const who = existingUserId ? `user ${existingUserId}` : f.email.trim().toLowerCase();
    const detail = b ? `Matches banned vendor ${b.vendorId} on ${b.fields.join(", ")}` : "Matches a banned vendor";
    await bump("application_flagged", b?.vendorId ?? null, `Blocked application from ${who}`);
    await notifyRole("compliance_officer", "application", `Application blocked: ${who}`, detail);
    await audit({ actorId: actor.userId, action: "APPLICATION_BLOCKED", entity: who, ip: actor.ip, result: "blocked", after: { detail } });
    throw Object.assign(new LeaseError("Blocked", BLOCK_MSG, 422), { fields: { tin: BLOCK_MSG, idno: BLOCK_MSG, regno: BLOCK_MSG } });
  }
  delete errors.blocked;
  if (Object.keys(errors).length) throw Object.assign(new LeaseError("Validation", "validation", 400), { fields: errors });

  const docs = docList(f);
  return tx(async (c) => {
    let userId = existingUserId;
    if (!userId) {
      const u = await c.query<{ id: number }>(
        `INSERT INTO users (full_name, email, mobile, role, status, password_hash, created_at)
         VALUES ($1, lower($2), $3, 'applicant', 'active', $4, NOW()) RETURNING id`,
        [f.name.trim(), f.email.trim(), normalizeMobile(f.mobile), await hashPassword(f.pw)]);
      userId = u.rows[0].id;
    }
    const id = await nextAppId(c, today);
    const dup = await duplicateMatch({ owner_name: f.name, owner_birthdate: f.bday, email: existingUserId ? null : f.email, mobile: existingUserId ? null : f.mobile }, c);
    const detail = dup ? `${dup.why === "same name and birthdate" ? "Name and birthdate" : dup.why === "same email" ? "Email" : "Mobile number"} match${dup.why === "same name and birthdate" ? "" : "es"} vendor ${dup.vendorId}` : null;
    await c.query(
      `INSERT INTO applications (id, user_id, business_name, owner_name, owner_birthdate, business_type, registration, registration_no, tin,
         id_type, id_number, preferred_unit, status, check_result, check_detail, consent_at, submitted_at, home_address, permit_type, permit_no,
         permit_expires, representative, id_two_sides)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, 'pending_verification', $13, $14, NOW(), NOW(), $15, $16, $17, $18::date, $19, TRUE)`,
      [id, userId, f.biz.trim(), f.name.trim(), f.bday, f.btype, f.reg, f.regno.trim(), f.tin.trim(), f.idtype, f.idno.trim(), f.unit,
        dup ? "possible_duplicate" : "no_match", detail, f.addr.trim(), f.ptype, f.ptype === "later" ? null : f.pno.trim(),
        f.ptype === "later" ? null : f.pexp, false]);
    const typed = (await getApplication(id, c))!;
    for (const d of docs) {
      const key = input.files[d.k];
      if (!key || !found.has(key)) continue;
      const file = await c.query<{ original_name: string }>("UPDATE stored_files SET claimed = TRUE, uploaded_by = $2 WHERE key = $1 RETURNING original_name", [key, userId]);
      const doc = await c.query<{ id: number }>(
        `INSERT INTO documents (application_id, doc_type, file_key, file_name, expires_on, review_status, uploaded_at)
         VALUES ($1, $2, $3, $4, $5::date, 'pending', NOW()) RETURNING id`,
        [id, d.docType, key, file.rows[0].original_name, d.k === "permit" && f.ptype !== "later" ? f.pexp : null]);
      await runAutoMatch(c, doc.rows[0].id, d.docType as DocType, typed, null);
    }
    if (dup) await bump("application_flagged", id, detail);
    await notifyRole("compliance_officer", "application", "New application", `${id} · ${f.biz.trim()} is waiting for verification.`, c);
    await notify(userId, "application", "Application submitted", `Reference ${id}. You can see its status any time under Track my application.`, c);
    await audit({ actorId: actor.userId ?? userId, action: "APPLICATION_SUBMITTED", entity: id, ip: actor.ip, after: { check: dup ? "possible_duplicate" : "no_match", unit: f.unit } }, c);
    const email = existingUserId ? typed.email : f.email.trim().toLowerCase();
    if (email) await sendEmail(email, `RentTrack application ${id} received`, `Your application ${id} for ${f.biz.trim()} was received. Staff usually finish within 1 to 3 working days.`);
    return { id, userId: userId! };
  });
}

// ---------------------------------------------------------------- review (screen AJ)

export type ReviewDoc = {
  id: number | null; docType: DocType; fileKey: string | null; fileName: string | null; status: string; fixReasons: string[];
  staffNote: string | null; checklist: { checks?: boolean[]; city?: boolean } | null; reviewedAt: string | null; uploadedAt: string | null;
  expiresOn: string | null; matches: { field: string; typed: string | null; read: string | null; result: string; score: number }[];
};

/** Current documents of an application (replaced ones hidden), plus a placeholder for each required type not uploaded. */
export async function reviewDocs(a: AppRow): Promise<ReviewDoc[]> {
  const rows = await q<{ id: number; doc_type: DocType; file_key: string | null; file_name: string | null; review_status: string; fix_reasons: string[] | null;
    staff_note: string | null; checklist: ReviewDoc["checklist"]; reviewed_at: string | null; uploaded_at: string | null; expires_on: string | null }>(
    `SELECT id, doc_type, file_key, file_name, review_status, fix_reasons, staff_note, checklist, reviewed_at, uploaded_at, expires_on
       FROM documents WHERE application_id = $1 AND review_status <> 'replaced' ORDER BY id`, [a.id]);
  const m = await q<{ document_id: number; field: string; typed_value: string | null; read_value: string | null; result: string; score: number }>(
    "SELECT document_id, field, typed_value, read_value, result, score FROM document_matches WHERE document_id = ANY($1::int[]) ORDER BY id",
    [rows.map((r) => r.id)]);
  const out: ReviewDoc[] = rows.map((r) => ({
    id: r.id, docType: r.doc_type, fileKey: r.file_key, fileName: r.file_name ?? (r.file_key ? r.file_key.split("/").pop()! : null),
    status: r.review_status, fixReasons: r.fix_reasons ?? [], staffNote: r.staff_note, checklist: r.checklist, reviewedAt: r.reviewed_at,
    uploadedAt: r.uploaded_at, expiresOn: r.expires_on,
    matches: m.filter((x) => x.document_id === r.id).map((x) => ({ field: x.field, typed: x.typed_value, read: x.read_value, result: x.result, score: x.score })),
  }));
  const order = requiredDocTypes(a);
  for (const t of order) if (!out.some((d) => d.docType === t)) {
    out.push({ id: null, docType: t, fileKey: null, fileName: null, status: "missing", fixReasons: [], staffNote: null, checklist: null, reviewedAt: null, uploadedAt: null, expiresOn: null, matches: [] });
  }
  const rank = (t: DocType) => { const i = order.indexOf(t); return i < 0 ? 99 : i; };
  return out.sort((x, y) => rank(x.docType) - rank(y.docType));
}

const OPEN = ["pending_verification", "more_info_needed"];

async function lockApp(c: PoolClient, id: string) {
  const r = await c.query<{ status: string; check_result: string }>("SELECT status, check_result FROM applications WHERE id = $1 FOR UPDATE", [id]);
  if (!r.rows[0]) throw new LeaseError("Not found", "Application not found.", 404);
  return r.rows[0];
}

export type DocDecision =
  | { action: "accept"; checks: boolean[] }
  | { action: "fix"; reasons: string[]; note: string }
  | { action: "city" };

/** Accept, needs fix, or mark for city verification (03 5.12 step 7, 5.15 steps 1 and 2). */
export async function decideDocument(actor: Actor & { userId: number }, appId: string, docRef: { id: number } | { missing: DocType }, d: DocDecision) {
  return tx(async (c) => {
    const st = await lockApp(c, appId);
    if (!OPEN.includes(st.status)) throw new LeaseError("Decision made", "This application is already decided.", 409);
    const app = (await getApplication(appId, c))!;
    let docId: number;
    let docType: DocType;
    if ("id" in docRef) {
      const r = await c.query<{ id: number; doc_type: DocType; review_status: string; file_key: string | null }>(
        "SELECT id, doc_type, review_status, file_key FROM documents WHERE id = $1 AND application_id = $2 FOR UPDATE", [docRef.id, appId]);
      if (!r.rows[0] || r.rows[0].review_status === "replaced") throw new LeaseError("Not found", "Document not found.", 404);
      docId = r.rows[0].id; docType = r.rows[0].doc_type;
      if (d.action !== "fix" && !r.rows[0].file_key) throw new LeaseError("No file", "Nothing was uploaded for this document yet.", 422);
    } else {
      if (d.action !== "fix") throw new LeaseError("No file", "Nothing was uploaded for this document yet.", 422);
      if (!requiredDocTypes(app).includes(docRef.missing)) throw new LeaseError("Not found", "Document not found.", 404);
      const r = await c.query<{ id: number }>(
        "INSERT INTO documents (application_id, doc_type, file_key, review_status) VALUES ($1, $2, NULL, 'pending') RETURNING id", [appId, docRef.missing]);
      docId = r.rows[0].id; docType = docRef.missing;
    }
    if (d.action === "accept") {
      const want = docChecks(docType, app.mobile).length;
      if (d.checks.length !== want || d.checks.some((x) => !x)) throw new LeaseError("Staff checks", "Tick the staff checks to accept.", 422);
      const bad = await c.query<{ result: string }>("SELECT result FROM document_matches WHERE document_id = $1", [docId]);
      const blocked = bad.rows.some((x) => x.result === "mismatch" || x.result === "expired" || (ocrOn() && x.result === "unread"));
      if (blocked) throw new LeaseError("Can't accept", "Can't accept: a field is unreadable or doesn't match.", 422);
      await c.query(`UPDATE documents SET review_status = 'accepted', checklist = $2, fix_reasons = NULL, staff_note = NULL, reviewed_by = $3, reviewed_at = NOW() WHERE id = $1`,
        [docId, JSON.stringify({ checks: d.checks }), actor.userId]);
    } else if (d.action === "fix") {
      const valid = (await c.query<{ code: string; needs_note: boolean }>("SELECT code, needs_note FROM rejection_reasons WHERE scope = 'document'")).rows;
      const codes = [...new Set(d.reasons)].filter((x) => valid.some((v) => v.code === x));
      if (!codes.length) throw Object.assign(new LeaseError("Reason", "Choose at least one reason.", 422), { fields: { reasons: "Choose at least one reason." } });
      if (codes.some((x) => valid.find((v) => v.code === x)?.needs_note) && d.note.trim().length < 10) {
        const msg = 'Explain "Other" in the note (at least 10 characters).';
        throw Object.assign(new LeaseError("Reason", msg, 422), { fields: { note: msg } });
      }
      await c.query(`UPDATE documents SET review_status = 'more_info_needed', fix_reasons = $2, staff_note = $3, reviewed_by = $4, reviewed_at = NOW() WHERE id = $1`,
        [docId, codes, d.note.trim() || null, actor.userId]);
    } else {
      if (docType !== "business_permit") throw new LeaseError("Permit only", "Only the business permit can be marked for city verification.", 422);
      await c.query(`UPDATE documents SET review_status = 'pending', checklist = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $1`,
        [docId, JSON.stringify({ city: true }), actor.userId]);
    }
    await audit({ actorId: actor.userId, action: d.action === "accept" ? "DOCUMENT_ACCEPTED" : d.action === "fix" ? "DOCUMENT_NEEDS_FIX" : "DOCUMENT_CITY_CHECK",
      entity: `${appId} ${docType}`, ip: actor.ip, after: d.action === "fix" ? { reasons: d.reasons, note: d.note } : undefined }, c);
    return { docId };
  });
}

type Tally = { accepted: number; fix: number; pending: number; total: number; docs: ReviewDoc[] };
async function tally(a: AppRow): Promise<Tally> {
  const docs = await reviewDocs(a);
  const t = { accepted: 0, fix: 0, pending: 0, total: docs.length, docs };
  for (const d of docs) {
    if (d.status === "accepted") t.accepted++;
    else if (d.status === "more_info_needed") t.fix++;
    else t.pending++;
  }
  return t;
}

function firstName(full: string) { return full.trim().split(/\s+/)[0]; }

/** Send back for fixes (03 5.15 steps 3 and 4). */
export async function sendBack(actor: Actor & { userId: number }, appId: string) {
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const st = await lockApp(c, appId);
    if (!OPEN.includes(st.status)) throw new LeaseError("Decision made", "This application is already decided.", 409);
    const a = (await getApplication(appId, c))!;
    const t = await tally(a);
    if (!t.fix || t.pending) { blocked = new LeaseError("Not ready", "Decide every document first.", 422); return null; }
    await c.query("UPDATE applications SET status = 'more_info_needed', decided_by = $2, decided_at = NOW() WHERE id = $1", [appId, actor.userId]);
    const reasons = new Map((await c.query<{ code: string; label: string }>("SELECT code, label FROM rejection_reasons")).rows.map((r) => [r.code, r.label]));
    const lines = t.docs.filter((d) => d.status === "more_info_needed")
      .map((d) => `${DOC_LABEL[d.docType]}: ${d.fixReasons.map((x) => reasons.get(x) ?? x).join("; ")}${d.staffNote ? `. Note: ${d.staffNote}` : ""}`);
    if (a.user_id) await notify(a.user_id, "application", "Documents need fixing",
      `${t.fix} ${t.fix === 1 ? "document" : "documents"} to fix on ${appId}. Open Track my application to see why and upload a new file.`, c);
    if (a.email) await sendEmail(a.email, `RentTrack application ${appId}: documents to fix`, lines.join("\n"));
    await audit({ actorId: actor.userId, action: "APPLICATION_SENT_BACK", entity: appId, ip: actor.ip, after: { documents: lines } }, c);
    return { n: t.fix, first: firstName(a.owner_name) };
  });
  if (blocked) throw blocked;
  return out!;
}

const PERMIT_KIND: Record<string, string> = { new: "new", renewal: "renewal", special: "special", amended: "amended" };

/** Verify an application (03 5.7 step 4, 5.8 step 1, 10.11 step 8). */
export async function verifyApplication(actor: Actor & { userId: number }, appId: string) {
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const st = await lockApp(c, appId);
    if (!OPEN.includes(st.status)) throw new LeaseError("Decision made", "This application is already decided.", 409);
    const a = (await getApplication(appId, c))!;
    const t = await tally(a);
    if (t.accepted !== t.total) { blocked = new LeaseError("Not ready", "Accept every document to verify.", 422); return null; }
    // 5.8 step 1: the duplicate and ban check runs again on Verify.
    const ban = await banMatch(a, c);
    const reg = await registryHits({ tin: a.tin ?? "", idno: a.id_number ?? "", regno: a.registration_no ?? "", biz: a.business_name }, c);
    if (ban || reg.blocked) {
      await c.query("UPDATE applications SET status = 'blocked', check_result = 'matches_banned' WHERE id = $1", [appId]);
      await audit({ actorId: actor.userId, action: "APPLICATION_VERIFY_BLOCKED", entity: appId, ip: actor.ip, result: "blocked", after: { ban } }, c);
      blocked = new LeaseError("Banned match", "This application matches a banned vendor. Only a System Administrator can override it.", 409);
      return null;
    }
    if (reg.tin || reg.idno || reg.regno || reg.biz) {
      const which = (["tin", "idno", "regno", "biz"] as const).filter((k) => reg[k]).map((k) => ({ tin: "TIN", idno: "ID number", regno: "registration number", biz: "business name" })[k]);
      blocked = new LeaseError("Already registered", `The ${which.join(", ")} is already registered to another vendor.`, 409);
      return null;
    }
    const vendorId = await nextVendorId(c);
    await c.query(
      `INSERT INTO vendors (id, user_id, business_name, owner_name, owner_birthdate, business_type, registration, registration_no, tin, id_type, id_number,
         identity_status, standing, verified_by, verified_at, created_at)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, 'verified', 'good', $12, NOW(), NOW())`,
      [vendorId, a.user_id, a.business_name, a.owner_name, a.owner_birthdate, a.business_type, a.registration, a.registration_no, a.tin, a.id_type,
        a.id_number, actor.userId]);
    if (a.user_id) {
      // D5: "verified" means confirmed by staff during review, not by a code.
      await c.query("UPDATE users SET role = 'vendor', email_verified = TRUE, mobile_verified = TRUE WHERE id = $1", [a.user_id]);
    }
    await c.query("UPDATE documents SET vendor_id = $2 WHERE application_id = $1", [appId, vendorId]);
    const permit = t.docs.find((d) => d.docType === "business_permit" && d.id);
    if (permit && a.permit_no && a.permit_type && PERMIT_KIND[a.permit_type]) {
      await c.query(
        `INSERT INTO permits (vendor_id, permit_type, permit_no, expires_on, status, checklist, reviewed_by, reviewed_at, uploaded_at, line_of_business)
         VALUES ($1, $2, $3, $4::date, 'approved', $5, $6, NOW(), $7, $8)`,
        [vendorId, PERMIT_KIND[a.permit_type], a.permit_no, a.permit_expires ?? permit.expiresOn, JSON.stringify(permit.checklist ?? {}), actor.userId,
          permit.uploadedAt, { food: "Food and beverage", retail: "Retail", services: "Services" }[a.business_type] ?? a.business_type]);
    }
    await c.query("UPDATE applications SET status = 'verified', vendor_id = $2, decided_by = $3, decided_at = NOW() WHERE id = $1", [appId, vendorId, actor.userId]);
    const first = firstName(a.owner_name);
    const unit = a.preferred_unit ? `Unit ${a.preferred_unit}` : "a unit";
    if (a.user_id) await notify(a.user_id, "application", "Application verified",
      `Your vendor ID is ${vendorId}. Your login is now a vendor account. The leasing office will contact you about ${unit}.`, c);
    await notifyRole("leasing_officer", "application", "New verified vendor", `${a.owner_name} (${a.business_name}, ${vendorId}) is verified and can be assigned ${unit}.`, c);
    if (a.email) await sendEmail(a.email, `RentTrack: you are verified (${vendorId})`, `Your vendor ID is ${vendorId}. Log in to the vendor portal with the same email and password.`);
    await audit({ actorId: actor.userId, action: "APPLICATION_VERIFIED", entity: `${appId} -> ${vendorId}`, ip: actor.ip,
      after: { vendor: vendorId, documents: t.docs.map((d) => ({ type: d.docType, result: d.status })) } }, c);
    return { vendorId, message: `Vendor ${vendorId} created. ${first} was notified and leasing staff can now assign ${unit}.` };
  });
  if (blocked) throw blocked;
  return out!;
}

/** Reject the whole application (03 5.15 step 8). */
export async function rejectApplication(actor: Actor & { userId: number }, appId: string, reason: string, note: string) {
  return tx(async (c) => {
    const st = await lockApp(c, appId);
    if (!OPEN.includes(st.status) && st.status !== "blocked") throw new LeaseError("Decision made", "This application is already decided.", 409);
    const r = (await c.query<{ label: string; needs_note: boolean }>("SELECT label, needs_note FROM rejection_reasons WHERE scope = 'application' AND code = $1", [reason])).rows[0];
    if (!r) throw Object.assign(new LeaseError("Reason", "Choose a reason.", 422), { fields: { reason: "Choose a reason." } });
    if (r.needs_note && note.trim().length < 10) {
      const msg = "Explain in the note (at least 10 characters).";
      throw Object.assign(new LeaseError("Reason", msg, 422), { fields: { note: msg } });
    }
    const a = (await getApplication(appId, c))!;
    const text = note.trim() ? `${r.label}. ${note.trim()}` : r.label;
    await c.query("UPDATE applications SET status = 'rejected', decided_by = $2, decided_at = NOW(), decision_reason = $3 WHERE id = $1", [appId, actor.userId, text]);
    if (a.user_id) await notify(a.user_id, "application", "Application not approved", `${r.label}. You may apply again with the same login.`, c);
    if (a.email) await sendEmail(a.email, `RentTrack application ${appId} not approved`, `${text}\nYou may start a new application with the same login.`);
    await audit({ actorId: actor.userId, action: "APPLICATION_REJECTED", entity: appId, ip: actor.ip, after: { reason: r.label, note } }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------- applicant side (screen AQ)

/** Re-upload one "needs fix" document (03 5.15 steps 5 and 6). The old file stays in history as replaced. */
export async function replaceDocument(actor: Actor & { userId: number }, docId: number, fileKey: string) {
  return tx(async (c) => {
    const r = await c.query<{ id: number; application_id: string; doc_type: DocType; review_status: string; user_id: number; status: string; expires_on: string | null }>(
      `SELECT d.id, d.application_id, d.doc_type, d.review_status, a.user_id, a.status, d.expires_on
         FROM documents d JOIN applications a ON a.id = d.application_id WHERE d.id = $1 FOR UPDATE OF d`, [docId]);
    const d = r.rows[0];
    if (!d || d.user_id !== actor.userId) throw new LeaseError("Not found", "Document not found.", 404);
    if (d.status !== "more_info_needed" || d.review_status !== "more_info_needed") throw new LeaseError("Not needed", "This document doesn't need a new file.", 409);
    const f = await c.query<{ original_name: string }>("UPDATE stored_files SET claimed = TRUE WHERE key = $1 AND NOT claimed AND uploaded_by = $2 RETURNING original_name", [fileKey, actor.userId]);
    if (!f.rows[0]) throw new LeaseError("Upload again", "Upload the file again.", 422);
    // An earlier new file for the same item is replaced by this one.
    await c.query("UPDATE documents SET review_status = 'replaced' WHERE application_id = $1 AND doc_type = $2 AND review_status = 'pending' AND id <> $3", [d.application_id, d.doc_type, d.id]);
    const n = await c.query<{ id: number }>(
      `INSERT INTO documents (application_id, doc_type, file_key, file_name, expires_on, review_status, uploaded_at)
       VALUES ($1, $2, $3, $4, $5::date, 'pending', NOW()) RETURNING id`, [d.application_id, d.doc_type, fileKey, f.rows[0].original_name, d.expires_on]);
    const app = (await getApplication(d.application_id, c))!;
    await runAutoMatch(c, n.rows[0].id, d.doc_type, app, null);
    await audit({ actorId: actor.userId, action: "DOCUMENT_REUPLOADED", entity: `${d.application_id} ${d.doc_type}`, ip: actor.ip }, c);
    return { id: n.rows[0].id, name: f.rows[0].original_name };
  });
}

/** Documents of an application as the applicant sees them, with the new file for each needs-fix item. */
export async function applicantDocs(a: AppRow) {
  const all = await q<{ id: number; doc_type: DocType; file_name: string | null; file_key: string | null; review_status: string; fix_reasons: string[] | null;
    staff_note: string | null; reviewed_at: string | null }>(
    "SELECT id, doc_type, file_name, file_key, review_status, fix_reasons, staff_note, reviewed_at FROM documents WHERE application_id = $1 ORDER BY id", [a.id]);
  const labels = new Map((await q<{ code: string; label: string }>("SELECT code, label FROM rejection_reasons WHERE scope = 'document'")).map((r) => [r.code, r.label]));
  const types = requiredDocTypes(a);
  for (const d of all) if (!types.includes(d.doc_type)) types.push(d.doc_type);
  return types.map((t) => {
    const mine = all.filter((d) => d.doc_type === t);
    const fix = mine.find((d) => d.review_status === "more_info_needed");
    const fresh = fix ? mine.filter((d) => d.id > fix.id && d.review_status === "pending").pop() : undefined;
    const cur = mine.filter((d) => d.review_status !== "replaced").pop();
    return {
      type: t, fixId: fix?.id ?? null, status: fix ? (fresh ? "ready" : "fix") : cur?.review_status ?? "missing",
      reasons: (fix?.fix_reasons ?? []).map((c) => labels.get(c) ?? c), note: fix?.staff_note ?? null,
      newFile: fresh?.file_name ?? null, reviewedAt: (fix ?? cur)?.reviewed_at ?? null,
    };
  });
}

/** Resubmit for review (03 5.15 step 7): back to Pending Verification at the end of the queue. */
export async function resubmitApplication(actor: Actor & { userId: number }, appId: string) {
  let blocked: LeaseError | null = null;
  await tx(async (c) => {
    const st = await lockApp(c, appId);
    const a = (await getApplication(appId, c))!;
    if (a.user_id !== actor.userId) throw new LeaseError("Not found", "Application not found.", 404);
    if (st.status !== "more_info_needed") throw new LeaseError("Not needed", "This application isn't waiting for fixes.", 409);
    const docs = await applicantDocs(a);
    if (docs.some((d) => d.status === "fix")) { blocked = new LeaseError("Not ready", "Upload a new file for every item marked Needs fix to resubmit.", 422); return; }
    // The needs-fix rows are now history; the new files are what staff review.
    await c.query(`UPDATE documents d SET review_status = 'replaced' WHERE d.application_id = $1 AND d.review_status = 'more_info_needed'`, [appId]);
    await c.query("UPDATE applications SET status = 'pending_verification', resubmitted_at = NOW() WHERE id = $1", [appId]);
    await notifyRole("compliance_officer", "application", "Application resubmitted", `${appId} · ${a.business_name} uploaded the requested fixes.`, c);
    await audit({ actorId: actor.userId, action: "APPLICATION_RESUBMITTED", entity: appId, ip: actor.ip }, c);
  });
  if (blocked) throw blocked;
}

// ---------------------------------------------------------------- queue (screen AI)

/** Registry check label for the queue (03 10.11 step 7), computed from the current records. */
export async function registryLabel(a: AppRow): Promise<[string, string]> {
  if (a.status === "verified") return [`Registered · now ${a.vendor_id}`, "b-green"];
  if (a.status === "rejected") return ["Not registered · rejected", "b-gray"];
  if (a.check_result === "matches_banned" || a.status === "blocked") {
    const b = await banMatch(a);
    return [b ? `Banned · matches ${b.vendorId} (${b.fields.join(", ")})` : "Banned match", "b-red"];
  }
  if (a.check_result === "possible_duplicate") {
    const d = await duplicateMatch({ owner_name: a.owner_name, owner_birthdate: a.owner_birthdate, email: a.email, mobile: a.mobile });
    return [d ? `Possible duplicate · ${d.why} as ${d.vendorId}` : "Possible duplicate", "b-yellow"];
  }
  return ["New · no match", "b-blue"];
}


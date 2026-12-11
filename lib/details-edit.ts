// Office corrections of a vendor's or an applicant's details (team decision 2026-12-11, 03 6.3 step 4 widened).
// The person brings a valid ID to the office; staff correct the record with a reason. Every change is audited
// with before and after values. Server only.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { tx } from "./db";
import { LeaseError } from "./leases";
import { notify } from "./notify";
import { adultCutoff, ID_TYPES, normalizeKey, normalizeMobile } from "./apply-rules";
import { todayISO } from "./time";

export type Details = {
  business_name: string; owner_name: string; owner_birthdate: string; id_type: string; id_number: string;
  registration_no: string; tin: string; email: string; mobile: string; reason: string;
};
type Actor = { userId: number; ip: string };

const LABEL: Record<string, string> = {
  business_name: "Business name", owner_name: "Owner name", owner_birthdate: "Birthdate", id_type: "ID type", id_number: "ID number",
  registration_no: "Registration number", tin: "TIN", email: "Email", mobile: "Mobile",
};
const N = (col: string) => `lower(regexp_replace(COALESCE(${col}, ''), '[\\s.''’-]', '', 'g'))`;

/** Field rules: the same as the application form (03 5.6). Every field is required. */
function check(d: Details, hasLogin: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const name = d.owner_name.trim();
  if (!d.business_name.trim()) e.business_name = "Business name is required.";
  if (!name) e.owner_name = "Owner name is required.";
  else if (name.split(/\s+/).length < 2) e.owner_name = "Enter at least the first and last name.";
  else if (/[^A-Za-zÑñ .'-]/.test(name)) e.owner_name = "Use letters only, as printed on the ID.";
  if (!d.owner_birthdate) e.owner_birthdate = "Birthdate is required.";
  else if (d.owner_birthdate > adultCutoff(todayISO())) e.owner_birthdate = "The business owner must be at least 18 years old.";
  if (!(ID_TYPES as readonly string[]).includes(d.id_type)) e.id_type = "Choose the ID type.";
  if (!d.id_number.trim()) e.id_number = "ID number is required.";
  if (!d.registration_no.trim()) e.registration_no = "Registration number is required.";
  if (!d.tin.trim()) e.tin = "TIN is required.";
  else if (!/^\d{3}-?\d{3}-?\d{3}(-?\d{3})?$/.test(d.tin.trim())) e.tin = "TIN must be 9 or 12 digits, e.g. 123-456-789-000.";
  if (hasLogin) {
    const email = d.email.trim().toLowerCase();
    if (!email) e.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = "Enter a valid email, e.g. name@business.ph";
    if (!d.mobile.trim()) e.mobile = "Mobile number is required.";
    else if (!/^09\d{9}$/.test(normalizeMobile(d.mobile))) e.mobile = "Use an 11-digit number starting with 09.";
  }
  if (d.reason.trim().length < 10) e.reason = "Give the reason for the change (at least 10 characters).";
  return e;
}

/** One registration per business: no other vendor or active ban may hold these numbers or this business name. */
async function registryClash(c: PoolClient, d: Details, vendorId: string | null, userId: number | null) {
  const e: Record<string, string> = {};
  const nums: [keyof Details, string][] = [["tin", "tin"], ["id_number", "id_number"], ["registration_no", "registration_no"], ["business_name", "business_name"]];
  for (const [k, col] of nums) {
    const r = await c.query<{ id: string }>(`SELECT id FROM vendors WHERE ${N(col)} = $1 AND id IS DISTINCT FROM $2 LIMIT 1`, [normalizeKey(d[k]), vendorId]);
    if (r.rows[0]) e[k] = `Already registered to ${r.rows[0].id}.`;
    if (col !== "business_name" && !e[k]) {
      const b = await c.query<{ vendor_id: string }>(`SELECT vendor_id FROM bans WHERE lifted_at IS NULL AND ${N(col)} = $1 AND vendor_id IS DISTINCT FROM $2 LIMIT 1`, [normalizeKey(d[k]), vendorId]);
      if (b.rows[0]) e[k] = `Matches banned vendor ${b.rows[0].vendor_id}.`;
    }
  }
  if (userId && d.email.trim()) {
    const u = await c.query("SELECT 1 FROM users WHERE lower(email) = lower($1) AND id <> $2", [d.email.trim(), userId]);
    if (u.rowCount) e.email = "This email already belongs to another account.";
  }
  return e;
}

function diff(before: Record<string, string | null>, after: Record<string, string | null>) {
  return Object.keys(LABEL).filter((k) => k in before && (before[k] ?? "") !== (after[k] ?? ""));
}

/** Property Manager or Admin corrects a vendor record. */
export async function editVendorDetails(actor: Actor, vendorId: string, d: Details) {
  return tx(async (c) => {
    const r = await c.query<Record<string, string | null> & { user_id: number | null; identity_status: string }>(
      `SELECT v.user_id, v.identity_status, v.business_name, v.owner_name, v.owner_birthdate::text AS owner_birthdate, v.id_type, v.id_number,
              v.registration_no, v.tin, u.email, u.mobile
         FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1 FOR UPDATE OF v`, [vendorId]);
    const cur = r.rows[0];
    if (!cur) throw new LeaseError("Not found", "Vendor not found.", 404);
    if (cur.identity_status === "banned") throw new LeaseError("Banned", "A banned vendor's details cannot be changed.", 409);
    const hasLogin = cur.user_id != null;
    const errs = { ...check(d, hasLogin), ...(await registryClash(c, d, vendorId, cur.user_id)) };
    if (Object.keys(errs).length) throw Object.assign(new LeaseError("Validation", "Check the highlighted fields.", 422), { fields: errs });
    const next: Record<string, string | null> = {
      business_name: d.business_name.trim(), owner_name: d.owner_name.trim(), owner_birthdate: d.owner_birthdate, id_type: d.id_type,
      id_number: d.id_number.trim(), registration_no: d.registration_no.trim(), tin: d.tin.trim(),
      ...(hasLogin ? { email: d.email.trim().toLowerCase(), mobile: normalizeMobile(d.mobile) } : { email: cur.email, mobile: cur.mobile }),
    };
    const changed = diff(cur, next);
    if (!changed.length) throw new LeaseError("No change", "Nothing was changed.", 422);
    await c.query(
      `UPDATE vendors SET business_name = $2, owner_name = $3, owner_birthdate = $4::date, id_type = $5, id_number = $6, registration_no = $7, tin = $8 WHERE id = $1`,
      [vendorId, next.business_name, next.owner_name, next.owner_birthdate, next.id_type, next.id_number, next.registration_no, next.tin]);
    if (hasLogin) {
      await c.query("UPDATE users SET email = $2, mobile = $3, full_name = CASE WHEN role = 'vendor' THEN $4 ELSE full_name END WHERE id = $1",
        [cur.user_id, next.email, next.mobile, next.owner_name]);
    }
    const before = Object.fromEntries(changed.map((k) => [k, cur[k]]));
    const after = Object.fromEntries(changed.map((k) => [k, next[k]]));
    await audit({ actorId: actor.userId, action: "VENDOR_DETAILS_UPDATED", entity: vendorId, ip: actor.ip, before, after: { ...after, reason: d.reason.trim() } }, c);
    const nameChanged = changed.includes("business_name") || changed.includes("owner_name");
    if (hasLogin) {
      await notify(cur.user_id!, "permit", "Your business details were updated",
        `The property office updated: ${changed.map((k) => LABEL[k]).join(", ")}. Reason: ${d.reason.trim()}${nameChanged ? " Upload an amended business permit that shows the new details." : ""}`, c);
    }
    return { changed: changed.map((k) => LABEL[k]), permitNeeded: nameChanged };
  });
}

/** Compliance Officer or Admin corrects an open application's typed details; document checks are re-run. */
export async function editApplicationDetails(actor: Actor, appId: string, d: Details) {
  const { runAutoMatch, getApplication } = await import("./applications");
  return tx(async (c) => {
    const r = await c.query<Record<string, string | null> & { user_id: number | null; status: string }>(
      `SELECT a.user_id, a.status, a.business_name, a.owner_name, a.owner_birthdate::text AS owner_birthdate, a.id_type, a.id_number,
              a.registration_no, a.tin, u.email, u.mobile
         FROM applications a LEFT JOIN users u ON u.id = a.user_id WHERE a.id = $1 FOR UPDATE OF a`, [appId]);
    const cur = r.rows[0];
    if (!cur) throw new LeaseError("Not found", "Application not found.", 404);
    if (!["pending_verification", "more_info_needed"].includes(cur.status)) throw new LeaseError("Decision made", "Only an open application can be corrected.", 409);
    const hasLogin = cur.user_id != null;
    const errs = { ...check(d, hasLogin), ...(await registryClash(c, d, null, cur.user_id)) };
    if (Object.keys(errs).length) throw Object.assign(new LeaseError("Validation", "Check the highlighted fields.", 422), { fields: errs });
    const next: Record<string, string | null> = {
      business_name: d.business_name.trim(), owner_name: d.owner_name.trim(), owner_birthdate: d.owner_birthdate, id_type: d.id_type,
      id_number: d.id_number.trim(), registration_no: d.registration_no.trim(), tin: d.tin.trim(),
      ...(hasLogin ? { email: d.email.trim().toLowerCase(), mobile: normalizeMobile(d.mobile) } : { email: cur.email, mobile: cur.mobile }),
    };
    const changed = diff(cur, next);
    if (!changed.length) throw new LeaseError("No change", "Nothing was changed.", 422);
    await c.query(
      `UPDATE applications SET business_name = $2, owner_name = $3, owner_birthdate = $4::date, id_type = $5, id_number = $6, registration_no = $7, tin = $8 WHERE id = $1`,
      [appId, next.business_name, next.owner_name, next.owner_birthdate, next.id_type, next.id_number, next.registration_no, next.tin]);
    if (hasLogin) await c.query("UPDATE users SET email = $2, mobile = $3, full_name = $4 WHERE id = $1", [cur.user_id, next.email, next.mobile, next.owner_name]);
    const typed = (await getApplication(appId, c))!;
    const docs = await c.query<{ id: number; doc_type: string }>("SELECT id, doc_type FROM documents WHERE application_id = $1 AND review_status <> 'replaced'", [appId]);
    for (const doc of docs.rows) await runAutoMatch(c, doc.id, doc.doc_type as never, typed, null);
    const before = Object.fromEntries(changed.map((k) => [k, cur[k]]));
    const after = Object.fromEntries(changed.map((k) => [k, next[k]]));
    await audit({ actorId: actor.userId, action: "APPLICATION_DETAILS_UPDATED", entity: appId, ip: actor.ip, before, after: { ...after, reason: d.reason.trim() } }, c);
    if (hasLogin) {
      await notify(cur.user_id!, "application", "Your application details were updated",
        `The property office corrected: ${changed.map((k) => LABEL[k]).join(", ")}. Reason: ${d.reason.trim()}`, c);
    }
    return { changed: changed.map((k) => LABEL[k]) };
  });
}

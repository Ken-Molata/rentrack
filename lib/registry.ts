// Registry check: one registration per business (03 5.8, 10.11, 08 D17). Server only.
import type { PoolClient } from "pg";
import { pool } from "./db";
import { normalizeKey, normalizeMobile, type RegistryHit } from "./apply-rules";

type Typed = { email?: string; tin?: string; idno?: string; regno?: string; biz?: string };

const N = (col: string) => `lower(regexp_replace(COALESCE(${col}, ''), '[\\s.''’-]', '', 'g'))`;

/** Active bans (not lifted). */
const BANS = "SELECT * FROM bans WHERE lifted_at IS NULL";

/**
 * Live check for the public form. Registered = a vendor record that is not banned. A banned match is reported only
 * as `banned` so the applicant never learns that a ban exists (CLAUDE.md hard rule).
 */
export async function registryHits(t: Typed, c?: PoolClient): Promise<RegistryHit> {
  const db = c ?? pool;
  const k = { tin: normalizeKey(t.tin), idno: normalizeKey(t.idno), regno: normalizeKey(t.regno), biz: normalizeKey(t.biz) };
  const has = (v: string) => (v ? v : "#none#"); // never equals a normalized value
  const banned = await db.query(
    `SELECT 1 FROM (${BANS}) b
      WHERE ${N("b.tin")} = $1 OR ${N("b.id_number")} = $2 OR ${N("b.registration_no")} = $3
     UNION ALL
     SELECT 1 FROM vendors v
      WHERE v.identity_status = 'banned' AND (${N("v.tin")} = $1 OR ${N("v.id_number")} = $2 OR ${N("v.registration_no")} = $3)
     LIMIT 1`,
    [has(k.tin), has(k.idno), has(k.regno)],
  );
  const reg = await db.query<{ tin: boolean; idno: boolean; regno: boolean; biz: boolean }>(
    `SELECT bool_or(${N("tin")} = $1) AS tin, bool_or(${N("id_number")} = $2) AS idno,
            bool_or(${N("registration_no")} = $3) AS regno, bool_or(${N("business_name")} = $4) AS biz
       FROM vendors WHERE identity_status <> 'banned'`,
    [has(k.tin), has(k.idno), has(k.regno), has(k.biz)],
  );
  const email = (t.email ?? "").trim().toLowerCase();
  const taken = email ? (await db.query("SELECT 1 FROM users WHERE lower(email) = $1", [email])).rowCount! > 0 : false;
  const r = reg.rows[0] ?? { tin: false, idno: false, regno: false, biz: false };
  return { blocked: banned.rowCount! > 0, tin: !!r.tin, idno: !!r.idno, regno: !!r.regno, biz: !!r.biz, email: taken };
}

export type BanMatch = { vendorId: string; fields: string[] };
export type DupMatch = { vendorId: string | null; appId: string | null; why: string };

/** Which banned record an application matches, and on which numbers (for staff only). */
export async function banMatch(a: { tin: string | null; id_number: string | null; registration_no: string | null; email?: string | null; mobile?: string | null }, c?: PoolClient): Promise<BanMatch | null> {
  const db = c ?? pool;
  const rows = (await db.query<{ vendor_id: string; tin: string; id_number: string; registration_no: string; email: string | null; mobile: string | null }>(BANS)).rows;
  for (const b of rows) {
    const f: string[] = [];
    if (a.tin && normalizeKey(a.tin) === normalizeKey(b.tin)) f.push("TIN");
    if (a.id_number && normalizeKey(a.id_number) === normalizeKey(b.id_number)) f.push("ID");
    if (a.registration_no && normalizeKey(a.registration_no) === normalizeKey(b.registration_no)) f.push("registration");
    if (f.length) return { vendorId: b.vendor_id, fields: f };
  }
  return null;
}

/**
 * Non-blocking flags (03 5.8 step 2): same owner name and birthdate, same email or same mobile as another vendor.
 * Only flags, because different people can share a name.
 */
export async function duplicateMatch(
  a: { owner_name: string; owner_birthdate: string | null; email?: string | null; mobile?: string | null; vendor_id?: string | null },
  c?: PoolClient,
): Promise<DupMatch | null> {
  const db = c ?? pool;
  if (a.owner_birthdate) {
    const r = await db.query<{ id: string }>(
      `SELECT id FROM vendors WHERE ${N("owner_name")} = $1 AND owner_birthdate = $2::date AND id IS DISTINCT FROM $3 ORDER BY id LIMIT 1`,
      [normalizeKey(a.owner_name), a.owner_birthdate, a.vendor_id ?? null],
    );
    if (r.rows[0]) return { vendorId: r.rows[0].id, appId: null, why: "same name and birthdate" };
  }
  if (a.email) {
    const r = await db.query<{ id: string }>(
      `SELECT v.id FROM vendors v JOIN users u ON u.id = v.user_id WHERE lower(u.email) = lower($1) AND v.id IS DISTINCT FROM $2 LIMIT 1`,
      [a.email, a.vendor_id ?? null],
    );
    if (r.rows[0]) return { vendorId: r.rows[0].id, appId: null, why: "same email" };
  }
  if (a.mobile) {
    const r = await db.query<{ id: string }>(
      `SELECT v.id FROM vendors v JOIN users u ON u.id = v.user_id
        WHERE regexp_replace(COALESCE(u.mobile, ''), '[\\s-]', '', 'g') = $1 AND v.id IS DISTINCT FROM $2 LIMIT 1`,
      [normalizeMobile(a.mobile), a.vendor_id ?? null],
    );
    if (r.rows[0]) return { vendorId: r.rows[0].id, appId: null, why: "same mobile" };
  }
  return null;
}

/** Counts shown under the review's document list ("no match in 214 vendors and 3 banned records"). */
export async function registrySize() {
  const r = await pool.query<{ vendors: number; bans: number }>(
    `SELECT (SELECT COUNT(*)::int FROM vendors WHERE identity_status <> 'banned') AS vendors,
            (SELECT COUNT(*)::int FROM bans WHERE lifted_at IS NULL) AS bans`,
  );
  return r.rows[0];
}

export type CompareRow = { field: string; submitted: string; onRecord: string; same: boolean };

/**
 * Staff only: what the applicant submitted beside the matched vendor record (team decision 2026-12-11).
 * Never shown to applicants or vendors, so a banned record stays hidden from them.
 */
export async function compareWithRecord(
  a: { owner_name: string; owner_birthdate: string | null; business_name: string; tin: string | null; id_number: string | null; registration_no: string | null; email: string | null; mobile: string | null },
  vendorId: string,
): Promise<CompareRow[]> {
  const r = (await pool.query<{ owner_name: string; birthdate: string | null; business_name: string; tin: string | null; id_number: string | null; registration_no: string | null; email: string | null; mobile: string | null }>(
    `SELECT v.owner_name, v.owner_birthdate::text AS birthdate, v.business_name, v.tin, v.id_number, v.registration_no, u.email, u.mobile
       FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1`, [vendorId])).rows[0];
  if (!r) return [];
  const row = (field: string, s: string | null, o: string | null, key: (v: string) => string = (v) => normalizeKey(v)) =>
    ({ field, submitted: s || "—", onRecord: o || "—", same: !!s && !!o && key(s) === key(o) });
  return [
    row("Owner name", a.owner_name, r.owner_name),
    row("Birthdate", a.owner_birthdate, r.birthdate),
    row("Business name", a.business_name, r.business_name),
    row("TIN", a.tin, r.tin),
    row("ID number", a.id_number, r.id_number),
    row("Registration number", a.registration_no, r.registration_no),
    row("Email", a.email, r.email, (v) => v.trim().toLowerCase()),
    row("Mobile", a.mobile, r.mobile, normalizeMobile),
  ];
}

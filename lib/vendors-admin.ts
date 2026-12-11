// Tenants & Vendors list (screen I) and Vendor Profile (screen J), 03 6.1 to 6.5 and 10.10. Server only.
import { q, q1 } from "./db";
import { CHARGE_ALLOC, payStatus } from "./ledger";
import { setting } from "./settings";
import { STAFF_STANDING, VTYPE_LABEL } from "./standing-rules";
import { LIVE_LEASE } from "./units";
import { vendorLevel } from "./violations";

export type VendorListRow = {
  id: string; name: string; owner: string; email: string | null; mobile: string | null; unit: string | null;
  permit: "Approved" | "Pending" | "Expired / Missing" | "—"; balance: number;
  account: "Active" | "Delinquent" | "Banned" | "Deactivated" | "Onboarding" | "Suspended"; registry: "Registered" | "Banned";
  bannedAt: string | null; blocked: string | null;
};

export async function vendorList(): Promise<VendorListRow[]> {
  const grace = await setting("grace_days");
  const rows = await q<{ id: string; name: string; owner: string; email: string | null; mobile: string | null; user_status: string | null;
    standing: string; unit: string | null; permit: string | null; balance: string; banned_at: string | null; ban_fields: string | null }>(
    `SELECT v.id, v.business_name AS name, v.owner_name AS owner, u.email, u.mobile, u.status AS user_status, v.standing,
            (SELECT string_agg(l.unit_code, ', ' ORDER BY l.unit_code) FROM leases l WHERE l.vendor_id = v.id AND l.status IN ${LIVE_LEASE}) AS unit,
            (SELECT p.live_status FROM v_permit_status p WHERE p.vendor_id = v.id ORDER BY (p.live_status IN ('approved','expiring')) DESC, p.uploaded_at DESC LIMIT 1) AS permit,
            ((SELECT COALESCE(SUM(amount), 0) FROM charges WHERE vendor_id = v.id) - (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE vendor_id = v.id))::numeric(12,2) AS balance,
            (SELECT b.banned_at FROM bans b WHERE b.vendor_id = v.id AND b.lifted_at IS NULL ORDER BY b.banned_at DESC LIMIT 1) AS banned_at,
            (SELECT concat_ws(', ', CASE WHEN b.tin <> '' THEN 'TIN' END, CASE WHEN b.id_number <> '' THEN 'ID number' END,
                    CASE WHEN b.registration_no <> '' THEN 'registration number' END)
               FROM bans b WHERE b.vendor_id = v.id AND b.lifted_at IS NULL ORDER BY b.banned_at DESC LIMIT 1) AS ban_fields
       FROM vendors v LEFT JOIN users u ON u.id = v.user_id ORDER BY v.business_name`);
  // Oldest unpaid due date: the ledger's own allocation is per vendor; a cheap proxy is enough for the label here.
  const unpaid = new Map((await q<{ vendor_id: string; d: string }>(
    `SELECT vendor_id, MIN(due_date)::text AS d FROM (${CHARGE_ALLOC.replace("WHERE ($1::text IS NULL OR r.vendor_id = $1)", "")}) a WHERE a.unpaid > 0 GROUP BY vendor_id`)).map((r) => [r.vendor_id, r.d]));
  return rows.map((r) => {
    const banned = r.standing === "banned" || r.user_status === "banned";
    const bal = Number(r.balance);
    const account: VendorListRow["account"] = banned ? "Banned" : r.user_status === "deactivated" ? "Deactivated" : r.standing === "suspended" ? "Suspended"
      : payStatus(bal, unpaid.get(r.id) ?? null, grace) === "Delinquent" ? "Delinquent" : !r.unit ? "Onboarding" : "Active";
    const permit: VendorListRow["permit"] = !r.permit ? (r.unit ? "Expired / Missing" : "—")
      : ["approved", "expiring"].includes(r.permit) ? "Approved" : ["pending_review", "city_verification"].includes(r.permit) ? "Pending" : "Expired / Missing";
    return { id: r.id, name: r.name, owner: r.owner, email: r.email, mobile: r.mobile, unit: r.unit, permit, balance: bal, account,
      registry: banned ? "Banned" : "Registered", bannedAt: banned ? r.banned_at : null, blocked: banned ? (r.ban_fields || "TIN, ID number, registration number") : null };
  });
}

export async function vendorProfile(id: string) {
  const v = await q1<{ id: string; business_name: string; owner_name: string; owner_birthdate: string; business_type: string; registration: string;
    registration_no: string; tin: string; id_type: string; id_number: string; identity_status: string; standing: string; verified_at: string | null;
    created_at: string; suspend_reason: string | null; email: string | null; mobile: string | null; user_status: string | null }>(
    `SELECT v.*, v.owner_birthdate::text AS owner_birthdate, u.email, u.mobile, u.status AS user_status FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = $1`, [id]);
  if (!v) return null;
  const lease = await q1<{ unit_code: string; start_date: string; end_date: string; monthly_rent: string; status: string }>(
    `SELECT unit_code, start_date, end_date, monthly_rent, status FROM leases WHERE vendor_id = $1 AND status IN ${LIVE_LEASE} ORDER BY start_date LIMIT 1`, [id]);
  const months = await setting("violation_window_months");
  const violations = await q<{ id: number; vtype: string; status: string; recorded_at: string; explanation: string | null; decision: string | null }>(
    `SELECT x.id, x.vtype, x.status, x.recorded_at, d.explanation, d.decision FROM violations x LEFT JOIN disputes d ON d.violation_id = x.id
      WHERE x.vendor_id = $1 AND (x.recorded_at > NOW() - make_interval(months => $2) OR x.status <> 'expired') ORDER BY x.recorded_at DESC`, [id, months]);
  const lv = await vendorLevel(id);
  const banned = v.standing === "banned" || v.user_status === "banned";
  const level = banned ? "banned" : v.standing === "suspended" ? "suspended" : lv.level;
  const ban = banned ? await q1<{ banned_at: string; reason: string }>("SELECT banned_at, reason FROM bans WHERE vendor_id = $1 ORDER BY banned_at DESC LIMIT 1", [id]) : null;
  const activity = await q<{ id: number; action: string; created_at: string; actor: string | null }>(
    `SELECT a.id, a.action, a.created_at, u.full_name AS actor FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.entity = $1 OR a.entity LIKE $1 || ' %' ORDER BY a.created_at DESC, a.id DESC LIMIT 8`, [id]);
  return {
    v, lease, banned, ban, count: lv.count, limit: await setting("termination_at"),
    standing: { label: STAFF_STANDING[level]?.[0] ?? level, badge: STAFF_STANDING[level]?.[1] ?? "b-gray" },
    violations: violations.map((x) => ({ ...x, label: VTYPE_LABEL[x.vtype] ?? x.vtype })), activity,
  };
}

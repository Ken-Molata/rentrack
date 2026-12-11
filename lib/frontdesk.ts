// Front Desk Vendor Lookup (screen AG, 03 8.7, 10.5 step 4). Identity and permit status only: balances,
// payments and lease amounts are never returned. Server only.
import { q1 } from "./db";
import { mediumDate } from "./time";
import { LIVE_LEASE } from "./units";

export type Lookup =
  | { found: false; query: string }
  | { found: true; id: string; name: string; unit: string | null; floor: number | null; contact: string | null;
      access: "allowed" | "setup" | "suspended" | "denied"; line: string; reason: string | null; permit: string | null; lease: string | null };

export async function lookupVendor(raw: string): Promise<Lookup> {
  const query = raw.trim().slice(0, 40);
  const unit = query.replace(/^unit\s*/i, "");
  const v = await q1<{ id: string; business_name: string; identity_status: string; standing: string; suspended_at: string | null; contact: string | null }>(
    `SELECT v.id, v.business_name, v.identity_status, v.standing, v.suspended_at, u.full_name AS contact
       FROM vendors v LEFT JOIN users u ON u.id = v.user_id
      WHERE upper(v.id) = upper($1)
         OR v.id = (SELECT l.vendor_id FROM leases l WHERE upper(l.unit_code) = upper($2) AND l.status IN ${LIVE_LEASE} ORDER BY l.start_date LIMIT 1)
      LIMIT 1`, [query, unit]);
  if (!v) return { found: false, query };
  const lease = await q1<{ unit_code: string; floor: number; status: string; permit_due: string | null }>(
    `SELECT l.unit_code, u.floor, l.status, l.permit_due FROM leases l JOIN units u ON u.code = l.unit_code
      WHERE l.vendor_id = $1 AND l.status IN ${LIVE_LEASE} ORDER BY l.start_date LIMIT 1`, [v.id]);
  const permit = await q1<{ expires_on: string; live_status: string }>(
    `SELECT expires_on, live_status FROM v_permit_status WHERE vendor_id = $1 ORDER BY (live_status IN ('approved','expiring')) DESC, (live_status = 'expired') DESC, expires_on DESC LIMIT 1`, [v.id]);
  const valid = permit && ["approved", "expiring"].includes(permit.live_status);
  const contact = v.contact ? v.contact.split(" ")[0] + (v.contact.split(" ").length > 1 ? ` ${v.contact.split(" ").at(-1)![0]}.` : "") : null;
  const base = { found: true as const, id: v.id, name: v.business_name, unit: lease?.unit_code ?? null, floor: lease?.floor ?? null, contact,
    permit: valid ? `Permit valid to ${mediumDate(permit!.expires_on)}` : null, lease: lease ? (lease.status === "conditional" ? "Conditional assignment" : "Lease active") : null };
  const where = lease ? `Unit ${lease.unit_code}` : "No unit";
  // Banned, unknown, no lease or no valid permit: "Not authorized" (screen AO 08).
  if (v.standing === "banned" || v.identity_status === "banned") return { ...base, access: "denied", line: where, reason: "Contact the property office." };
  if (v.standing === "suspended") return { ...base, access: "suspended", line: `${where} · suspended ${v.suspended_at ? mediumDate(v.suspended_at) : ""}`.trim(), reason: null };
  if (!lease) return { ...base, access: "denied", line: where, reason: "No active lease. Ask the vendor to contact the property office." };
  if (lease.status === "conditional" && !valid) {
    return { ...base, access: "setup", line: `${where} · conditional assignment${lease.permit_due ? ` · permit due ${mediumDate(lease.permit_due).replace(/, \d{4}$/, "")}` : ""}`, reason: null };
  }
  if (!valid) {
    return { ...base, access: "denied", line: where,
      reason: permit?.live_status === "expired" ? `Business permit expired ${mediumDate(permit.expires_on)}. Ask the vendor to contact the property office.`
        : permit ? "No approved business permit yet. Ask the vendor to contact the property office."
        : "No business permit on file. Ask the vendor to contact the property office." };
  }
  return { ...base, access: "allowed", line: `${where} · ${v.identity_status === "verified" ? "Identity verified" : "Re-verification needed"} · permit valid to ${mediumDate(permit!.expires_on)}`, reason: null };
}

// Filters for the Tenants & Vendors list (screen I). Pure.
import type { VendorListRow } from "./vendors-admin";

export const ACCOUNT_OPTIONS = ["All statuses", "Active", "Delinquent", "Banned", "Deactivated"] as const;
export const PERMIT_OPTIONS = ["All permits", "Approved", "Pending", "Expired / Missing"] as const;

export function filterVendors(rows: VendorListRow[], f: { q?: string; status?: string; permit?: string }) {
  const s = (f.q ?? "").trim().toLowerCase();
  return rows.filter((r) =>
    (!s || [r.name, r.id, r.unit ?? "", r.owner].some((x) => x.toLowerCase().includes(s)))
    && (!f.status || f.status === "All statuses" || r.account === f.status || (f.status === "Active" && ["Active", "Onboarding", "Suspended"].includes(r.account)))
    && (!f.permit || f.permit === "All permits" || r.permit === f.permit));
}

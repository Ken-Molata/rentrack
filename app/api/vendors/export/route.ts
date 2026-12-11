// GET /api/vendors/export: the Tenants & Vendors list as CSV, with the same filters (screen I Export).
import { csvResponse } from "@/lib/csv";
import { requireApi } from "@/lib/guard";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/session";
import { vendorList } from "@/lib/vendors-admin";
import { filterVendors } from "@/lib/vendors-filter";

export async function GET(req: Request) {
  const g = await requireApi(req, { roles: ["system_admin", "property_manager", "compliance_officer", "leasing_officer"], path: "/admin/vendors" });
  if (g.error) return g.error;
  const u = new URL(req.url);
  const rows = filterVendors(await vendorList(), { q: u.searchParams.get("q") ?? "", status: u.searchParams.get("status") ?? "", permit: u.searchParams.get("permit") ?? "" });
  await audit({ actorId: g.user.userId, action: "VENDORS_EXPORTED", entity: "vendors", ip: await clientIp(), after: { rows: rows.length } });
  return csvResponse("vendors.csv", ["Vendor ID", "Business", "Owner", "Email", "Mobile", "Unit", "Permit", "Balance", "Account", "Registry", "Banned on", "Blocked"],
    rows.map((r) => [r.id, r.name, r.owner, r.email, r.mobile, r.unit, r.permit, r.balance.toFixed(2), r.account, r.registry, r.bannedAt?.slice(0, 10) ?? null, r.blocked]));
}

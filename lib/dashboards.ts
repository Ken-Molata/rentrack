// Role dashboards (M9, lean): KPI tiles and short lists that link into the modules.
import { q, q1 } from "./db";
import { vendorList } from "./vendors-admin";

export type Tile = { label: string; value: string | number; href: string };
export type ListItem = { text: string; sub?: string; href: string };
export type DashList = { title: string; empty: string; items: ListItem[] };

const peso = (n: number) => "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function counts() {
  return (await q1<{ units: string; available: string; occupied: string; permits: string; apps: string; proofs: string; viol: string; expiring: string }>(
    `SELECT (SELECT COUNT(*) FROM units) AS units,
            (SELECT COUNT(*) FROM units WHERE status = 'available') AS available,
            (SELECT COUNT(*) FROM units WHERE status = 'occupied') AS occupied,
            (SELECT COUNT(*) FROM permits WHERE status IN ('pending_review','city_verification')) AS permits,
            (SELECT COUNT(*) FROM applications WHERE status = 'pending_verification') AS apps,
            (SELECT COUNT(*) FROM payment_proofs WHERE status = 'pending') AS proofs,
            (SELECT COUNT(*) FROM violations WHERE recorded_at > NOW() - INTERVAL '30 days') AS viol,
            (SELECT COUNT(*) FROM leases WHERE status = 'active' AND end_date <= CURRENT_DATE + 60) AS expiring`))!;
}

async function pendingPermits(): Promise<ListItem[]> {
  const r = await q<{ id: number; vendor_id: string; name: string; permit_type: string }>(
    `SELECT p.id, p.vendor_id, v.business_name AS name, p.permit_type FROM permits p JOIN vendors v ON v.id = p.vendor_id
     WHERE p.status IN ('pending_review','city_verification') ORDER BY p.uploaded_at LIMIT 5`);
  return r.map((p) => ({ text: p.name, sub: `${p.vendor_id} · ${p.permit_type}`, href: "/admin/compliance" }));
}
async function pendingApps(): Promise<ListItem[]> {
  const r = await q<{ id: string; business_name: string }>(
    `SELECT id, business_name FROM applications WHERE status = 'pending_verification' ORDER BY submitted_at LIMIT 5`);
  return r.map((a) => ({ text: a.business_name, sub: a.id, href: "/compliance/applications" }));
}
async function pendingProofs(): Promise<ListItem[]> {
  const r = await q<{ id: number; vendor_id: string; amount: string; reference: string }>(
    `SELECT id, vendor_id, amount, reference FROM payment_proofs WHERE status = 'pending' ORDER BY submitted_at LIMIT 5`);
  return r.map((p) => ({ text: `${p.vendor_id} · ${peso(Number(p.amount))}`, sub: `Ref ${p.reference}`, href: "/finance/proofs" }));
}
async function expiringLeases(): Promise<ListItem[]> {
  const r = await q<{ vendor_id: string; unit_code: string; end_date: string }>(
    `SELECT vendor_id, unit_code, end_date::text FROM leases WHERE status = 'active' AND end_date <= CURRENT_DATE + 60 ORDER BY end_date LIMIT 5`);
  return r.map((l) => ({ text: `${l.vendor_id} · ${l.unit_code}`, sub: `Ends ${l.end_date}`, href: "/admin/leases" }));
}
async function recentActivity(): Promise<ListItem[]> {
  const r = await q<{ action: string; entity: string; at: string }>(
    `SELECT action, entity, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS at FROM audit_log ORDER BY id DESC LIMIT 6`);
  return r.map((a) => ({ text: a.action, sub: `${a.entity} · ${a.at}`, href: "/admin/users#audit" }));
}

export async function dashboard(role: "admin" | "pm" | "leasing" | "finance" | "compliance") {
  const c = await counts();
  const vendors = await vendorList();
  const delinquent = vendors.filter((v) => v.account === "Delinquent");
  const outstanding = vendors.reduce((s, v) => s + Math.max(0, v.balance), 0);
  const delinquentList: DashList = { title: "Delinquent accounts", empty: "No delinquent accounts.",
    items: delinquent.slice(0, 5).map((v) => ({ text: v.name, sub: `${v.id} · ${peso(v.balance)}`, href: `/admin/vendors/${v.id}` })) };
  const permitsList: DashList = { title: "Pending compliance", empty: "Nothing waiting for review.", items: await pendingPermits() };
  const unitsTiles: Tile[] = [
    { label: "Total units", value: Number(c.units), href: "/admin/spaces" },
    { label: "Available", value: Number(c.available), href: "/admin/spaces" },
  ];
  switch (role) {
    case "admin":
      return { tiles: [...unitsTiles, { label: "Pending permits", value: Number(c.permits), href: "/admin/compliance" }, { label: "Delinquent", value: delinquent.length, href: "/admin/vendors?status=Delinquent" }],
        lists: [permitsList, delinquentList, { title: "Recent activity", empty: "No activity yet.", items: await recentActivity() }] };
    case "pm":
      return { tiles: [...unitsTiles, { label: "Occupied", value: Number(c.occupied), href: "/admin/spaces" }, { label: "Violations (30 days)", value: Number(c.viol), href: "/admin/violations" }],
        lists: [delinquentList, { title: "Leases ending in 60 days", empty: "No leases ending soon.", items: await expiringLeases() }] };
    case "leasing":
      return { tiles: [...unitsTiles, { label: "Leases ending in 60 days", value: Number(c.expiring), href: "/admin/leases" }],
        lists: [{ title: "Leases ending in 60 days", empty: "No leases ending soon.", items: await expiringLeases() }] };
    case "finance":
      return { tiles: [{ label: "Proofs to review", value: Number(c.proofs), href: "/finance/proofs" }, { label: "Delinquent", value: delinquent.length, href: "/admin/billing" }, { label: "Outstanding", value: peso(outstanding), href: "/admin/billing" }],
        lists: [{ title: "Proofs to review", empty: "No proofs waiting.", items: await pendingProofs() }, delinquentList] };
    case "compliance":
      return { tiles: [{ label: "Applications", value: Number(c.apps), href: "/compliance/applications" }, { label: "Pending permits", value: Number(c.permits), href: "/admin/compliance" }, { label: "Violations (30 days)", value: Number(c.viol), href: "/admin/violations" }],
        lists: [{ title: "Applications to verify", empty: "No applications waiting.", items: await pendingApps() }, permitsList] };
  }
}

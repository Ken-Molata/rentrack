// HF-Vendors.dc.html, screen I Tenants & Vendors (03 6.1, 10.10). Every record is labelled Registered or Banned.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Icon } from "@/components/Icon";
import { requirePage } from "@/lib/guard";
import { peso } from "@/lib/money";
import { mediumDate } from "@/lib/time";
import { vendorList } from "@/lib/vendors-admin";
import { ACCOUNT_OPTIONS, PERMIT_OPTIONS, filterVendors } from "@/lib/vendors-filter";

export const metadata = { title: "RentTrack — Tenants & Vendors" };

const ACCOUNT_BADGE: Record<string, string> = { Active: "b-green", Delinquent: "b-red", Banned: "b-gray", Deactivated: "b-gray", Onboarding: "b-blue", Suspended: "b-red" };
const PERMIT_BADGE: Record<string, string> = { Approved: "b-green", Pending: "b-yellow", "Expired / Missing": "b-red", "—": "" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; permit?: string }> }) {
  const user = await requirePage("/admin/vendors");
  const sp = await searchParams;
  const all = await vendorList();
  const rows = filterVendors(all, sp);
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <AppShell user={user} active="/admin/vendors">
      <div className="ph"><div><h1>Tenants &amp; Vendors</h1><p>{all.length} vendor records · {all.filter((r) => r.registry === "Banned").length} banned</p></div>
        <a className="btn btn-secondary" href={`/api/vendors/export${qs ? `?${qs}` : ""}`}><Icon name="file" />Export</a></div>
      <div className="alert a-info"><Icon name="info" /><div><b>One registration per business</b>Each record is labelled Registered or Banned. Business name, TIN, ID number and registration number can only belong to one account. A new application that matches a banned record is blocked; a match with a registered record is sent back as already registered.</div></div>
      <section className="card" style={{ overflow: "hidden" }}>
        <form className="card-b" method="get" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder="Search name, vendor ID or unit" aria-label="Search vendors" style={{ flex: "1 1 260px" }} />
          <AutoSubmitSelect className="input" name="status" defaultValue={sp.status ?? "All statuses"} aria-label="Account status" style={{ width: 180 }}>{ACCOUNT_OPTIONS.map((o) => <option key={o}>{o}</option>)}</AutoSubmitSelect>
          <AutoSubmitSelect className="input" name="permit" defaultValue={sp.permit ?? "All permits"} aria-label="Permit status" style={{ width: 180 }}>{PERMIT_OPTIONS.map((o) => <option key={o}>{o}</option>)}</AutoSubmitSelect>
        </form>
        <div className="tw"><table className="t" style={{ minWidth: 900 }}>
          <thead><tr><th>Vendor</th><th>Contact</th><th>Unit</th><th>Permit</th><th className="r">Balance</th><th>Account and registry</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", padding: 32 }}><b style={{ display: "block", color: "#1E293B" }}>No vendors match</b><Link href="/admin/vendors" className="small">Clear filters</Link></td></tr>}
            {rows.map((r) => (
              <tr key={r.id} data-vendor={r.id}>
                <td><Link href={`/admin/vendors/${r.id}`} style={{ fontWeight: 600 }}>{r.name}</Link><div className="small muted">{r.id} · {r.owner}</div></td>
                <td><div className="small">{r.email ?? "—"}</div><div className="small muted">{r.mobile ?? ""}</div></td>
                <td>{r.unit ?? "—"}</td>
                <td>{r.permit === "—" ? "—" : <span className={`badge ${PERMIT_BADGE[r.permit]}`}>{r.permit}</span>}</td>
                <td className="r" style={r.balance > 0 ? { color: "#B91C1C", fontWeight: 600 } : undefined}>{peso(r.balance)}</td>
                <td><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><span className={`badge ${ACCOUNT_BADGE[r.account]}`} data-account>{r.account}</span>
                  <span className={`badge ${r.registry === "Banned" ? "b-gray" : "b-blue"}`} data-registry>{r.registry}</span></div>
                  {r.registry === "Banned" && <div className="small muted" data-ban style={{ marginTop: 4 }}>Banned {r.bannedAt ? mediumDate(r.bannedAt) : ""} · {r.blocked} blocked</div>}</td>
              </tr>
            ))}
          </tbody></table></div>
      </section>
    </AppShell>
  );
}

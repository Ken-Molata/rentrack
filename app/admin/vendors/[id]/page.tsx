// HF-Vendor-Profile.dc.html, screen J Vendor Profile (03 6.2, 10.4, 10.10): business details, the
// "Standing and registry" panel with the violations, and recent activity. Staff only.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { EditDetails } from "@/components/EditDetails";
import { Icon } from "@/components/Icon";
import { Live } from "@/components/Live";
import { requirePage } from "@/lib/guard";
import { peso } from "@/lib/money";
import { VSTATUS } from "@/lib/standing-rules";
import { mediumDate } from "@/lib/time";
import { vendorProfile } from "@/lib/vendors-admin";
import { q } from "@/lib/db";
import { PERMIT_STATUS } from "@/lib/permit-rules";

export const metadata = { title: "RentTrack — Vendor Profile" };

const TYPE: Record<string, string> = { food: "Food and beverage", retail: "Retail", services: "Services", other: "Other" };

const TABS = [["overview", "Overview"], ["lease", "Lease"], ["permits", "Permits"], ["ledger", "Ledger"], ["activity", "Activity"]] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview";
  const user = await requirePage(`/admin/vendors/${id}`);
  const p = await vendorProfile(decodeURIComponent(id));
  if (!p) notFound();
  const { v } = p;
  const permits = await q<{ id: number; permit_type: string; permit_no: string; expires_on: string; status: string; uploaded_at: string }>(
    "SELECT id, permit_type, permit_no, expires_on::text, status, uploaded_at::text FROM permits WHERE vendor_id = $1 ORDER BY uploaded_at DESC", [v.id]);
  const bal = (await q<{ charges: string; paid: string }>(
    "SELECT (SELECT COALESCE(SUM(amount), 0) FROM charges WHERE vendor_id = $1)::numeric(12,2)::text AS charges, (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE vendor_id = $1)::numeric(12,2)::text AS paid", [v.id]))[0];
  const ledgerHref = `/admin/ledger/${encodeURIComponent(v.id)}`;
  const canAct = ["system_admin", "property_manager", "compliance_officer"].includes(user.role);
  const row = (k: string, val: React.ReactNode) => <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "9px 0", borderBottom: "1px solid #F1F5F9", fontSize: 14 }}><span className="muted">{k}</span><span style={{ color: "#1E293B", textAlign: "right" }}>{val}</span></div>;
  return (
    <AppShell user={user} active="/admin/vendors">
      <div className="ph"><div><Link href="/admin/vendors" className="small">← Tenants &amp; Vendors</Link><h1>{v.business_name}</h1>
        <p>{v.id} · {v.owner_name}{p.lease ? ` · Unit ${p.lease.unit_code}` : ""}</p></div>
        {canAct && !p.banned && <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {["system_admin", "property_manager"].includes(user.role) && <EditDetails endpoint={`/api/vendors/${encodeURIComponent(v.id)}/details`} who="the owner" hasLogin={v.email != null}
            initial={{ business_name: v.business_name, owner_name: v.owner_name, owner_birthdate: v.owner_birthdate, id_type: v.id_type, id_number: v.id_number,
              registration_no: v.registration_no, tin: v.tin, email: v.email ?? "", mobile: v.mobile ?? "" }} />}
          <Link className="btn btn-secondary" href={`/admin/violations?v=${v.id}`}>Record violation</Link>
          {["system_admin", "property_manager"].includes(user.role) && v.standing !== "suspended" && <Link className="btn btn-danger" href={`/admin/violations?v=${v.id}`}>Suspend vendor</Link>}</div>}
      </div>
      <nav className="tabs" aria-label="Vendor sections" style={{ marginBottom: 16 }}>
        {TABS.map(([k, label]) => <Link key={k} className={k === tab ? "on" : ""} href={`/admin/vendors/${encodeURIComponent(v.id)}?tab=${k}`} aria-current={k === tab ? "page" : undefined}>
          {label}{k === "permits" && permits.length > 0 && <span className="n">{permits.length}</span>}</Link>)}
      </nav>
      {tab === "overview" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(420px,100%),1fr))", gap: 24, alignItems: "start" }}>
        <section className="card card-b"><h2 style={{ marginBottom: 8 }}>Business details</h2>
          {row("Business name", v.business_name)}{row("Owner", v.owner_name)}{row("Business type", TYPE[v.business_type] ?? v.business_type)}
          {row(`${v.registration} registration no.`, v.registration_no)}{row("TIN", v.tin)}{row("ID", `${v.id_type} · ${v.id_number}`)}
          {row("Identity", v.identity_status === "verified" ? `Verified${v.verified_at ? ` ${mediumDate(v.verified_at)}` : ""}` : v.identity_status.replace("_", " "))}
          {row("Email", v.email ?? "—")}{row("Mobile", v.mobile ?? "—")}
          {row("Lease", p.lease ? `Unit ${p.lease.unit_code} · ${mediumDate(p.lease.start_date)} to ${mediumDate(p.lease.end_date)} · ${peso(p.lease.monthly_rent)}/month` : "No open lease")}
        </section>
        <section className="card card-b" aria-label="Standing and registry" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2>Standing and registry</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={`badge ${p.standing.badge}`} data-standing>{p.standing.label}</span>
            <span className={`badge ${p.banned ? "b-gray" : "b-blue"}`} data-registry>{p.banned ? "Banned" : "Registered"}</span>
            <span className="small muted">{p.count} of {p.limit} active violations in 12 months</span></div>
          {p.banned && p.ban && <div className="alert a-error"><Icon name="lock" /><div><b>Banned {mediumDate(p.ban.banned_at)}</b>{p.ban.reason} TIN, ID number and registration number are blocked from new applications.</div></div>}
          {v.standing === "suspended" && <div className="alert a-error"><Icon name="lock" /><div><b>Suspended</b>{v.suspend_reason}</div></div>}
          <div className="tw"><table className="t"><thead><tr><th>Recorded</th><th>Violation</th><th>Status</th><th>Vendor response</th></tr></thead><tbody>
            {p.violations.length === 0 && <tr><td colSpan={4} className="muted">No violations in the last 12 months.</td></tr>}
            {p.violations.map((x) => <tr key={x.id} data-violation={x.id}><td>{mediumDate(x.recorded_at)}</td><td>{x.label}</td>
              <td><span className={`badge ${VSTATUS[x.status]?.[1] ?? "b-gray"}`}>{VSTATUS[x.status]?.[0] ?? x.status}</span></td>
              <td className="small">{x.explanation ? `Disputed${x.decision ? ` · ${x.decision === "removed" ? "Removed" : "Upheld"}` : ""}` : "—"}</td></tr>)}
          </tbody></table></div>
        </section>
      </div>}
      {tab === "lease" && <section className="card card-b" aria-label="Lease"><h2 style={{ marginBottom: 8 }}>Lease</h2>
        {p.lease ? <>{row("Unit", `Unit ${p.lease.unit_code}`)}{row("Start", mediumDate(p.lease.start_date))}{row("End", mediumDate(p.lease.end_date))}{row("Monthly rent", peso(p.lease.monthly_rent))}
          <p style={{ marginTop: 12 }}><Link href="/admin/leases">Open Leases →</Link></p></> : <p className="small muted">No open lease.</p>}
      </section>}
      {tab === "permits" && <section className="card card-b" aria-label="Permits"><h2 style={{ marginBottom: 8 }}>Permits</h2>
        <div className="tw"><table className="t"><thead><tr><th>Uploaded</th><th>Type</th><th>Permit no.</th><th>Expires</th><th>Status</th></tr></thead><tbody>
          {permits.length === 0 && <tr><td colSpan={5} className="muted">No permits on record.</td></tr>}
          {permits.map((x) => <tr key={x.id} data-permit={x.id}><td>{mediumDate(x.uploaded_at.slice(0, 10))}</td><td>{x.permit_type.replace(/^./, (c) => c.toUpperCase())}</td><td>{x.permit_no}</td><td>{mediumDate(x.expires_on)}</td>
            <td><span className={`badge ${PERMIT_STATUS[x.status]?.[1] ?? "b-gray"}`}>{PERMIT_STATUS[x.status]?.[0] ?? x.status}</span></td></tr>)}
        </tbody></table></div>
      </section>}
      {tab === "ledger" && <section className="card card-b" aria-label="Ledger"><h2 style={{ marginBottom: 8 }}>Ledger</h2>
        {row("Total charges", peso(bal.charges))}{row("Total payments", peso(bal.paid))}{row("Outstanding balance", peso(Number(bal.charges) - Number(bal.paid)))}
        <p style={{ marginTop: 12 }}><Link href={ledgerHref}>Open ledger →</Link></p>
      </section>}
      {tab === "activity" && <section className="card card-b"><h2 style={{ marginBottom: 8 }}>Recent activity</h2>
        {p.activity.length === 0 && <p className="small muted">No activity yet.</p>}
        {p.activity.map((a) => <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid #F1F5F9", fontSize: 14 }}>
          <span><b style={{ color: "#1E293B" }}>{a.action.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</b>{a.actor ? ` · ${a.actor}` : " · System"}</span>
          <Live kind="audit" value={a.created_at} className="small muted" /></div>)}
      </section>}
    </AppShell>
  );
}

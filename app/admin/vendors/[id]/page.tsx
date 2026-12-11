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

export const metadata = { title: "RentTrack — Vendor Profile" };

const TYPE: Record<string, string> = { food: "Food and beverage", retail: "Retail", services: "Services", other: "Other" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/vendors/${id}`);
  const p = await vendorProfile(decodeURIComponent(id));
  if (!p) notFound();
  const { v } = p;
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(420px,100%),1fr))", gap: 24, alignItems: "start" }}>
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
      </div>
      <section className="card card-b"><h2 style={{ marginBottom: 8 }}>Recent activity</h2>
        {p.activity.length === 0 && <p className="small muted">No activity yet.</p>}
        {p.activity.map((a) => <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid #F1F5F9", fontSize: 14 }}>
          <span><b style={{ color: "#1E293B" }}>{a.action.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</b>{a.actor ? ` · ${a.actor}` : " · System"}</span>
          <Live kind="audit" value={a.created_at} className="small muted" /></div>)}
      </section>
    </AppShell>
  );
}

// Screen N, Lease Detail, with Renew and the End Assignment modal N2 (03 3.5, 3.6).
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LeaseBadge } from "@/components/LeaseBadge";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { vendorBalance } from "@/lib/ledger";
import { peso, pesoWhole } from "@/lib/money";
import { shortName } from "@/lib/rbac";
import { mediumDate, todayISO } from "@/lib/time";
import { LeaseActions } from "./LeaseActions";

export const metadata = { title: "RentTrack — Lease Detail" };

type Lease = { id: number; vendor_id: string; business_name: string; unit_code: string; floor: number; size_m2: string; start_date: string; end_date: string;
  monthly_rent: string; deposit: string; status: string; permit_due: string | null; end_reason: string | null };
type Ev = { action: string; created_at: string; full_name: string | null; before_val: Record<string, unknown> | null; after_val: Record<string, unknown> | null };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/leases/${id}`);
  if (!/^\d+$/.test(id)) notFound();
  const l = await q1<Lease>(
    `SELECT l.*, v.business_name, u.floor, u.size_m2 FROM leases l JOIN vendors v ON v.id = l.vendor_id JOIN units u ON u.code = l.unit_code WHERE l.id = $1`, [Number(id)]);
  if (!l) notFound();
  const today = todayISO();
  const live = ["active", "conditional", "ending"].includes(l.status);
  const { balance, overdue, oldestDue } = await vendorBalance(l.vendor_id);
  // Timeline: what the audit log recorded for this lease (03 3.5 step 2).
  const events = await q<Ev>(
    `SELECT a.action, a.created_at, u.full_name, a.before_val, a.after_val FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE (a.action = 'UNIT_ASSIGNED' AND a.entity = $1 AND a.created_at >= $3::date - 60)
         OR (a.action IN ('LEASE_RENEWED','LEASE_ENDED') AND a.entity = $2)
      ORDER BY a.created_at`, [`Unit ${l.unit_code} -> ${l.vendor_id}`, `Lease ${l.id} · Unit ${l.unit_code}`, l.start_date]);
  const who = (e: Ev) => (e.full_name ? shortName(e.full_name) : "System");
  const assigned = events.find((e) => e.action === "UNIT_ASSIGNED");
  const ended = l.end_reason && l.end_date <= today;

  return (
    <AppShell user={user} active="/admin/leases">
      <div className="ph"><div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}><h1>Lease · Unit {l.unit_code} · {l.business_name}</h1><LeaseBadge r={l} today={today} /></div>
        {live && <LeaseActions id={l.id} unit={l.unit_code} business={l.business_name} end={l.end_date} rent={Number(l.monthly_rent).toFixed(2)} balance={Number(balance)} />}</div>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>Lease terms</h2></div><div className="card-b"><dl className="kv">
          <dt>Vendor</dt><dd><Link href={`/admin/vendors/${l.vendor_id}`}>{l.business_name} ({l.vendor_id})</Link></dd>
          <dt>Unit</dt><dd><Link href={`/admin/spaces/${encodeURIComponent(l.unit_code)}`}>{l.unit_code}</Link> · Floor {l.floor} · {Number(l.size_m2)} m²</dd>
          <dt>Start</dt><dd>{mediumDate(l.start_date)}</dd><dt>End</dt><dd>{mediumDate(l.end_date)}</dd>
          <dt>Monthly rent</dt><dd>{peso(l.monthly_rent)}</dd>
          <dt>Security deposit</dt><dd>{peso(l.deposit)}{live ? " (held)" : ""}</dd>
          {l.permit_due && l.status === "conditional" && <><dt>Permit due</dt><dd>{mediumDate(l.permit_due)} (conditional assignment)</dd></>}
          {l.end_reason && <><dt>Reason ended</dt><dd>{l.end_reason}</dd></>}
          <dt>Balance</dt><dd style={Number(overdue) > 0 ? { color: "#B91C1C" } : undefined}>{Number(overdue) > 0 ? `${peso(overdue)} overdue` : peso(balance)}</dd>
        </dl></div></section>
        <section className="card"><div className="card-h"><h2>Timeline</h2></div><div className="card-b"><div className="tl">
          <div><b>Assigned to Unit {l.unit_code}</b>{assigned ? `${mediumDate(assigned.created_at)} · ${who(assigned)}` : mediumDate(l.start_date)}</div>
          {events.filter((e) => e.action === "LEASE_RENEWED").map((e, i) => {
            const b = e.before_val ?? {}, a = e.after_val ?? {};
            const rentChanged = b.rent !== undefined && a.rent !== undefined && Number(b.rent) !== Number(a.rent);
            return <div key={`r${i}`}><b>Renewed to {mediumDate(String(a.end))}{rentChanged ? ` · Rent changed ${pesoWhole(b.rent as number)} → ${pesoWhole(a.rent as number)}` : ""}</b>{mediumDate(e.created_at)} · {who(e)}</div>;
          })}
          {Number(overdue) > 0 && oldestDue && <div><b>Payment overdue</b>{mediumDate(oldestDue)} · System</div>}
          {events.filter((e) => e.action === "LEASE_ENDED").map((e, i) => <div key={`e${i}`}><b>Assignment ended{e.after_val?.reason ? ` · ${String(e.after_val.reason)}` : ""}</b>{mediumDate(e.created_at)} · {who(e)}</div>)}
          {!ended && l.status !== "terminated" && l.status !== "ended"
            ? <div className="fut"><b>Lease ends</b>{mediumDate(l.end_date)}</div>
            : <div><b>Lease ended</b>{mediumDate(l.end_date)}</div>}
        </div></div></section>
      </div>
    </AppShell>
  );
}

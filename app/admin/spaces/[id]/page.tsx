// Screen K, Unit Detail (03 3.2, 3.3). Admin, Property Manager, Leasing Officer; Edit and Archive for Admin and PM.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { peso } from "@/lib/money";
import { canOpen } from "@/lib/rbac";
import { mediumDate } from "@/lib/time";
import { allUnits, oneUnit, TYPE_LABEL, UTIL_LABEL } from "@/lib/units";
import { reservableVendors } from "@/lib/reservations";
import { setting } from "@/lib/settings";
import { ReserveButton } from "./ReserveButton";
import { UnitActions } from "./UnitActions";

export const metadata = { title: "RentTrack — Unit Detail" };

type Hist = { id: number; business_name: string; vendor_id: string; start_date: string; end_date: string; monthly_rent: string; status: string; end_reason: string | null };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const code = decodeURIComponent(id);
  const user = await requirePage(`/admin/spaces/${code}`);
  const u = await oneUnit(code);
  if (!u || u.status === "archived") notFound();
  const floorUnits = (await allUnits()).filter((x) => x.floor === u.floor);
  const history = await q<Hist>(
    `SELECT l.id, v.business_name, l.vendor_id, l.start_date, l.end_date, l.monthly_rent, l.status, l.end_reason
       FROM leases l JOIN vendors v ON v.id = l.vendor_id WHERE l.unit_code = $1 ORDER BY l.start_date DESC`, [code]);
  const res = u.res_vendor ? await q1<{ business_name: string }>("SELECT business_name FROM vendors WHERE id = $1", [u.res_vendor]) : null;
  const canEdit = canOpen(user.role, `/admin/spaces/${code}/edit`);
  const occupied = u.status !== "available" || !!u.lease_id;
  const state = u.res_status ? "reserved" : occupied ? "occupied" : "available";
  const canReserve = state === "available" && ["leasing_officer", "property_manager", "system_admin"].includes(user.role);
  const reserveTo = canReserve ? await reservableVendors() : [];
  const holdDays = canReserve ? await setting("reservation_hold_days") : 0;
  const utilities = u.utilities.map((x) => UTIL_LABEL[x] ?? x).join(", ");

  return (
    <AppShell user={user} active="/admin/spaces">
      <div className="ph"><div style={{ display: "flex", gap: 14, alignItems: "center" }}><h1>Unit {u.code}</h1>
        {state === "available" && <span className="badge b-green"><span className="dot" />Available</span>}
        {state === "occupied" && <span className="badge b-red"><span className="dot" />Occupied</span>}
        {state === "reserved" && <span className="badge b-blue"><span className="dot" />Reserved</span>}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {canReserve && <ReserveButton code={u.code} size={Number(u.size_m2)} floor={u.floor} rent={Number(u.base_rent)} holdDays={Number(holdDays)} vendors={reserveTo} />}
        <UnitActions code={u.code} canEdit={canEdit} archivable={state === "available"}
          toggle={state === "reserved" ? null : state === "available" ? "occupied" : "available"} /></div></div>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>Location on Floor {u.floor}</h2><span className="small muted">{u.location ?? ""}</span></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="plan">{floorUnits.map((x) => {
              const free = x.status === "available" && !x.lease_id && !x.res_status;
              return <Link key={x.code} href={`/admin/spaces/${encodeURIComponent(x.code)}`} className={x.code === u.code ? "me" : free ? "a" : ""} aria-label={`Unit ${x.code}`}>{x.code}</Link>;
            })}</div>
            <div className="legend"><span><i style={{ background: "#2563EB" }} />This unit</span><span><i style={{ background: "#16A34A" }} />Available</span><span><i style={{ background: "#DC2626" }} />Occupied</span></div></div></section>
        <section className="card"><div className="card-h"><h2>Unit details</h2></div>
          <div className="card-b"><dl className="kv">
            <dt>Unit code</dt><dd>{u.code}</dd><dt>Floor</dt><dd>Floor {u.floor}</dd><dt>Size</dt><dd>{Number(u.size_m2)} m²</dd>
            <dt>Base rent</dt><dd>{peso(u.base_rent)} / month</dd><dt>Unit type</dt><dd>{TYPE_LABEL[u.unit_type] ?? u.unit_type}</dd>
            <dt>Utilities</dt><dd>{utilities || "—"}</dd>
            <dt>Current tenant</dt><dd>{u.vendor_id ? <Link href={`/admin/vendors/${u.vendor_id}`}>{u.business_name} ({u.vendor_id})</Link> : "—"}</dd>
            {u.lease_id && <><dt>Lease</dt><dd><Link href={`/admin/leases/${u.lease_id}`}>{mediumDate(u.lease_start!)} → {mediumDate(u.lease_end!)}</Link></dd></>}
            {u.res_vendor && <><dt>Reserved for</dt><dd><Link href={`/admin/vendors/${u.res_vendor}`}>{res?.business_name} ({u.res_vendor})</Link></dd></>}
          </dl></div></section>
      </div>
      <section className="card"><div className="card-h"><h2>Occupancy history</h2><span className="small muted">Records are never overwritten</span></div>
        <div className="tw"><table className="t"><thead><tr><th>Vendor</th><th>From</th><th>To</th><th className="r">Monthly rent</th><th>Reason ended</th></tr></thead><tbody>
          {history.length === 0 && <tr><td colSpan={5} className="muted">No one has rented this unit yet.</td></tr>}
          {history.map((h) => {
            const live = ["active", "conditional", "ending"].includes(h.status) && !h.end_reason;
            const bad = h.status === "terminated" || /non-payment/i.test(h.end_reason ?? "");
            return <tr key={h.id}><td><b><Link href={`/admin/leases/${h.id}`} style={{ color: "inherit" }}>{h.business_name}</Link></b></td><td>{mediumDate(h.start_date)}</td>
              <td>{live ? <span className="badge b-green">Current</span> : mediumDate(h.end_date)}</td><td className="r">{peso(h.monthly_rent)}</td>
              <td>{h.end_reason ? (bad ? <span className="badge b-red">{h.end_reason}</span> : h.end_reason) : "—"}</td></tr>;
          })}
        </tbody></table></div></section>
      {canEdit && state !== "available" && <div className="alert a-info"><Icon name="info" /><div><b>Why is Archive disabled?</b>A unit can only be archived when it is Available and has no open lease. End the lease first from Leases.</div></div>}
    </AppShell>
  );
}

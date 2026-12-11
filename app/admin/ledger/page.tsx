// Screen D, Ledger & Billing Overview (03 4.4, 4.7). Admin and Finance; Property Manager read-only (07 M1-9).
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Icon } from "@/components/Icon";
import { LedgerActions, SendNoticeButton } from "@/components/ledger/LedgerActions";
import { ReadOnlyLedgerBanner } from "@/components/ReadOnlyLedgerBanner";
import { q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { STATUS_BADGE, vendorSummaries } from "@/lib/ledger";
import { peso, pesoWhole } from "@/lib/money";
import { canOpen } from "@/lib/rbac";
import { setting } from "@/lib/settings";
import { mediumDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — Ledger & Billing" };
const PER_PAGE = 10;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; record?: string }> }) {
  const user = await requirePage("/admin/ledger");
  const sp = await searchParams;
  const canWrite = canOpen(user.role, "/admin/payments");
  const grace = await setting("grace_days");
  const all = await vendorSummaries(grace);
  const search = (sp.q ?? "").trim().toLowerCase();
  const status = ["Delinquent", "Pending due", "Up to date"].includes(sp.status ?? "") ? sp.status! : "";
  const rows = all.filter((r) => (!status || r.status === status) && (!search || r.name.toLowerCase().includes(search) || r.id.toLowerCase().includes(search) || r.units.toLowerCase().includes(search)));
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const owing = all.filter((r) => r.balance > 0);
  const month = todayISO().slice(0, 7);
  const k = (await q1<{ collected: string; billed: string }>(
    `SELECT (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE kind = 'payment' AND to_char(paid_on, 'YYYY-MM') = $1) AS collected,
            (SELECT COALESCE(SUM(amount), 0) FROM charges WHERE left(period, 7) = $1) AS billed`, [month]))!;
  const pct = Number(k.billed) > 0 ? Math.round((Number(k.collected) / Number(k.billed)) * 100) : 0;
  const href = (o: { page?: number }) => {
    const u = new URLSearchParams();
    if (sp.q) u.set("q", sp.q); if (status) u.set("status", status); if (o.page && o.page > 1) u.set("page", String(o.page));
    const s = u.toString(); return `/admin/ledger${s ? `?${s}` : ""}`;
  };
  const first = rows.length ? (page - 1) * PER_PAGE + 1 : 0;

  return (
    <AppShell user={user} active="/admin/ledger">
      {!canWrite && <ReadOnlyLedgerBanner />}
      <div className="ph"><div><h1>Ledger &amp; Billing Overview</h1><p>Balance = Σ Charges − Σ Payments. Entries are append-only; corrections are posted as adjustments.</p></div>
        {canWrite && <LedgerActions vendors={all.map((v) => ({ id: v.id, name: v.name, units: v.units, balance: v.balance }))} dueDay={await setting("rent_due_day")} show={["charge", "payment"]} openPayment={sp.record === "1"} />}</div>
      <div className="kpis">
        <div className="card kpi"><div className="kpi-top"><span className="label">Total outstanding</span><span className="ico ico-slate"><Icon name="file" /></span></div><div className="kpi-val">{peso(owing.reduce((t, r) => t + r.balance, 0))}</div><span className="small muted">Across {owing.length} vendors</span></div>
        <div className="card kpi"><div className="kpi-top"><span className="label">Collected · {MON[Number(month.slice(5)) - 1]}</span><span className="ico ico-green"><Icon name="check" /></span></div><div className="kpi-val" style={{ color: "#15803D" }}>{pesoWhole(k.collected)}</div><span className="small muted">{pct}% of billed</span></div>
        <div className="card kpi"><div className="kpi-top"><span className="label">Delinquent</span><span className="ico ico-red"><Icon name="alert" /></span></div><div className="kpi-val" style={{ color: "#DC2626" }}>{all.filter((r) => r.status === "Delinquent").length}</div><span className="small muted">Balance &gt; 0 past due date</span></div>
      </div>
      <section className="card">
        <form className="card-h" action="/admin/ledger"><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" style={{ height: 38 }} name="q" defaultValue={sp.q ?? ""} placeholder="Search vendor or unit" aria-label="Search vendors" /></div>
          <AutoSubmitSelect className="input" style={{ width: 160, height: 38 }} name="status" aria-label="Status filter" defaultValue={status}>
            <option value="">All statuses</option><option>Delinquent</option><option>Pending due</option><option>Up to date</option></AutoSubmitSelect></div>
          <a className="btn btn-ghost btn-sm" href="/api/ledger/export" download>Export CSV</a></form>
        <div className="tw"><table className="t"><thead><tr><th>Vendor</th><th>Unit</th><th>Due date</th><th className="r">Outstanding balance</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead><tbody>
          {shown.length === 0 && <tr><td colSpan={6} className="muted">No vendors match these filters.</td></tr>}
          {shown.map((r) => {
            const del = r.status === "Delinquent";
            const due = r.oldestUnpaidDue ?? r.lastDue;
            return <tr key={r.id} className={del ? "flag" : undefined} data-vendor={r.id}>
              <td><b><Link href={`/admin/ledger/${r.id}`} style={{ color: "inherit" }}>{r.name}</Link></b><div className="small muted">{r.id}</div></td>
              <td>{r.units === "—" ? "—" : `Unit ${r.units}`}</td><td>{due ? mediumDate(due) : "—"}</td>
              <td className="r" style={{ fontWeight: 600, color: del ? "#B91C1C" : r.balance > 0 ? "#1E293B" : "#15803D" }}>{peso(r.balance)}</td>
              <td><span className={`badge ${STATUS_BADGE[r.status]}`}><span className="dot" />{r.status}</span></td>
              <td style={{ textAlign: "right" }}>{del && canWrite ? <SendNoticeButton vendorId={r.id} /> : <Link href={`/admin/ledger/${r.id}`}>View Ledger</Link>}</td></tr>;
          })}
        </tbody></table></div>
        <div className="pager"><span>Showing {first}–{first ? first + shown.length - 1 : 0} of {rows.length} vendors</span><div style={{ display: "flex", gap: 6 }}>
          {page > 1 ? <Link className="btn btn-secondary btn-sm" href={href({ page: page - 1 })}>Previous</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Previous</button>}
          {page < pages ? <Link className="btn btn-secondary btn-sm" href={href({ page: page + 1 })}>Next</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Next</button>}</div></div>
      </section>
    </AppShell>
  );
}

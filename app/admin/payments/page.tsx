// Screen Q, Payments (03 4.5). Append-only list; no edit or delete. Admin and Finance.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { peso, pesoWhole } from "@/lib/money";
import { paymentRows } from "@/lib/payments-list";
import { shortName } from "@/lib/rbac";
import { mediumDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — Payments" };
const PER_PAGE = 15;

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; from?: string; to?: string; page?: string }> }) {
  const user = await requirePage("/admin/payments");
  const sp = await searchParams;
  const today = todayISO();
  const month = today.slice(0, 7);
  const defFrom = (() => { const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`; })();
  const f = { q: sp.q ?? "", from: sp.from ?? defFrom, to: sp.to ?? today };
  const rows = await paymentRows(f);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const k = (await q1<{ rec: string; n: number; vendors: number; billed_vendors: number; rev_n: number; rev_sum: string }>(
    `SELECT COALESCE(SUM(amount) FILTER (WHERE kind = 'payment'), 0) AS rec, COUNT(*) FILTER (WHERE kind = 'payment')::int AS n,
            COUNT(DISTINCT vendor_id) FILTER (WHERE kind = 'payment')::int AS vendors,
            (SELECT COUNT(DISTINCT vendor_id)::int FROM charges WHERE left(period, 7) = $1) AS billed_vendors,
            COUNT(*) FILTER (WHERE kind = 'reversal')::int AS rev_n, COALESCE(SUM(amount) FILTER (WHERE kind = 'reversal'), 0) AS rev_sum
       FROM payments WHERE to_char(paid_on, 'YYYY-MM') = $1`, [month]))!;
  const qs = (o: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams(); for (const [a, b] of Object.entries({ q: f.q, from: f.from, to: f.to, ...o })) if (b) u.set(a, String(b)); return u.toString();
  };
  const pct = k.billed_vendors ? Math.min(100, Math.round((k.vendors / k.billed_vendors) * 100)) : 0;

  return (
    <AppShell user={user} active="/admin/payments">
      <div className="ph"><div><h1>Payments</h1><p>Append-only record of every payment received. Corrections are posted as reversal adjustments.</p></div>
        <div style={{ display: "flex", gap: 10 }}><a className="btn btn-secondary" href={`/api/payments/export?${qs({})}`} download>Export</a><Link className="btn btn-primary" href="/admin/ledger?record=1">Record Payment</Link></div></div>
      <div className="kpis">
        <div className="card kpi"><span className="label">Received this month</span><div className="kpi-val" style={{ color: "#15803D" }}>{pesoWhole(k.rec)}</div><span className="small muted">{k.n} {k.n === 1 ? "payment" : "payments"}</span></div>
        <div className="card kpi"><span className="label">Vendors paid this month</span><div className="kpi-val">{k.vendors} <span style={{ fontSize: 16, color: "#64748B", fontWeight: 600 }}>of {k.billed_vendors}</span></div><div className="meter"><i style={{ width: `${pct}%` }} /></div></div>
        <div className="card kpi"><span className="label">Reversals this month</span><div className="kpi-val">{k.rev_n}</div><span className="small muted">{k.rev_n ? `−${peso(-Number(k.rev_sum))} · reason recorded` : "None"}</span></div>
      </div>
      <section className="card">
        <form className="card-h" action="/admin/payments"><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" style={{ height: 38 }} name="q" defaultValue={f.q} placeholder="Search vendor or reference" aria-label="Search payments" /></div>
          <input className="input" type="date" style={{ width: 160, height: 38 }} name="from" defaultValue={f.from} aria-label="From date" />
          <input className="input" type="date" style={{ width: 160, height: 38 }} name="to" defaultValue={f.to} aria-label="To date" />
          <button className="btn btn-secondary btn-sm" type="submit" style={{ height: 38 }}>Filter</button></div></form>
        <div className="tw"><table className="t"><thead><tr><th>Date</th><th>Vendor</th><th>Reference (OR no.)</th><th className="r">Amount</th><th>Recorded by</th></tr></thead><tbody>
          {shown.length === 0 && <tr><td colSpan={5} className="muted">No payments in this range.</td></tr>}
          {shown.map((r) => {
            const neg = Number(r.amount) < 0;
            return <tr key={r.id} data-ref={r.reference}><td>{mediumDate(r.paid_on)}</td><td><b><Link href={`/admin/ledger/${r.vendor_id}`} style={{ color: "inherit" }}>{r.business_name}</Link></b></td>
              <td>{r.reference}{r.kind === "reversal" && <> <span className="badge b-orange">Reversal</span></>}{r.kind === "waiver" && <> <span className="badge b-blue">Waiver</span></>}
                {r.adj_ref && <div className="small muted">of {r.adj_ref}</div>}</td>
              <td className="r" style={{ color: neg ? "#B91C1C" : "#15803D", fontWeight: 600 }}>{neg ? `−${peso(-Number(r.amount))}` : peso(r.amount)}</td>
              <td>{r.recorded_by_name ? shortName(r.recorded_by_name) : "System"}{r.reason && <div className="small muted">&quot;{r.reason}&quot;</div>}{r.notes && <div className="small muted">{r.notes}</div>}</td></tr>;
          })}
        </tbody></table></div>
        <div className="pager"><span>Payments can&apos;t be edited or deleted</span><div style={{ display: "flex", gap: 6 }}>
          {page > 1 ? <Link className="btn btn-secondary btn-sm" href={`/admin/payments?${qs({ page: page - 1 })}`}>Previous</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Previous</button>}
          {page < pages ? <Link className="btn btn-secondary btn-sm" href={`/admin/payments?${qs({ page: page + 1 })}`}>Next</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Next</button>}</div></div>
      </section>
    </AppShell>
  );
}

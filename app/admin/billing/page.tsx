// Screen O, Rent & Dues (03 4.3). Admin and Finance. One billing period at a time (?period=2026-12).
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Icon } from "@/components/Icon";
import { LedgerActions } from "@/components/ledger/LedgerActions";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { CHARGE_ALLOC, CHARGE_TYPE_LABEL, ledgerVendorOptions, periodDueDate, periodLabel } from "@/lib/ledger";
import { peso, pesoWhole } from "@/lib/money";
import { setting } from "@/lib/settings";
import { addDays, shortDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — Rent & Dues" };
type Row = { id: number; vendor_id: string; business_name: string; charge_type: string; period: string; due_date: string; amount: string; unpaid: string; description: string | null };

function shift(period: string, n: number) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string; type?: string }> }) {
  const user = await requirePage("/admin/billing");
  const sp = await searchParams;
  const today = todayISO();
  const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.period ?? "") ? sp.period! : today.slice(0, 7);
  const type = ["base_rent", "utilities", "late_penalty"].includes(sp.type ?? "") ? sp.type! : "";
  const dueDay = await setting("rent_due_day");
  const grace = await setting("grace_days");
  const due = periodDueDate(period, dueDay);
  const all = await q<Row>(
    `SELECT a.*, v.business_name FROM (${CHARGE_ALLOC}) a JOIN vendors v ON v.id = a.vendor_id
      WHERE left(a.period, 7) = $2 ORDER BY v.business_name, a.due_date, a.id`, [null, period]);
  const rows = all.filter((r) => !type || r.charge_type === type);
  // The totals follow the charge type filter (Functional Test Plan JO-1).
  const billed = rows.reduce((t, r) => t + Number(r.amount), 0);
  const unpaid = rows.reduce((t, r) => t + Number(r.unpaid), 0);
  const pastDue = new Set(rows.filter((r) => Number(r.unpaid) > 0 && r.due_date < today).map((r) => r.vendor_id)).size;
  const pct = billed ? Math.round(((billed - unpaid) / billed) * 100) : 0;
  const link = (p: string) => `/admin/billing?period=${p}${type ? `&type=${type}` : ""}`;

  return (
    <AppShell user={user} active="/admin/billing">
      <div className="ph"><div><h1>Rent &amp; Dues</h1><p>Billing periods, due dates and charges per vendor.</p></div>
        <div style={{ display: "flex", gap: 10 }}><LedgerActions vendors={await ledgerVendorOptions(grace)} dueDay={dueDay} show={["charge"]} primary="payment" />
          <Link className="btn btn-primary" href={`/admin/billing/generate?period=${period}`}>Generate Invoices</Link></div></div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Link className="iconbtn" href={link(shift(period, -1))} aria-label="Previous period"><Icon name="chevron" /></Link>
        <h2>{periodLabel(period, true)}</h2>
        <Link className="iconbtn" href={link(shift(period, 1))} aria-label="Next period" style={{ transform: "rotate(-90deg)" }}><Icon name="chevron" /></Link>
        <span className="badge b-blue">Due {shortDate(due, today)} · grace to {shortDate(addDays(due, grace), today)}</span></div>
      <div className="kpis">
        <div className="card kpi"><span className="label">Billed</span><div className="kpi-val">{pesoWhole(billed)}</div><span className="small muted">{new Set(rows.map((r) => r.vendor_id)).size} vendors</span></div>
        <div className="card kpi"><span className="label">Collected</span><div className="kpi-val" style={{ color: "#15803D" }}>{pesoWhole(billed - unpaid)}</div><div className="meter"><i style={{ width: `${pct}%`, background: "#16A34A" }} /></div></div>
        <div className="card kpi"><span className="label">Outstanding</span><div className="kpi-val" style={{ color: "#DC2626" }}>{pesoWhole(unpaid)}</div><span className="small" style={{ color: "#B91C1C" }}>{pastDue} {pastDue === 1 ? "vendor" : "vendors"} past due</span></div>
      </div>
      <section className="card"><form className="card-h" action="/admin/billing"><h2>Charges this period</h2><input type="hidden" name="period" value={period} />
        <AutoSubmitSelect className="input" style={{ width: 170, height: 38 }} name="type" aria-label="Charge type" defaultValue={type}>
          <option value="">All charge types</option><option value="base_rent">Base rent</option><option value="utilities">Utilities</option><option value="late_penalty">Penalty</option></AutoSubmitSelect></form>
        <div className="tw"><table className="t"><thead><tr><th>Vendor</th><th>Charge</th><th>Period</th><th>Due</th><th className="r">Amount</th><th>Status</th></tr></thead><tbody>
          {rows.length === 0 && <tr><td colSpan={6} className="muted">No charges for this period yet. Use Generate Invoices to post this month&apos;s rent.</td></tr>}
          {rows.map((r) => {
            const left = Number(r.unpaid);
            const st = left <= 0 ? ["b-green", "Paid"] : r.due_date < today ? ["b-red", "Overdue"] : ["b-yellow", "Unpaid"];
            const pen = r.charge_type === "late_penalty";
            return <tr key={r.id}><td><b><Link href={`/admin/ledger/${r.vendor_id}`} style={{ color: "inherit" }}>{r.business_name}</Link></b></td>
              <td>{CHARGE_TYPE_LABEL[r.charge_type]}{r.description && !pen && <div className="small muted">{r.description}</div>}</td>
              <td>{periodLabel(r.period)}</td><td>{pen ? "—" : shortDate(r.due_date, today)}</td>
              <td className="r" style={pen && left > 0 ? { color: "#B91C1C" } : undefined}>{peso(r.amount)}</td>
              <td><span className={`badge ${st[0]}`}>{st[1]}</span></td></tr>;
          })}
        </tbody></table></div></section>
    </AppShell>
  );
}

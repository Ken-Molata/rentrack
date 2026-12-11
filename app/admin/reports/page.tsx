import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/guard";
import { REPORT_TABS, isReport, report } from "@/lib/reports";

export const metadata = { title: "RentTrack — Reports" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("/admin/reports");
  const sp = await searchParams;
  const tab = sp.tab && isReport(sp.tab) ? sp.tab : "occupancy";
  const r = await report(tab);
  return (
    <AppShell user={user} active="/admin/reports">
      <div className="ph">
        <div><h1>Reports</h1><p>Exports are limited to 10 per hour and are logged.</p></div>
        <a className="btn btn-primary" href={`/api/reports/${tab}`} data-export={tab}>Export CSV</a>
      </div>
      <nav className="tabs" role="tablist" aria-label="Reports">
        {REPORT_TABS.map((t) => (
          <Link key={t.key} role="tab" aria-selected={t.key === tab} className={t.key === tab ? "on" : undefined} href={`/admin/reports?tab=${t.key}`}>{t.label}</Link>
        ))}
      </nav>
      <div className="card" style={{ overflowX: "auto", marginTop: 16 }}>
        <table className="t" aria-label={REPORT_TABS.find((t) => t.key === tab)!.label}>
          <thead><tr>{r.header.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {r.rows.length === 0 ? <tr><td colSpan={r.header.length} className="muted">No records.</td></tr> :
              r.rows.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{c ?? "—"}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

// Screen AM, System Health (03 10.9). System Administrator. Each number links to its counter rows and audit entries.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { requirePage } from "@/lib/guard";
import { COUNTERS, counterSummary, entriesFor, errorsByHour, nightlyRuns, PERIODS, securityAlerts, type Period } from "@/lib/health";
import type { Counter } from "@/lib/counters";
import { auditTime, clock, stampLabel } from "@/lib/time";
import { PeriodSelect } from "./PeriodSelect";

export const metadata = { title: "RentTrack — System Health" };

export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string; counter?: string }> }) {
  const user = await requirePage("/admin/health");
  const sp = await searchParams;
  const period: Period = sp.period === "7d" || sp.period === "30d" ? sp.period : "today";
  const rows = await counterSummary(period);
  const hours = await errorsByHour();
  const alerts = await securityAlerts(user.userId, period);
  const jobs = await nightlyRuns();
  const pick = COUNTERS.find((c) => c.k === sp.counter)?.k as Counter | undefined;
  const entries = pick ? await entriesFor(pick, period) : null;
  const errors = rows.filter((r) => ["failed_login", "access_denied", "server_error"].includes(r.k)).reduce((a, r) => a + r.total, 0);
  const conflicts = rows.filter((r) => ["duplicate_payment", "assignment_conflict", "application_flagged"].includes(r.k)).reduce((a, r) => a + r.total, 0);
  const unread = alerts.filter((a) => !a.is_read);
  const latest = alerts[0];
  const pLabel = PERIODS.find((p) => p.k === period)!.label;
  const range = Array.from({ length: 10 }, (_, i) => i + 8); // 8 AM to 5 PM, like the screen, plus any other hour with errors
  for (const h of hours) if (!range.includes(h.h)) range.push(h.h);
  range.sort((a, b) => a - b);
  const maxH = Math.max(1, ...hours.map((h) => h.n));
  const peakH = hours.reduce<{ h: number; n: number } | null>((a, h) => (!a || h.n > a.n ? h : a), null);
  const href = (k: string) => `/admin/health?period=${period}&counter=${k}#entries`;
  const ampm = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;

  return (
    <AppShell user={user} active="/admin/health">
      <div className="ph"><div><h1>System Health</h1><p>Every error and every blocked conflict is counted. Each number links to its audit log entries.</p></div>
        <div style={{ display: "flex", gap: 10 }}><PeriodSelect value={period} />
          <a className="btn btn-secondary" href={`/api/health/export?period=${period}`}><Icon name="file" />Export</a></div></div>

      <div className="bento">
        <div className="bt span2 rows2" style={{ background: "#1E3A8A", color: "#FFFFFF" }} data-tile="errors">
          <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: "rgba(255,255,255,.09)" }} />
          <div className="row"><span className="lb">Errors {period === "today" ? "today" : pLabel.toLowerCase()}</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="alert" /></span></div>
          <div className="spark" aria-hidden="true">{range.map((h) => { const n = hours.find((x) => x.h === h)?.n ?? 0; return <i key={h} className={peakH && h === peakH.h ? "hi" : ""} style={{ height: `${Math.max(6, Math.round((n / maxH) * 100))}%` }} />; })}</div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="big">{errors}</div>
            <span className="sub">Failed logins, access denied and server errors{peakH ? ` · spike at ${peakH.h % 12 || 12} ${peakH.h < 12 ? "AM" : "PM"}` : ""}</span>
            <span className="chip" style={{ background: "rgba(255,255,255,.16)" }}>{unread.length} security {unread.length === 1 ? "alert" : "alerts"} unread</span></div>
        </div>
        <div className="bt" style={{ background: "#FBBF24", color: "#1E293B" }} data-tile="conflicts">
          <div className="row"><span className="lb">Conflicts blocked</span><span className="ico-w" style={{ background: "rgba(15,23,42,.08)" }}><Icon name="shield" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{conflicts}</div><span className="sub">Duplicates, double assignments, flags</span></div>
        </div>
        <div className="bt" style={{ background: "#B91C1C", color: "#FFFFFF" }} data-tile="alerts">
          <div className="row"><span className="lb">Security alerts</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="bell" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{alerts.length}</div>
            <span className="sub">{unread.length} unread{latest ? ` · ${latest.title}` : ""}</span></div>
        </div>
        <div className="bt span2" style={{ background: jobs.ran === jobs.of ? "#15803D" : "#B45309", color: "#FFFFFF" }} data-tile="jobs">
          <div className="row"><span className="lb">Nightly jobs</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="clock" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{jobs.ran} / {jobs.of}</div>
            <span className="sub">{jobs.last ? `Last run ${stampLabel(jobs.last)} · ` : ""}{jobs.missing.length === 0 ? "permit expiry, penalties, reminders and lease checks all succeeded" : `Not run in the last day: ${jobs.missing.join(", ")}`}</span></div>
        </div>
      </div>

      {unread[0] && (
        <div className="alert a-error" style={{ alignItems: "center", flexWrap: "wrap" }}><Icon name="alert" /><div style={{ flex: 1, minWidth: 240 }}><b>{unread[0].title} · {clock(unread[0].created_at)}</b>{unread[0].body}</div>
          <Link className="btn btn-secondary btn-sm" href={href("access_denied")}>Review in audit log</Link></div>
      )}

      <section className="card" style={{ overflow: "hidden" }}><div className="card-h"><h2>Counters and thresholds</h2><Link className="small" href="/admin/settings?tab=violations">Change thresholds →</Link></div>
        <div className="tw"><table className="dt" style={{ minWidth: 1000 }}><thead><tr>
          <th scope="col" style={{ width: "22%" }}>Counter</th><th scope="col" style={{ width: "17%" }}>Threshold</th><th scope="col" style={{ width: "7%" }}>{period === "today" ? "Today" : pLabel}</th>
          <th scope="col" style={{ width: "22%" }}>Status</th><th scope="col" style={{ width: "20%" }}>Action at threshold</th><th scope="col" style={{ width: "12%", textAlign: "right" }}>Details</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.k} data-counter={r.k} style={pick === r.k ? { background: "#EFF6FF" } : undefined}>
              <th scope="row"><b style={{ color: "#1E293B", fontWeight: 600 }}>{r.label}</b><div className="small muted">{r.where}</div></th>
              <td>{r.threshold}</td>
              <td className="num" style={{ fontWeight: 700, color: "#1E293B" }}><Link href={href(r.k)} style={{ color: "inherit" }} aria-label={`${r.label}: ${r.total}`}>{r.total}</Link></td>
              <td><span className={`badge ${r.badge}`}>{r.status}</span></td><td className="small">{r.action}</td>
              <td style={{ textAlign: "right" }}><Link className="btn btn-ghost btn-sm" href={href(r.k)}>Log entries</Link></td></tr>
          ))}
        </tbody></table></div></section>

      {entries && (
        <section className="card" style={{ overflow: "hidden" }} id="entries" aria-label="Log entries">
          <div className="card-h"><div><h2>{entries.def.label} · {pLabel}</h2><span className="small muted">{entries.counters.length} counted · {entries.audits.length} audit log entries</span></div>
            <Link className="small" href={`/admin/health?period=${period}`}>Close</Link></div>
          <div className="tw"><table className="dt" style={{ minWidth: 760 }}><thead><tr><th scope="col">When</th><th scope="col">Action</th><th scope="col">Entity</th><th scope="col">By</th><th scope="col">IP</th><th scope="col">Result</th></tr></thead><tbody>
            {entries.audits.length === 0 && entries.counters.map((c) => (
              <tr key={`c${c.id}`}><td>{auditTime(c.created_at)}</td><td>{entries.def.label}</td><td>{c.subject ?? "—"}</td><td>{c.detail ?? "—"}</td><td>—</td><td><span className="badge b-gray">counted</span></td></tr>
            ))}
            {entries.audits.map((a) => (
              <tr key={a.id} data-audit={a.id}><td>{auditTime(a.created_at)}</td><td><b>{a.action}</b></td><td>{a.entity}</td><td>{a.actor ?? "System"}</td><td>{a.ip_address ?? "—"}</td>
                <td><span className={`badge ${a.result === "success" ? "b-green" : a.result === "denied" || a.result === "failed" ? "b-red" : "b-yellow"}`}>{a.result}</span></td></tr>
            ))}
            {entries.audits.length === 0 && entries.counters.length === 0 && <tr><td colSpan={6} className="muted">Nothing counted in this period.</td></tr>}
          </tbody></table></div>
        </section>
      )}

      <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h3>Errors by hour</h3>
          <div className="legend"><span><i style={{ background: "#2563EB" }} />Normal</span><span><i style={{ background: "#DC2626" }} />Spike</span></div></div>
        <div className="bars" role="img" aria-label={`Errors by hour today${peakH ? `, spike at ${ampm(peakH.h)}` : ""}`}>
          {range.map((h) => { const n = hours.find((x) => x.h === h)?.n ?? 0; return (
            <div key={h}><i style={{ height: `${Math.round((n / maxH) * 90)}%`, minHeight: n ? 4 : 0, ...(peakH && h === peakH.h && n > 1 ? { background: "#DC2626" } : {}) }} title={`${n}`} /><span>{ampm(h)}</span></div>); })}
        </div></section>
    </AppShell>
  );
}

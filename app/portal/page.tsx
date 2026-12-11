// Vendor-Portal.dc.html (desktop) and Vendor-Mobile.dc.html (390 px), screen G (03 7.1). The vendor's own data,
// found from the session's vendor ID. Time labels are computed in the browser and refresh every 30 seconds.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { Live } from "@/components/Live";
import { MarkAllRead, NotificationFeed } from "@/components/NotificationList";
import { requirePage } from "@/lib/guard";
import { peso } from "@/lib/money";
import { notificationsFor } from "@/lib/notifications";
import { dashboard } from "@/lib/portal";
import { mediumDate, plural } from "@/lib/time";

export const metadata = { title: "RentTrack — Vendor Portal" };

const PERMIT: Record<string, [string, string, string]> = {
  pending_review: ["Pending Review", "#854D0E", "#EAB308"], city_verification: ["Pending Review", "#854D0E", "#EAB308"],
  approved: ["Approved", "#166534", "#16A34A"], expiring: ["Expiring", "#9A3412", "#F97316"],
  expired: ["Expired", "#991B1B", "#DC2626"], rejected: ["Rejected", "#991B1B", "#DC2626"],
};
const STANDING_TONE: Record<string, [string, string]> = {
  "Good standing": ["#16A34A", "ico-green"], Warning: ["#CA8A04", "ico-yellow"], "Final warning": ["#B91C1C", "ico-red"], Suspended: ["#B91C1C", "ico-red"],
};
const monthDay = (ymd: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "2-digit" }).format(new Date(`${ymd}T12:00:00+08:00`));
const shortMD = (d: string) => mediumDate(d).replace(/, \d{4}$/, "");

export default async function Page() {
  const user = await requirePage("/portal");
  const d = await dashboard(user.vendorId!);
  const notes = (await notificationsFor(user.userId, "vendor", null, 3));
  const unread = notes.some((n) => !n.is_read);
  const unitLine = d.lease ? `Unit ${d.lease.unit}` : "No unit yet";
  const permit = d.permit ? PERMIT[d.permit.status] ?? ["No permit", "#475569", "#94A3B8"] : ["No permit on file", "#475569", "#94A3B8"];
  const permitSub = !d.permit ? "Upload your business permit" : ["pending_review", "city_verification"].includes(d.permit.status) ? `Submitted ${mediumDate(d.permit.uploaded)}`
    : d.permit.validTo ? `Valid to ${mediumDate(d.permit.validTo)}` : d.permit.status === "rejected" ? "Upload a new permit" : `Expired ${mediumDate(d.permit.expires)}`;
  const s = d.standing;
  const [stColor, stIco] = STANDING_TONE[s.label] ?? STANDING_TONE["Final warning"];
  const parts = s.groups.map((g) => `${g.n} ${g.noun} (${g.at.map(shortMD).join(", ")})`);
  const listed = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  const summary = s.groups.length
    ? `${listed}. `
      + `${s.advice.length ? `${s.advice.join(" and ").replace(/^./, (c) => c.toUpperCase())} to stay in good standing. ` : ""}A violation can be disputed within ${plural(s.window, "day")} of being recorded.`
    : "No violations in the last 12 months.";
  const badgeCls = d.status === "Delinquent" ? "b-red" : d.status === "Pending due" ? "b-yellow" : "b-green";
  const feeLine = d.lateFee ? ` A late fee was added on ${shortMD(d.lateFee)}.` : "";

  return (
    <AppShell user={user} active="/portal">
      {/* Desktop (Vendor-Portal.dc.html) */}
      <div className="d-only" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div><h1>Vendor Portal</h1><p className="muted" style={{ marginTop: 4 }}>Welcome back, {d.name}{d.lease ? ` (Unit ${d.lease.unit})` : ""}</p></div>

        {d.pastDue && (
          <div className="alert a-error" role="alert" style={{ alignItems: "center", flexWrap: "wrap" }} data-banner="delinquent"><Icon name="alert" />
            <div style={{ flex: 1, minWidth: 240 }}><b>Delinquent account warning</b>You have an outstanding balance of {peso(d.balance)} past the {shortMD(d.oldestDue!)} due date.{feeLine}</div>
            <Link className="btn btn-danger" href="/portal/ledger">View balance &amp; how to pay</Link></div>
        )}
        {d.expiringSoon && (
          <div className="alert a-warn" role="status" style={{ alignItems: "center", flexWrap: "wrap" }} data-banner="permit-expiring"><Icon name="warn" />
            <div style={{ flex: 1, minWidth: 240 }}><b>Renew your permit</b>Your permit expires {mediumDate(d.expiringSoon)} (<Live kind="expiring" value={d.expiringSoon} />). Upload your renewal before then.</div>
            <Link className="btn btn-secondary" href="/portal/compliance">Upload renewal</Link></div>
        )}
        {d.expiredNoValid && (
          <div className="alert a-warn" role="status" style={{ alignItems: "center", flexWrap: "wrap" }} data-banner="permit-expired"><Icon name="warn" />
            <div style={{ flex: 1, minWidth: 240 }}><b>Renew your permit</b>Your permit expired. Upload a renewal within {plural(7, "day")} to avoid a violation.</div>
            <Link className="btn btn-secondary" href="/portal/compliance">Upload renewal</Link></div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 20 }}>
          <div className="card kpi" data-tile="balance"><div className="kpi-top"><span className="label">Net outstanding balance</span><span className={`ico ${d.balance > 0 ? "ico-red" : "ico-green"}`}><Icon name="file" /></span></div>
            <div className="kpi-val" style={{ fontSize: 34, color: d.balance > 0 ? "#DC2626" : "#15803D" }}>{peso(d.balance)}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className={`badge ${badgeCls}`}><span className="dot" />{d.status}{d.pastDue && d.status === "Delinquent" ? <> · <Live kind="days" value={d.oldestDue!} /></> : null}</span>
              <Link href="/portal/ledger" className="small">View full ledger →</Link></div></div>
          <div className="card kpi" data-tile="permit"><div className="kpi-top"><span className="label">Permit status</span><span className="ico ico-yellow"><Icon name="shield" /></span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22, fontWeight: 700, color: permit[1] }}><i style={{ width: 12, height: 12, borderRadius: "50%", background: permit[2] }} />{permit[0]}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><span className="small muted">{permitSub}</span><Link href="/portal/compliance" className="small">Manage compliance →</Link></div></div>
          <div className="card kpi" data-tile="unit"><div className="kpi-top"><span className="label">My unit</span><span className="ico ico-blue"><Icon name="building" /></span></div>
            <div className="kpi-val" style={{ fontSize: 26 }}>{unitLine}</div>
            <span className="small muted">{d.lease ? `Floor ${d.lease.floor} · ${d.lease.size} m² · ${peso(d.lease.rent)}/month · lease to ${mediumDate(d.lease.end)}` : "Ask the leasing office about available units."}</span></div>
        </div>

        <Link href="/portal/standing" className="card card-b" data-standing style={{ display: "flex", gap: 16, alignItems: "center", borderLeft: `4px solid ${stColor}`, textDecoration: "none", color: "inherit" }}>
          <span className={`ico ${stIco}`}><Icon name="shield" /></span>
          <div style={{ flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B" }}>My standing: {s.label} · {s.count} of {s.limit} violations</b><div className="small muted">{summary}</div></div>
          <span className="btn btn-ghost btn-sm">View my standing →</span></Link>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(380px,100%),1fr))", gap: 24 }}>
          <section className="card" aria-label="Notifications"><div className="card-h"><h2>Notifications</h2><MarkAllRead asLink disabled={!unread} /></div>
            <div className="card-b" style={{ paddingTop: 2, paddingBottom: 2 }}><NotificationFeed items={notes} compact empty={{ title: "You're all caught up" }} /></div></section>
          <section className="card" aria-label="Recent transactions"><div className="card-h"><h2>Recent transactions</h2><Link href="/portal/ledger" className="small">All →</Link></div>
            <div className="tw"><table className="t" style={{ minWidth: 420 }}><thead><tr><th>Date</th><th>Description</th><th className="r">Amount</th></tr></thead><tbody>
              {d.recent.length === 0 && <tr><td colSpan={3} className="muted">No transactions yet.</td></tr>}
              {d.recent.map((r) => {
                const red = r.debit !== null && /penalty/i.test(r.description);
                const color = r.credit !== null ? "#15803D" : red ? "#B91C1C" : undefined;
                return <tr key={r.key}><td>{monthDay(r.date)}</td><td style={red ? { color: "#B91C1C" } : undefined}>{r.description}</td>
                  <td className="r" style={color ? { color } : undefined}>{r.debit !== null ? `+${peso(r.debit)}` : `−${peso(r.credit)}`}</td></tr>;
              })}
            </tbody></table></div></section>
        </div>
      </div>

      {/* Phone (Vendor-Mobile.dc.html) */}
      <div className="m-only" style={{ flexDirection: "column", gap: 14 }}>
        <div><h1 style={{ fontSize: 22 }}>Hi, {d.name}</h1><p className="small muted">{unitLine} · <Live kind="dayshort" /></p></div>
        {d.pastDue && <div className="alert a-error" role="alert" style={{ padding: 12 }}><Icon name="alert" /><div><b>Account delinquent</b>{peso(d.balance)} is <Live kind="days" value={d.oldestDue!} /> past due. <Link href="/portal/ledger" style={{ color: "#991B1B", fontWeight: 600, textDecoration: "underline" }}>How to pay</Link></div></div>}
        {(d.expiringSoon || d.expiredNoValid) && <div className="alert a-warn" role="status" style={{ padding: 12 }}><Icon name="warn" /><div><b>Renew your permit</b>{d.expiringSoon ? <>Expires {mediumDate(d.expiringSoon)}.</> : <>Your permit expired. Upload a renewal within 7 days to avoid a violation.</>}</div></div>}
        <div className="card kpi" style={{ padding: 16 }}><span className="label">Net outstanding balance</span><div className="kpi-val" style={{ color: d.balance > 0 ? "#DC2626" : "#15803D" }}>{peso(d.balance)}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className={`badge ${badgeCls}`}><span className="dot" />{d.status}</span><Link href="/portal/ledger" className="small">View ledger →</Link></div></div>
        <div className="card kpi" style={{ padding: 16 }}><span className="label">Permit status</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 700, color: permit[1] }}><i style={{ width: 10, height: 10, borderRadius: "50%", background: permit[2] }} />{permit[0]}</div>
          <span className="small muted">{d.permit ? `${d.permit.file ?? d.permit.no} · ${shortMD(d.permit.uploaded)}` : permitSub}</span></div>
        <Link href="/portal/standing" className="card" style={{ padding: "14px 16px", display: "flex", gap: 10, alignItems: "center", borderLeft: `4px solid ${stColor}`, textDecoration: "none", color: "inherit" }}>
          <div style={{ flex: 1 }}><b style={{ color: "#1E293B", fontSize: 14 }}>My standing: {s.label}</b><div className="small muted">{s.count} of {s.limit} violations</div></div><span className="small">View →</span></Link>
        <div className="card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}><b style={{ color: "#1E293B" }}>Recent</b>
          {d.recent.length === 0 && <span className="small muted">No transactions yet.</span>}
          {d.recent.map((r) => (
            <div key={r.key} className="small" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span>{monthDay(r.date)} · {r.description}</span>
              <span style={{ fontWeight: 600, color: r.credit !== null ? "#15803D" : /penalty/i.test(r.description) ? "#B91C1C" : "#1E293B", whiteSpace: "nowrap" }}>{r.debit !== null ? `+${peso(r.debit)}` : `−${peso(r.credit)}`}</span></div>
          ))}</div>
        <Link className="btn btn-primary btn-block" href="/portal/compliance"><Icon name="upload" />Upload permit</Link>
      </div>
    </AppShell>
  );
}

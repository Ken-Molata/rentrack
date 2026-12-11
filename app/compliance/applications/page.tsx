// Screen AI, Vendor Applications queue (03 5.7 step 1, 5.8, 10.11 step 7). Compliance Officer and Admin.
// Oldest first; a resubmitted application goes to the end of the queue (5.15 step 7).
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { Live } from "@/components/Live";
import { registryLabel, type AppRow } from "@/lib/applications";
import { APP_STATUS } from "@/lib/application-docs";
import { BUSINESS_TYPES } from "@/lib/apply-rules";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { shortDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — Applications" };
export const dynamic = "force-dynamic";

const TABS = [
  { k: "action", label: "Needs action", where: "a.status IN ('pending_verification','more_info_needed','blocked')" },
  { k: "verified", label: "Verified", where: "a.status = 'verified'" },
  { k: "rejected", label: "Rejected", where: "a.status = 'rejected'" },
  { k: "all", label: "All", where: "TRUE" },
] as const;

function Tile({ bg, fg = "#FFFFFF", label, children, className = "", href }: { bg: string; fg?: string; label: string; children: React.ReactNode; className?: string; href?: string }) {
  const light = fg !== "#FFFFFF";
  const orb = light ? "rgba(15,23,42,.06)" : "rgba(255,255,255,.09)";
  const inner = (
    <>
      <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: orb }} />
      <span className="orb" style={{ width: 90, height: 90, right: 40, bottom: -50, background: orb }} />
      <div className="row"><span className="lb">{label}</span></div>
      {children}
    </>
  );
  return href
    ? <Link className={`bt ${className}`} href={href} style={{ background: bg, color: fg }}>{inner}</Link>
    : <div className={`bt ${className}`} style={{ background: bg, color: fg }}>{inner}</div>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const user = await requirePage("/compliance/applications");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.k === sp.tab) ?? TABS[0];
  const search = (sp.q ?? "").trim();
  const rows = await q<AppRow & { queued_at: string }>(
    `SELECT a.*, a.owner_birthdate::text AS owner_birthdate, a.permit_expires::text AS permit_expires, u.email, u.mobile, u.full_name AS applicant_name,
            COALESCE(a.resubmitted_at, a.submitted_at) AS queued_at
       FROM applications a LEFT JOIN users u ON u.id = a.user_id
      WHERE ${tab.where}
        AND ($1::text = '' OR a.id ILIKE '%' || $1 || '%' OR a.business_name ILIKE '%' || $1 || '%' OR a.owner_name ILIKE '%' || $1 || '%')
      ORDER BY ${tab.k === "action" ? "COALESCE(a.resubmitted_at, a.submitted_at)" : "a.submitted_at DESC"}`, [search]);
  const labels = await Promise.all(rows.map((r) => registryLabel(r)));

  const k = (await q<{ pending: number; oldest: string | null; flagged: number; banned: number; dup: number; more: number; verified_month: number; avg_days: string | null; needs: number }>(
    `SELECT COUNT(*) FILTER (WHERE status = 'pending_verification')::int AS pending,
            MIN(COALESCE(resubmitted_at, submitted_at)) FILTER (WHERE status = 'pending_verification') AS oldest,
            COUNT(*) FILTER (WHERE status IN ('pending_verification','more_info_needed','blocked') AND check_result <> 'no_match')::int AS flagged,
            COUNT(*) FILTER (WHERE status IN ('pending_verification','more_info_needed','blocked') AND check_result = 'matches_banned')::int AS banned,
            COUNT(*) FILTER (WHERE status IN ('pending_verification','more_info_needed','blocked') AND check_result = 'possible_duplicate')::int AS dup,
            COUNT(*) FILTER (WHERE status = 'more_info_needed')::int AS more,
            COUNT(*) FILTER (WHERE status = 'verified' AND to_char(decided_at, 'YYYY-MM') = $1)::int AS verified_month,
            ROUND(AVG(EXTRACT(EPOCH FROM decided_at - submitted_at) / 86400) FILTER (WHERE status = 'verified' AND decided_at IS NOT NULL), 1)::text AS avg_days,
            COUNT(*) FILTER (WHERE status IN ('pending_verification','more_info_needed','blocked'))::int AS needs
       FROM applications`, [todayISO().slice(0, 7)]))[0];
  // Submissions per day over the last 7 days, for the small bar chart.
  const spark = await q<{ n: number }>(
    `SELECT COUNT(a.id)::int AS n FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') d
       LEFT JOIN applications a ON a.submitted_at::date = d::date GROUP BY d ORDER BY d`);
  const peak = Math.max(1, ...spark.map((s) => s.n));
  const qs = (t: string) => `?tab=${t}${search ? `&q=${encodeURIComponent(search)}` : ""}`;
  const typeLabel = (t: string) => BUSINESS_TYPES.find((b) => b.value === t)?.label ?? t;

  return (
    <AppShell user={user} active="/compliance/applications">
      <div className="ph"><div><h1>Vendor Applications</h1><p>Identity and business verification. Applicants cannot be assigned a unit until they are Verified.</p></div>
        <Link className="btn btn-secondary" href="/apply">Add walk-in applicant</Link></div>
      <div className="bento">
        <Tile bg="#1E3A8A" label="Pending verification" className="span2 rows2" href={qs("action")}>
          <div className="spark" aria-hidden="true">{spark.map((s, i) => <i key={i} className={i === spark.length - 1 ? "hi" : ""} style={{ height: `${Math.max(8, Math.round((s.n / peak) * 100))}%` }} />)}</div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="big">{k.pending}</div>
            <span className="sub">{k.oldest ? <>Oldest waiting <Live kind="waiting" value={k.oldest} /></> : "Nothing waiting"}{k.avg_days ? ` · average ${k.avg_days} days to verify` : ""}</span>
            <span className="chip" style={{ background: "rgba(255,255,255,.16)" }}>Review oldest first</span>
          </div>
        </Tile>
        <Tile bg="#B91C1C" label="Flagged by checks">
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{k.flagged}</div>
            <span className="sub">{k.banned} banned {k.banned === 1 ? "match" : "matches"} · {k.dup} possible {k.dup === 1 ? "duplicate" : "duplicates"}</span></div>
        </Tile>
        <Tile bg="#FBBF24" fg="#1E293B" label="More info needed">
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{k.more}</div><span className="sub">Waiting on the applicant</span></div>
        </Tile>
        <Tile bg="#15803D" label="Verified this month" className="span2">
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{k.verified_month}</div>
            <span className="sub">Each verified applicant got a vendor ID and can now be assigned a unit</span></div>
        </Tile>
      </div>
      <section className="card" style={{ overflow: "hidden" }}>
        <nav className="tabs" aria-label="Application filter">
          {TABS.map((t) => <Link key={t.k} className={t.k === tab.k ? "on" : ""} href={qs(t.k)}>{t.label}{t.k === "action" && <span className="n">{k.needs}</span>}</Link>)}
        </nav>
        <form className="card-h" action="/compliance/applications">
          <input type="hidden" name="tab" value={tab.k} />
          <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" style={{ height: 38 }} name="q" defaultValue={search} placeholder="Search name, business or reference" aria-label="Search applications" /></div>
          <span className="small muted">{tab.k === "action" ? "Oldest first" : "Newest first"}</span>
        </form>
        <div className="tw"><table className="t" style={{ minWidth: 980 }}>
          <thead><tr><th style={{ width: "24%" }}>Applicant</th><th style={{ width: "12%" }}>Type</th><th style={{ width: "8%" }}>Submitted</th><th style={{ width: "16%" }}>Status</th>
            <th style={{ width: "22%" }}>Registry check</th><th style={{ width: "8%" }}>Waiting</th><th style={{ width: "10%" }} className="r">Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted">No applications here.</td></tr>}
            {rows.map((r, i) => {
              const [st, badge] = APP_STATUS[r.status] ?? [r.status, "b-gray"];
              const open = ["pending_verification", "more_info_needed", "blocked"].includes(r.status);
              const action = r.status === "pending_verification" ? "Review" : open ? "Open" : "View";
              return (
                <tr key={r.id} data-app={r.id}>
                  <td><b style={{ color: "#1E293B", fontWeight: 600, display: "block" }}>{r.business_name}</b><span className="small muted">{r.id} · {r.owner_name}</span></td>
                  <td>{typeLabel(r.business_type)}</td>
                  <td>{shortDate(r.submitted_at)}</td>
                  <td><span className={`badge ${badge}`}><span className="dot" />{st}</span></td>
                  <td><span className={`badge ${labels[i][1]}`} style={{ whiteSpace: "normal", height: "auto", padding: "3px 9px" }}>{labels[i][0]}</span></td>
                  <td>{open ? <Live kind="waiting" value={r.queued_at} /> : "Done"}</td>
                  <td className="r"><Link className="btn btn-ghost btn-sm" href={`/compliance/applications/${r.id}`}>{action}</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </section>
      <div className="alert a-info"><Icon name="info" /><div><b>How flags work</b>A match on ID number, TIN or registration number with a banned vendor blocks the application until a System Administrator overrides it. A match on name and birthdate, email or mobile only flags it for a closer look, because different people can share a name.</div></div>
    </AppShell>
  );
}

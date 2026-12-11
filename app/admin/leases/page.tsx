// Screen M, Leases & Assignments (03 3.5). Admin, Property Manager, Leasing Officer.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Icon } from "@/components/Icon";
import { LeaseBadge } from "@/components/LeaseBadge";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { peso, pesoWhole } from "@/lib/money";
import { mediumDate, todayISO } from "@/lib/time";
import { LIVE_LEASE } from "@/lib/units";

export const metadata = { title: "RentTrack — Leases" };
const PER_PAGE = 10;
type Tab = "active" | "ending" | "ended";
type Row = { id: number; business_name: string; unit_code: string; start_date: string; end_date: string; monthly_rent: string; status: string; end_reason: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; floor?: string; page?: string }> }) {
  const user = await requirePage("/admin/leases");
  const sp = await searchParams;
  const tab: Tab = sp.tab === "ending" || sp.tab === "ended" ? sp.tab : "active";
  const search = (sp.q ?? "").trim();
  const floor = /^\d+$/.test(sp.floor ?? "") ? Number(sp.floor) : null;
  const today = todayISO();

  // Tabs are computed from dates at read time (03 3.5 step 1). "Active" holds every open lease.
  const tabWhere = {
    active: `l.status IN ${LIVE_LEASE}`,
    ending: `l.status IN ${LIVE_LEASE} AND l.end_date - $1::date <= 60`,
    ended: `l.status IN ('ended','terminated')`,
  };
  const filters = `AND $1::date IS NOT NULL
                   AND ($2::text = '' OR v.business_name ILIKE '%' || $2 || '%' OR l.unit_code ILIKE '%' || $2 || '%' OR v.id ILIKE '%' || $2 || '%')
                   AND ($3::int IS NULL OR u.floor = $3)`;
  const base = `FROM leases l JOIN vendors v ON v.id = l.vendor_id JOIN units u ON u.code = l.unit_code`;
  const count = async (t: Tab, withFilters: boolean) =>
    (await q1<{ n: number }>(`SELECT COUNT(*)::int AS n ${base} WHERE ${tabWhere[t]} ${filters}`,
      [today, withFilters ? search : "", withFilters ? floor : null]))!.n;
  const [nActive, nEnding, total] = await Promise.all([count("active", false), count("ending", false), count(tab, true)]);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = await q<Row>(
    `SELECT l.id, v.business_name, l.unit_code, l.start_date, l.end_date, l.monthly_rent, l.status, l.end_reason ${base}
      WHERE ${tabWhere[tab]} ${filters}
      ORDER BY ${tab === "ended" ? "l.end_date DESC" : tab === "ending" ? "l.end_date" : "l.unit_code"}, l.id LIMIT ${PER_PAGE} OFFSET $4`,
    [today, search, floor, (page - 1) * PER_PAGE]);
  const kpi = (await q1<{ units: number; rent: string }>(
    `SELECT (SELECT COUNT(*)::int FROM units WHERE status <> 'archived') AS units,
            (SELECT COALESCE(SUM(monthly_rent), 0) FROM leases WHERE status IN ${LIVE_LEASE}) AS rent`))!;
  const floors = (await q<{ floor: number }>("SELECT DISTINCT floor FROM units WHERE status <> 'archived' ORDER BY floor")).map((r) => r.floor);

  const href = (o: { tab?: Tab; page?: number }) => {
    const u = new URLSearchParams();
    const t = o.tab ?? tab;
    if (t !== "active") u.set("tab", t);
    if (search) u.set("q", search);
    if (floor) u.set("floor", String(floor));
    if (o.page && o.page > 1) u.set("page", String(o.page));
    const s = u.toString();
    return `/admin/leases${s ? `?${s}` : ""}`;
  };
  const first = total ? (page - 1) * PER_PAGE + 1 : 0;

  return (
    <AppShell user={user} active="/admin/leases">
      <div className="ph"><div><h1>Leases &amp; Assignments</h1><p>One active lease per unit. Dates can&apos;t overlap.</p></div>
        <Link className="btn btn-primary" href="/admin/spaces"><Icon name="plus" />New Assignment</Link></div>
      <div className="kpis">
        <div className="card kpi"><div className="kpi-top"><span className="label">Active leases</span><span className="ico ico-blue"><Icon name="file" /></span></div><div className="kpi-val">{nActive}</div><span className="small muted">of {kpi.units} units</span></div>
        <div className="card kpi"><div className="kpi-top"><span className="label">Ending ≤ 60 days</span><span className="ico ico-yellow"><Icon name="clock" /></span></div><div className="kpi-val" style={{ color: "#A16207" }}>{nEnding}</div><span className="small muted">Renew or end before the date</span></div>
        <div className="card kpi"><div className="kpi-top"><span className="label">Monthly contracted rent</span><span className="ico ico-green"><Icon name="building" /></span></div><div className="kpi-val">{pesoWhole(kpi.rent)}</div><span className="small muted">Across active leases</span></div>
      </div>
      <section className="card">
        <nav className="tabs" aria-label="Lease filter">
          <Link className={tab === "active" ? "on" : ""} href={href({ tab: "active" })} aria-current={tab === "active" ? "page" : undefined}>Active <span className="n">{nActive}</span></Link>
          <Link className={tab === "ending" ? "on" : ""} href={href({ tab: "ending" })} aria-current={tab === "ending" ? "page" : undefined}>Ending ≤ 60 days <span className="n" style={{ background: "#FEF9C3", color: "#854D0E" }}>{nEnding}</span></Link>
          <Link className={tab === "ended" ? "on" : ""} href={href({ tab: "ended" })} aria-current={tab === "ended" ? "page" : undefined}>Ended</Link>
        </nav>
        <form className="card-h" style={{ borderBottom: 0 }} action="/admin/leases">
          {tab !== "active" && <input type="hidden" name="tab" value={tab} />}
          <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" style={{ height: 38 }} name="q" defaultValue={search} placeholder="Search vendor or unit" aria-label="Search leases" /></div>
          <AutoSubmitSelect className="input" style={{ width: 150, height: 38 }} name="floor" aria-label="Floor" defaultValue={floor ?? ""}>
            <option value="">All floors</option>{floors.map((f) => <option key={f} value={f}>Floor {f}</option>)}</AutoSubmitSelect>
        </form>
        <div className="tw"><table className="t"><thead><tr><th>Vendor</th><th>Unit</th><th>Start</th><th>End</th><th className="r">Rent / month</th><th>Status</th><th></th></tr></thead><tbody>
          {rows.length === 0 && <tr><td colSpan={7} className="muted">No leases match these filters.</td></tr>}
          {rows.map((r) => <tr key={r.id}><td><b>{r.business_name}</b></td><td>{r.unit_code}</td><td>{mediumDate(r.start_date)}</td><td>{mediumDate(r.end_date)}</td>
            <td className="r">{peso(r.monthly_rent)}</td><td><LeaseBadge r={r} today={today} /></td><td><Link href={`/admin/leases/${r.id}`}>Open →</Link></td></tr>)}
        </tbody></table></div>
        <div className="pager"><span>Showing {first}–{first ? first + rows.length - 1 : 0} of {total}</span><div style={{ display: "flex", gap: 6 }}>
          {page > 1 ? <Link className="btn btn-secondary btn-sm" href={href({ page: page - 1 })}>Previous</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Previous</button>}
          {page < pages ? <Link className="btn btn-secondary btn-sm" href={href({ page: page + 1 })}>Next</Link> : <button className="btn btn-secondary btn-sm" type="button" disabled>Next</button>}
        </div></div>
      </section>
    </AppShell>
  );
}

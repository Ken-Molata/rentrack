// Compliance-Review.dc.html, Compliance Review (03 5.2 to 5.4, 5.12, 10.12). Tabs, a queue sorted oldest first with
// how long each item has waited, and the selected permit beside it with the validation checklist. The Compliance
// Officer and the System Administrator decide; the Property Manager reads only (03 1.2).
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { Live } from "@/components/Live";
import { q } from "@/lib/db";
import { signedFileUrl } from "@/lib/files";
import { requirePage } from "@/lib/guard";
import { PERMIT_REJECT_CODES, PERMIT_STATUS } from "@/lib/permit-rules";
import {
  getPermit, missingPermits, queue, QUEUE_TABS, queueCounts, sameNumberVendors, typeLabel, type MissingRow, type PermitRow, type QueueTab,
} from "@/lib/permits";
import { clock, mediumDate, shortDate } from "@/lib/time";
import { PermitReview } from "./PermitReview";

export const metadata = { title: "RentTrack — Compliance Review" };

const TAB_N_STYLE: Partial<Record<QueueTab, React.CSSProperties>> = {
  pending: { background: "#FEF9C3", color: "#854D0E" }, expiring: { background: "#FFEDD5", color: "#9A3412" }, expired: { background: "#FEE2E2", color: "#991B1B" },
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("/admin/compliance");
  const sp = await searchParams;
  const tab = (QUEUE_TABS.find((t) => t.k === sp.tab)?.k ?? "pending") as QueueTab;
  const search = (sp.q ?? "").slice(0, 80);
  const counts = await queueCounts();
  const rows: PermitRow[] = tab === "missing" ? [] : await queue(tab, search);
  const missing: MissingRow[] = tab === "missing" ? await missingPermits(search) : [];
  const selId = Number(sp.id) || rows[0]?.id || 0;
  const sel = selId ? (rows.find((r) => r.id === selId) ?? (await getPermit(selId))) : null;
  const canDecide = ["compliance_officer", "system_admin"].includes(user.role);
  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const m = { tab, q: search || undefined, ...o };
    for (const [k, v] of Object.entries(m)) if (v !== undefined && v !== "") p.set(k, String(v));
    return `/admin/compliance?${p}`;
  };

  let detail: React.ReactNode = null;
  if (sel) {
    const v = (await q<{ business_name: string; owner_name: string; business_type: string; identity_status: string }>(
      "SELECT business_name, owner_name, business_type, identity_status FROM vendors WHERE id = $1", [sel.vendor_id]))[0];
    const same = await sameNumberVendors(sel.permit_no, sel.vendor_id);
    const reasons = await q<{ code: string; label: string }>("SELECT code, label FROM rejection_reasons WHERE code = ANY($1::text[])", [PERMIT_REJECT_CODES]);
    const order = (c: string) => PERMIT_REJECT_CODES.indexOf(c);
    const open = ["pending_review", "city_verification"].includes(sel.status);
    const reasonLabel = reasons.find((r) => r.code === sel.reject_reason)?.label ?? sel.reject_reason;
    detail = (
      <PermitReview
        key={sel.id}
        p={{
          id: sel.id, vendorId: sel.vendor_id, business: v.business_name, owner: v.owner_name, unit: sel.unit, type: sel.permit_type, typeLabel: typeLabel(sel.permit_type),
          no: sel.permit_no, from: sel.valid_from, exp: sel.expires_on, status: sel.status, live: sel.live_status,
          bizOnPermit: sel.business_on_permit, ownerOnPermit: sel.owner_on_permit, email: sel.email, uploadedAt: `${mediumDate(sel.uploaded_at)} ${clock(sel.uploaded_at)}`,
          fileName: sel.file_name, size: sel.size_bytes, url: sel.file_key && canDecide ? signedFileUrl(sel.id, Date.now(), "permit") : null,
          same, inPerson: !!sel.in_person_check_at, reverify: v.identity_status === "reverification_needed",
          checklist: (sel.checklist as { checks?: Record<string, boolean>; typed_no?: string; typed_exp?: string } | null) ?? null,
          decided: open ? null : { by: sel.reviewer, at: sel.reviewed_at ? `${mediumDate(sel.reviewed_at)} ${clock(sel.reviewed_at)}` : null, reason: reasonLabel, note: sel.review_note },
        }}
        canDecide={canDecide && open}
        reasons={reasons.sort((a, b) => order(a.code) - order(b.code))}
        nextHref={qs({})}
      />
    );
  }

  return (
    <AppShell user={user} active="/admin/compliance">
      <div className="ph"><div><h1>Compliance Review</h1><p>Verify uploaded business permits. Approved permits are auto-flagged as expired by the nightly check.</p></div></div>
      {!canDecide && <div className="alert a-info" role="note"><Icon name="eye" /><div><b>Read-only</b>Permit decisions are made by the Compliance Officer.</div></div>}
      <section className="card" style={{ overflow: "hidden" }}>
        <nav className="tabs" aria-label="Permit filter">
          {QUEUE_TABS.map((t) => {
            const n = t.k === "pending" ? counts.pending : t.k === "expiring" ? counts.expiring : t.k === "expired" ? counts.expired : t.k === "missing" ? counts.missing : null;
            return <Link key={t.k} className={t.k === tab ? "on" : ""} href={`/admin/compliance?tab=${t.k}`} aria-current={t.k === tab ? "page" : undefined}>
              {t.label}{n !== null && <span className="n" style={TAB_N_STYLE[t.k]}>{n}</span>}</Link>;
          })}
        </nav>
        <form className="card-h" action="/admin/compliance">
          <input type="hidden" name="tab" value={tab} />
          <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" style={{ height: 38 }} name="q" defaultValue={search} placeholder="Search vendor, business or permit number" aria-label="Search permits" /></div>
          <span className="small muted">{tab === "pending" ? "Oldest first" : tab === "expiring" || tab === "expired" ? "Soonest first" : tab === "missing" ? "By vendor ID" : "Newest first"}</span>
        </form>
        <div className="card-b" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(380px,1fr))", gap: 20, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }} aria-label="Permits">
            {tab !== "missing" && rows.length === 0 && <span className="muted small">Nothing here.</span>}
            {rows.map((r) => {
              const [st, badge] = PERMIT_STATUS[r.live_status] ?? [r.live_status, "b-gray"];
              const on = sel?.id === r.id;
              return (
                <Link key={r.id} href={qs({ id: r.id })} className={`pi${on ? " sel" : ""}`} data-permit={r.id} aria-current={on ? "true" : undefined}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, border: `1px solid ${on ? "#2563EB" : "#F1F5F9"}`, borderRadius: 10, background: on ? "#EFF6FF" : "#fff", textDecoration: "none" }}>
                  <span className="ico ico-blue"><Icon name="file" /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ color: "#1E293B", display: "block" }}>Vendor {r.vendor_id} · {r.business_name}</b>
                    <span className="small muted">Submitted {shortDate(r.uploaded_at)} · Exp {mediumDate(r.expires_on)}{r.in_person_check_at ? " · In-person check" : ""}</span>
                    {tab === "pending" && <span className="small" style={{ display: "block", color: "#92400E" }}><Live kind="waiting" value={r.uploaded_at} /></span>}
                    {(tab === "expiring" || tab === "expired") && <span className="small" style={{ display: "block", color: "#9A3412" }}><Live kind="expiring" value={r.expires_on} /></span>}
                  </div>
                  <span className={`badge ${badge}`}>{st}</span>
                </Link>
              );
            })}
            {tab === "missing" && missing.length === 0 && <span className="muted small">Every vendor with a lease has a permit on file.</span>}
            {missing.map((m) => (
              <div key={m.id} className="pi" data-vendor={m.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, border: "1px solid #F1F5F9", borderRadius: 10 }}>
                <span className="ico ico-red"><Icon name="warn" /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ color: "#1E293B", display: "block" }}>Vendor {m.id} · {m.business_name}</b>
                  <span className="small muted">Unit {m.unit} · no permit on file{m.permit_due ? ` · conditional, permit due ${mediumDate(m.permit_due)}` : ""}</span>
                  {m.permit_due && <span className="small" style={{ display: "block", color: "#9A3412" }}><Live kind="due" value={m.permit_due} /></span>}
                </div>
                <span className="badge b-red">Missing</span>
              </div>
            ))}
          </div>
          {tab !== "missing" && (detail ?? <div className="muted small" style={{ padding: 20 }}>Select a permit to review it.</div>)}
        </div>
      </section>
    </AppShell>
  );
}

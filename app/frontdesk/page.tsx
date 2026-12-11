// Screen AG, Front Desk Vendor Lookup (03 8.7; access labels from screen AO and 03 10.5 step 4). Read-only.
// Every lookup is logged and limited to 30 per minute. Balances, payments and lease amounts are never shown.
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { audit } from "@/lib/audit";
import { lookupVendor, type Lookup } from "@/lib/frontdesk";
import { requirePage } from "@/lib/guard";
import { allow } from "@/lib/rate-limit";
import { ROLE_LABEL } from "@/lib/rbac";
import { clientIp } from "@/lib/session";
import { clock } from "@/lib/time";

export const metadata = { title: "RentTrack — Vendor Lookup" };

const BADGE: Record<string, [string, string]> = { allowed: ["Access: allowed", "b-green"], setup: ["Access: setup only", "b-yellow"], suspended: ["Access: suspended", "b-red"] };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePage("/frontdesk");
  const query = ((await searchParams).q ?? "").trim();
  let result: Lookup | null = null;
  let limited = false;
  if (query) {
    limited = !allow("frontdesk", String(user.userId), 30, 60_000);
    if (!limited) {
      result = await lookupVendor(query);
      await audit({ actorId: user.userId, action: "FRONTDESK_LOOKUP", entity: result.found ? result.id : `"${query.slice(0, 40)}"`, ip: await clientIp(),
        after: { access: result.found ? result.access : "not found" } });
    }
  }
  return (
    <AppShell user={user} active="/frontdesk">
      <div style={{ maxWidth: 900, display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ro"><Icon name="eye" /><b>Read-only · Phase 2.</b> Verify identity and permit status only. Every lookup is logged · limit 30 per minute.</div>
        <div className="ph"><div><h1>Vendor Lookup</h1><p>Scan the vendor&apos;s ID card or type their vendor ID or unit number.</p></div></div>
        <form className="card card-b" style={{ display: "flex", gap: 10 }} method="get">
          <div className="inwrap" style={{ flex: 1 }}><span className="lead"><Icon name="search" /></span><input className="input has-lead" name="q" defaultValue={query} aria-label="Vendor ID or unit" autoComplete="off" /></div>
          <button className="btn btn-primary" type="submit">Verify</button></form>
        {limited && <div className="alert a-warn" role="alert"><Icon name="warn" /><div><b>Too many lookups</b>You can look up 30 vendors a minute. Wait a moment and try again.</div></div>}
        {result && result.found && result.access !== "denied" && (
          <section className="card card-b" style={{ display: "flex", gap: 20, alignItems: "flex-start", ...(result.access === "allowed" ? { borderColor: "#86EFAC", background: "#F0FDF4" } : result.access === "suspended" ? { borderColor: "#FECACA", background: "#FEF2F2" } : { borderColor: "#FDE68A", background: "#FEFCE8" }) }} aria-label="Lookup result">
            <div style={{ width: 96, height: 112, borderRadius: 10, background: "#F1F5F9", border: "1px solid #E2E8F0", display: "flex", alignItems: "center", justifyContent: "center", color: "#94A3B8", flex: "none" }}><Icon name="user" size="lg" /></div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><h2>{result.name} · {result.id}</h2>
                <span className={`badge ${BADGE[result.access][1]}`} style={{ height: 28, fontSize: 12 }} data-access={result.access}>{BADGE[result.access][0]}</span></div>
              <span>{result.line}{result.contact ? ` · contact: ${result.contact}` : ""}</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{result.permit && <span className="badge b-green"><span className="dot" />{result.permit}</span>}{result.lease && <span className="badge b-blue">{result.lease}</span>}</div>
              <span className="small muted">Checked {clock(new Date())} by {ROLE_LABEL[user.role]} · logged</span></div>
          </section>
        )}
        {result && (!result.found || result.access === "denied") && (
          <section className="card card-b" style={{ display: "flex", gap: 14, alignItems: "center", borderColor: "#FECACA", background: "#FEF2F2" }} aria-label="Lookup result">
            <span className="ico ico-red"><Icon name="xcircle" /></span>
            <div style={{ flex: 1 }}><b style={{ color: "#991B1B", fontSize: 15 }} data-access="denied">Not authorized{result.found ? ` — ${result.id} ${result.name}` : ""}</b>
              <p className="small" style={{ color: "#991B1B" }}>{result.found ? result.reason : "Contact the property office."}</p></div></section>
        )}
        <p className="small muted">Balances, payments and lease amounts are never shown on this screen.</p>
      </div>
    </AppShell>
  );
}

// Left panel of the login page (screen A).
import { Icon } from "../Icon";

export function AuthAside() {
  return (
    <aside style={{ flex: "1 1 420px", background: "#0F172A", color: "#CBD5E1", padding: "48px clamp(24px,5vw,72px)", display: "flex", flexDirection: "column", gap: 40, justifyContent: "space-between" }}>
      <div className="brand" style={{ padding: 0 }}><div className="logo"><Icon name="building" /></div>Rent<span>Track</span></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 460 }}>
        <h1 style={{ color: "#fff", fontSize: 30, lineHeight: 1.2, letterSpacing: "-.025em" }}>Every unit, permit and peso — in one traceable workflow.</h1>
        <p style={{ fontSize: 16, lineHeight: 1.6, color: "#94A3B8" }}>Commercial space allocation, ledger and compliance management for property teams and their vendors.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span className="ico" style={{ background: "rgba(37,99,235,.2)", color: "#93C5FD" }}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
            </span><span>Live occupancy with conflict-free assignment</span></div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span className="ico" style={{ background: "rgba(22,163,74,.2)", color: "#86EFAC" }}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5" /><path d="m9 14 2 2 4-4" /></svg>
            </span><span>Permit review with automatic expiry flags</span></div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span className="ico" style={{ background: "rgba(234,179,8,.18)", color: "#FDE68A" }}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M10 17V7h3a3 3 0 0 1 0 6h-3M8 9.5h8M8 11.5h8" /></svg>
            </span><span>Append-only ledger: Balance = Σ Charges − Σ Payments</span></div>
        </div>
      </div>
      <p style={{ fontSize: 12, color: "#94A3B8" }}>Naga College Foundation · CSFE4 · Group 4</p>
    </aside>
  );
}

/** Small centered card used by the forgot and reset password pages (AB, AC). */
export function AuthCardPage({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#F1F5F9", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 380 }}>{children}</div>
    </div>
  );
}

export function BrandHeading() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
      <div className="logo"><Icon name="building" /></div>Rent<span style={{ color: "#2563EB" }}>Track</span>
    </div>
  );
}

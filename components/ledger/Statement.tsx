// Statement of Account table (Vendor-Ledger.dc.html), used by the vendor's My Ledger and the staff vendor ledger.
import type { StatementLine } from "@/lib/ledger";
import { peso } from "@/lib/money";
import { mediumDate } from "@/lib/time";

const fmt = (d: string) => mediumDate(d).replace(/ (\d),/, " 0$1,");

export function Statement({ lines, charges, payments, balance, asOf, unit }: { lines: StatementLine[]; charges: number; payments: number; balance: number; asOf: string; unit: string | null }) {
  return (
    <section className="card">
      <div className="card-h" style={{ alignItems: "flex-end" }}><div><h2>Statement of Account</h2><span className="small muted">As of {asOf}{unit ? ` · Unit ${unit}` : ""}</span></div>
        <div style={{ textAlign: "right" }}><span className="label">Net outstanding balance</span><div className="kpi-val" style={{ color: balance > 0 ? "#DC2626" : "#15803D", marginTop: 6 }}>{peso(balance)}</div></div></div>
      {lines.length === 0 ? (
        <div className="card-b"><div style={{ border: "1px dashed #CBD5E1", borderRadius: 10, padding: 24, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <b style={{ color: "#1E293B" }}>No transactions yet</b><span className="small muted">Your first rent charge appears when a unit is assigned to you.</span></div></div>
      ) : (
        <div className="tw"><table className="t"><thead><tr><th>Date</th><th>Description</th><th>Reference</th><th className="r">Debit (charge)</th><th className="r">Credit (payment)</th><th className="r">Running balance</th></tr></thead><tbody>
          {lines.map((l) => {
            const red = l.overdue;
            const credit = l.credit === null ? null : l.credit;
            return <tr key={l.key} className={red ? "flag" : undefined} data-entry={l.reference}>
              <td>{fmt(l.date)}</td>
              <td><b style={red ? { color: "#B91C1C" } : undefined}>{l.description}</b>{red && <> <span className="badge b-red">Overdue</span></>}
                {l.note && <div className="small muted">{l.kind === "charge" ? l.note : `“${l.note}”`}</div>}</td>
              <td className="muted">{l.reference}{l.kind === "reversal" && <> <span className="badge b-orange">Reversal</span></>}{l.kind === "waiver" && <> <span className="badge b-blue">Waiver</span></>}</td>
              <td className="r" style={red ? { color: "#B91C1C" } : undefined}>{l.debit === null ? <span className="muted">—</span> : peso(l.debit)}</td>
              <td className="r" style={credit !== null ? { color: credit < 0 ? "#B91C1C" : "#15803D", fontWeight: 600 } : undefined}>{credit === null ? <span className="muted">—</span> : credit < 0 ? `−${peso(-credit)}` : peso(credit)}</td>
              <td className="r"><b style={red ? { color: "#B91C1C" } : undefined}>{peso(l.running)}</b></td></tr>;
          })}
        </tbody></table></div>
      )}
      <div className="pager"><span>Σ Charges {peso(charges)} − Σ Payments {peso(payments)} = <b style={{ color: "#1E293B" }}>{peso(balance)}</b></span><span>{lines.length} {lines.length === 1 ? "entry" : "entries"}</span></div>
    </section>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { flashNext } from "@/components/Toaster";
import type { InvoiceRow } from "@/lib/billing";
import { periodLabel } from "@/lib/ledger-format";
import { peso } from "@/lib/money";
import { shortDate } from "@/lib/time";

function months(around: string) {
  const [y, m] = around.split("-").map(Number);
  return [-2, -1, 0, 1, 2].map((i) => { const d = new Date(Date.UTC(y, m - 1 + i, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; });
}

export function GenerateWizard({ initialPeriod }: { initialPeriod: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [period, setPeriod] = useState(initialPeriod);
  const [data, setData] = useState<{ due: string; rows: InvoiceRow[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function review() {
    setBusy(true); setError("");
    const res = await fetch(`/api/billing/preview?period=${period}`);
    const d = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok || !d) { setError(d?.error ?? "Couldn't load the vendors. Try again."); return; }
    setData(d); setPicked(new Set(d.rows.filter((r: InvoiceRow) => r.eligible).map((r: InvoiceRow) => r.vendorId))); setStep(2);
  }
  async function generate() {
    setBusy(true); setError("");
    const res = await fetch("/api/billing/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ period, vendorIds: [...picked] }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(d.error ?? "Invoices weren't posted. Try again."); return; }
    flashNext({ kind: "success", title: `${d.posted} ${d.posted === 1 ? "invoice" : "invoices"} posted`, body: d.posted ? `${peso(d.total)} added to vendor ledgers. Vendors were notified.` : "Every selected charge was already posted. Nothing was added." });
    router.push(`/admin/billing?period=${period}`); router.refresh();
  }

  const rows = data?.rows ?? [];
  const eligible = rows.filter((r) => r.eligible);
  const skipped = rows.filter((r) => !r.eligible);
  const sel = eligible.filter((r) => picked.has(r.vendorId));
  const total = sel.reduce((t, r) => t + r.rent, 0);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const stepCls = (n: number) => `step ${step > n ? "done" : step === n ? "on" : ""}`;

  return (
    <>
      <div className="ph"><div><h1>Generate Invoices · {periodLabel(period, true)}</h1><p>Posts one base-rent charge per active lease. Running it twice skips charges already posted.</p></div></div>
      <div className="card card-b"><div className="steps">
        <div className={stepCls(1)}><i>{step > 1 ? "✓" : 1}</i>Choose period</div><span className="sline" />
        <div className={stepCls(2)}><i>{step > 2 ? "✓" : 2}</i>Review vendors</div><span className="sline" />
        <div className={stepCls(3)}><i>3</i>Confirm &amp; post</div></div></div>
      {error && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Something went wrong</b>{error}</div></div>}

      {step === 1 && <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 520 }}>
        <div className="field"><label htmlFor="gp">Billing period<span className="req" aria-hidden="true">*</span></label>
          <select id="gp" className="input" value={period} onChange={(e) => setPeriod(e.target.value)}>{months(initialPeriod).map((m) => <option key={m} value={m}>{periodLabel(m, true)}</option>)}</select></div>
        <div style={{ display: "flex", gap: 10 }}><Link className="btn btn-secondary" href="/admin/billing">Cancel</Link><button className="btn btn-primary" type="button" disabled={busy} onClick={review}>{busy && <span className="spin" />}Review vendors</button></div>
      </section>}

      {step >= 2 && data && <>
        {skipped.length > 0 && <div className="alert a-warn"><Icon name="warn" /><div><b>{skipped.length} {skipped.length === 1 ? "vendor" : "vendors"} skipped automatically</b>
          {skipped.map((r) => `${r.name} (${r.note === "Already posted" ? `already has a ${periodLabel(period, true).split(" ")[0]} charge` : r.note === "Starts later" ? "lease starts after the due date" : "lease ends before the due date"})`).join(" · ")}</div></div>}
        <section className="card">
          <div className="card-h">{step === 2
            ? <label className="check"><input type="checkbox" checked={sel.length === eligible.length && eligible.length > 0} onChange={(e) => setPicked(new Set(e.target.checked ? eligible.map((r) => r.vendorId) : []))} />Select all eligible ({eligible.length})</label>
            : <b>Ready to post</b>}
            <span className="small muted">{step === 2 ? "Uncheck a vendor to leave them out of this run" : `Due ${shortDate(data.due)} · charges can't be edited after posting`}</span></div>
          <div className="tw"><table className="t"><thead><tr><th></th><th>Vendor</th><th>Unit</th><th className="r">Base rent</th><th className="r">Utilities</th><th className="r">Total</th><th>Note</th></tr></thead><tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted">No leases in this period.</td></tr>}
            {(step === 3 ? sel : rows).map((r) => r.eligible ? (
              <tr key={r.vendorId} data-vendor={r.vendorId}><td><input type="checkbox" checked={picked.has(r.vendorId)} disabled={step === 3} onChange={() => toggle(r.vendorId)} aria-label={`Include ${r.name}`} /></td>
                <td><b>{r.name}</b></td><td>{r.units}</td><td className="r">{peso(r.rent)}</td><td className="r">{peso(r.utilities)}</td><td className="r"><b>{peso(r.rent + r.utilities)}</b></td>
                <td>{r.delinquent ? <span className="badge b-red">Delinquent</span> : r.endsInPeriod ? <span className="badge b-orange">Lease ends {shortDate(r.endsInPeriod)}</span> : "—"}</td></tr>
            ) : (
              <tr key={r.vendorId} style={{ opacity: 0.55 }} data-vendor={r.vendorId}><td><input type="checkbox" disabled aria-label={`${r.name} skipped`} /></td><td><b>{r.name}</b></td><td>{r.units}</td>
                <td className="r">—</td><td className="r">—</td><td className="r">—</td><td><span className="badge b-gray">{r.note}</span></td></tr>
            ))}
          </tbody></table></div>
          <div className="modal-f" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <b style={{ color: "#1E293B", fontSize: 15 }}>{sel.length} {sel.length === 1 ? "invoice" : "invoices"} · {peso(total)} total</b>
            <div style={{ display: "flex", gap: 10 }}><button className="btn btn-secondary" type="button" onClick={() => setStep(step - 1)}>Back</button>
              {step === 2
                ? <button className="btn btn-primary" type="button" disabled={!sel.length} onClick={() => setStep(3)}>Continue to confirm</button>
                : <button className="btn btn-primary" type="button" disabled={busy || !sel.length} onClick={generate}>{busy && <span className="spin" />}Generate {sel.length} {sel.length === 1 ? "invoice" : "invoices"}</button>}</div></div>
        </section></>}
    </>
  );
}

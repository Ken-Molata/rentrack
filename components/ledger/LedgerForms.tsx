"use client";
// Record Payment modal (screen D), Add Charge drawer (screen O) and the adjustment modal (03 4.5).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { FieldError, FixSummary, Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso } from "@/lib/money";
import { todayISO } from "@/lib/time";
import { adjustmentSchema, chargeSchema, fieldErrors, paymentSchema } from "@/lib/validation";

export type VendorOpt = { id: string; name: string; units: string; balance: number };
type Errs = Record<string, string>;

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, d: await res.json().catch(() => ({})) };
}
const unitText = (u: string) => (u === "—" ? "" : ` · Unit ${u}`);

export function RecordPaymentModal({ vendors, vendorId, onClose }: { vendors: VendorOpt[]; vendorId?: string; onClose: () => void }) {
  const router = useRouter(); const toast = useToast(); const now = useNow();
  const today = todayISO(now);
  const [f, setF] = useState({ vendorId: vendorId ?? "", amount: "", date: today, ref: "", notes: "" });
  const [errs, setErrs] = useState<Errs>({});
  const [busy, setBusy] = useState(false);
  const v = vendors.find((x) => x.id === f.vendorId);
  const amt = Number(f.amount.replace(/,/g, ""));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const fe = fieldErrors(paymentSchema(today), f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = await post("/api/payments", f);
    setBusy(false);
    if (r.ok) { toast({ kind: "success", title: "Payment recorded", body: r.d.message }); onClose(); router.refresh(); return; }
    setErrs(r.d.fields ?? { form: r.d.error ?? "Try again in a moment." });
  }
  const n = Object.keys(errs).filter((k) => k !== "form").length;
  return (
    <form onSubmit={submit} noValidate>
      <Modal id="rp-t" title="Record Payment" sub="Posts a credit to the vendor's ledger. Fields marked * are required." icon="check" tone="blue" maxWidth={540} onClose={onClose} closeButton
        footer={<><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy && <span className="spin" />}{busy ? "Saving…" : "Record Payment"}</button></>}>
        <FixSummary n={n} what="The payment wasn't recorded." />
        {errs.form && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Payment not recorded</b>{errs.form}</div></div>}
        <div className="field"><label htmlFor="pv">Vendor<span className="req" aria-hidden="true">*</span></label>
          <select id="pv" className={`input ${errs.vendorId ? "is-err" : ""}`} value={f.vendorId} onChange={set("vendorId")}>
            <option value="">Select a vendor…</option>{vendors.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.id}){unitText(x.units)}</option>)}</select>
          <FieldError msg={errs.vendorId} />{v && <span className="help">Current balance: <b style={{ color: "#1E293B" }}>{peso(v.balance)}</b></span>}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div className="field"><label htmlFor="pa">Amount (₱)<span className="req" aria-hidden="true">*</span></label>
            <input id="pa" className={`input ${errs.amount ? "is-err" : ""}`} inputMode="decimal" placeholder="0.00" value={f.amount} onChange={set("amount")} />
            <FieldError msg={errs.amount} />{v && !errs.amount && f.amount && amt > v.balance && v.balance >= 0 && <span className="err" style={{ color: "#854D0E" }}>Exceeds balance — the excess is kept as a credit.</span>}</div>
          <div className="field"><label htmlFor="pd">Payment date<span className="req" aria-hidden="true">*</span></label>
            <input id="pd" className={`input ${errs.date ? "is-err" : ""}`} type="date" max={today} value={f.date} onChange={set("date")} /><FieldError msg={errs.date} /></div>
        </div>
        <div className="field"><label htmlFor="pr">Official receipt / reference no.<span className="req" aria-hidden="true">*</span></label>
          <input id="pr" className={`input ${errs.ref ? "is-err" : ""}`} placeholder="e.g. OR-2026-1201" value={f.ref} onChange={set("ref")} /><FieldError msg={errs.ref} /></div>
        <div className="field"><label htmlFor="pn">Notes</label>
          <textarea id="pn" className="input" maxLength={200} placeholder="Optional" value={f.notes} onChange={set("notes")} style={{ minHeight: 64 }} />
          <span className="help" style={{ textAlign: "right" }}>{f.notes.length} / 200</span></div>
        <p className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}><Icon name="lock" size="sm" />Cannot be edited after saving</p>
      </Modal>
    </form>
  );
}

function monthOptions(today: string) {
  const [y, m] = today.split("-").map(Number);
  const out: { value: string; label: string }[] = [];
  for (let i = -3; i <= 1; i++) {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    out.push({ value: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) });
  }
  return out.reverse();
}

export function AddChargeDrawer({ vendors, vendorId, dueDay, onClose }: { vendors: VendorOpt[]; vendorId?: string; dueDay: number; onClose: () => void }) {
  const router = useRouter(); const toast = useToast(); const now = useNow();
  const today = todayISO(now);
  const months = monthOptions(today);
  const period0 = today.slice(0, 7);
  const dueFor = (p: string) => `${p}-${String(dueDay).padStart(2, "0")}`;
  const [f, setF] = useState({ vendorId: vendorId ?? "", type: "base_rent", period: period0, amount: "", dueDate: dueFor(period0), description: "" });
  const [errs, setErrs] = useState<Errs>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF(k === "period" ? { ...f, period: e.target.value, dueDate: dueFor(e.target.value) } : { ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(chargeSchema, f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = await post("/api/charges", f);
    setBusy(false);
    if (r.ok) { toast({ kind: "success", title: "Charge added", body: r.d.message }); onClose(); router.refresh(); return; }
    setErrs(r.d.fields ?? { form: r.d.error ?? "Try again in a moment." });
  }
  return (
    <div className="scrim" style={{ padding: 0, justifyContent: "flex-end", alignItems: "stretch" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="drawer" noValidate aria-labelledby="ac-t" role="dialog" aria-modal="true" onSubmit={submit}>
        <div className="card-h"><h2 id="ac-t">Add Charge</h2><button type="button" aria-label="Close" onClick={onClose} style={{ border: 0, background: "none", color: "#64748B", cursor: "pointer" }}><Icon name="x" /></button></div>
        <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16, flex: 1 }}>
          {errs.form && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Charge not added</b>{errs.form}</div></div>}
          <div className="field"><label htmlFor="cv">Vendor<span className="req" aria-hidden="true">*</span></label>
            <select id="cv" className={`input ${errs.vendorId ? "is-err" : ""}`} value={f.vendorId} onChange={set("vendorId")}>
              <option value="">Select a vendor…</option>{vendors.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.id})</option>)}</select><FieldError msg={errs.vendorId} /></div>
          <div className="field"><label htmlFor="ct">Charge type<span className="req" aria-hidden="true">*</span></label>
            <select id="ct" className="input" value={f.type} onChange={set("type")}>
              <option value="base_rent">Base rent</option><option value="utilities">Utilities</option><option value="late_penalty">Penalty</option><option value="other">Other</option></select></div>
          <div className="field"><label htmlFor="cp">Billing period<span className="req" aria-hidden="true">*</span></label>
            <select id="cp" className={`input ${errs.period ? "is-err" : ""}`} aria-invalid={!!errs.period} value={f.period} onChange={set("period")}>
              {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select><FieldError msg={errs.period} /></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field"><label htmlFor="ca">Amount (₱)<span className="req" aria-hidden="true">*</span></label>
              <input id="ca" className={`input ${errs.amount ? "is-err" : ""}`} inputMode="decimal" value={f.amount} onChange={set("amount")} /><FieldError msg={errs.amount} /></div>
            <div className="field"><label htmlFor="cd">Due date<span className="req" aria-hidden="true">*</span></label>
              <input id="cd" className={`input ${errs.dueDate ? "is-err" : ""}`} type="date" value={f.dueDate} onChange={set("dueDate")} /><FieldError msg={errs.dueDate} /></div></div>
          <div className="field"><label htmlFor="cn">Description</label>
            <textarea id="cn" className="input" style={{ minHeight: 64 }} maxLength={200} placeholder="Shown on the vendor's statement" value={f.description} onChange={set("description")} /><FieldError msg={errs.description} /></div>
          <div className="alert a-info"><Icon name="info" /><div>Charges can&apos;t be edited after saving. Use an adjustment to correct one.</div></div>
        </div>
        <div className="modal-f"><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy && <span className="spin" />}Add Charge</button></div>
      </form>
    </div>
  );
}

export type AdjTarget = { value: string; label: string; max: number };

export function AdjustmentModal({ vendorId, targets, onClose }: { vendorId: string; targets: AdjTarget[]; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const [f, setF] = useState({ vendorId, target: "", amount: "", reason: "" });
  const [errs, setErrs] = useState<Errs>({});
  const [busy, setBusy] = useState(false);
  const t = targets.find((x) => x.value === f.target);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(adjustmentSchema, f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = await post("/api/payments/adjust", f);
    setBusy(false);
    if (r.ok) { toast({ kind: "success", title: "Adjustment posted", body: r.d.message }); onClose(); router.refresh(); return; }
    setErrs(r.d.fields ?? { form: r.d.error ?? "Try again in a moment." });
  }
  return (
    <form onSubmit={submit} noValidate>
      <Modal id="adj-t" title="Post adjustment" sub="Reverses a payment or waives a charge. The original entry stays on the ledger." icon="file" tone="yellow" onClose={onClose} closeButton
        footer={<><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy && <span className="spin" />}Post adjustment</button></>}>
        <FixSummary n={Object.keys(errs).filter((k) => k !== "form").length} what="The adjustment wasn't posted." />
        {errs.form && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Adjustment not posted</b>{errs.form}</div></div>}
        <div className="field"><label htmlFor="aj-e">Entry to adjust<span className="req" aria-hidden="true">*</span></label>
          <select id="aj-e" className={`input ${errs.target ? "is-err" : ""}`} value={f.target} onChange={(e) => { const x = targets.find((y) => y.value === e.target.value); setF({ ...f, target: e.target.value, amount: x ? x.max.toFixed(2) : "" }); }}>
            <option value="">Select a payment or charge…</option>{targets.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select><FieldError msg={errs.target} /></div>
        <div className="field"><label htmlFor="aj-a">Amount (₱)<span className="req" aria-hidden="true">*</span></label>
          <input id="aj-a" className={`input ${errs.amount ? "is-err" : ""}`} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <FieldError msg={errs.amount} />{t && <span className="help">Up to {peso(t.max)}</span>}</div>
        <div className="field"><label htmlFor="aj-r">Reason<span className="req" aria-hidden="true">*</span></label>
          <textarea id="aj-r" className={`input ${errs.reason ? "is-err" : ""}`} style={{ minHeight: 64 }} maxLength={200} placeholder="e.g. Duplicate entry of OR-2026-1118" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /><FieldError msg={errs.reason} /></div>
      </Modal>
    </form>
  );
}

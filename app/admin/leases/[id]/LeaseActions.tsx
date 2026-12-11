"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { FieldError, Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso } from "@/lib/money";
import { mediumDate, todayISO } from "@/lib/time";
import { END_REASONS, endLeaseSchema, fieldErrors, renewSchema } from "@/lib/validation";

type Props = { id: number; unit: string; business: string; end: string; rent: string; balance: number };

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, status: res.status, d: await res.json().catch(() => ({})) };
}

export function LeaseActions(p: Props) {
  const [open, setOpen] = useState<"renew" | "end" | null>(null);
  return (
    <div style={{ display: "flex", gap: 10 }}>
      <button className="btn btn-secondary" type="button" onClick={() => setOpen("renew")}>Renew lease</button>
      <button className="btn btn-danger" type="button" onClick={() => setOpen("end")}>End Assignment</button>
      {open === "renew" && <RenewModal {...p} onClose={() => setOpen(null)} />}
      {open === "end" && <EndModal {...p} onClose={() => setOpen(null)} />}
    </div>
  );
}

function RenewModal(p: Props & { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ end: `${Number(p.end.slice(0, 4)) + 1}${p.end.slice(4)}`, rent: p.rent });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [server, setServer] = useState<{ title: string; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setServer(null);
    const fe = fieldErrors(renewSchema(p.end), f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = await postJson(`/api/leases/${p.id}/renew`, f);
    setBusy(false);
    if (r.ok) { toast({ kind: "success", title: "Lease renewed", body: `Unit ${p.unit} now ends ${mediumDate(f.end)}.` }); p.onClose(); router.refresh(); return; }
    if (r.d.fields) setErrs(r.d.fields);
    else setServer({ title: r.d.title ?? "Lease not renewed", error: r.d.error ?? "Try again in a moment." });
  }
  return (
    <Modal id="rn-t" title={`Renew lease for Unit ${p.unit}?`} sub={`${p.business} · current end ${mediumDate(p.end)}`} icon="calendar" tone="blue" onClose={p.onClose} closeButton
      footer={<><button className="btn btn-secondary" type="button" onClick={p.onClose}>Cancel</button><button className="btn btn-primary" type="button" disabled={busy} onClick={submit}>{busy && <span className="spin" />}Renew lease</button></>}>
      {server && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>{server.title}</b>{server.error}</div></div>}
      <div className="field"><label htmlFor="rn-e">New end date<span className="req" aria-hidden="true">*</span></label>
        <input id="rn-e" type="date" className={`input ${errs.end ? "is-err" : ""}`} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /><FieldError msg={errs.end} /></div>
      <div className="field"><label htmlFor="rn-r">Monthly rent (₱)<span className="req" aria-hidden="true">*</span></label>
        <input id="rn-r" className={`input ${errs.rent ? "is-err" : ""}`} value={f.rent} onChange={(e) => setF({ ...f, rent: e.target.value })} /><FieldError msg={errs.rent} /></div>
    </Modal>
  );
}

function EndModal(p: Props & { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const [f, setF] = useState({ effective: todayISO(now), reason: END_REASONS[0] as string, notes: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const today = todayISO(now);
  async function submit() {
    const fe = fieldErrors(endLeaseSchema(today, mediumDate(today)), f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = await postJson(`/api/leases/${p.id}/end`, f);
    setBusy(false);
    if (r.ok) {
      toast({ kind: "success", title: "Assignment ended", body: r.d.endedNow ? `Unit ${p.unit} is now Available.` : `Unit ${p.unit} becomes Available on ${mediumDate(f.effective)}.` });
      p.onClose(); router.refresh(); return;
    }
    if (r.d.fields) setErrs(r.d.fields);
    else toast({ kind: "error", title: r.d.title ?? "Assignment not ended", body: r.d.error ?? "Try again in a moment." });
  }
  return (
    <Modal id="end-t" title={`End assignment for Unit ${p.unit}?`} sub="The unit becomes Available on the effective date. Any unpaid balance stays on the vendor's ledger." icon="warn" tone="red" onClose={p.onClose}
      footer={<><button className="btn btn-secondary" type="button" onClick={p.onClose}>Cancel</button><button className="btn btn-danger" type="button" disabled={busy} onClick={submit}>{busy && <span className="spin" />}End Assignment</button></>}>
      <div className="field"><label htmlFor="ed">Effective date<span className="req" aria-hidden="true">*</span></label>
        <input id="ed" type="date" className={`input ${errs.effective ? "is-err" : ""}`} aria-invalid={!!errs.effective} value={f.effective} onChange={(e) => setF({ ...f, effective: e.target.value })} /><FieldError msg={errs.effective} /></div>
      <div className="field"><label htmlFor="rs">Reason<span className="req" aria-hidden="true">*</span></label>
        <select id="rs" className={`input ${errs.reason ? "is-err" : ""}`} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>
          {END_REASONS.map((r) => <option key={r}>{r}</option>)}</select><FieldError msg={errs.reason} /></div>
      <div className="field"><label htmlFor="nt">Notes</label>
        <textarea id="nt" className="input" style={{ minHeight: 64 }} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /><FieldError msg={errs.notes} /></div>
      {p.balance > 0 && <div className="alert a-warn"><Icon name="warn" /><div><b>Balance {peso(p.balance)} unpaid.</b>Vendor stays Delinquent.</div></div>}
    </Modal>
  );
}

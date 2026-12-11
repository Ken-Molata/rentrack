"use client";
// Screen AR interactions: the hold card with its live countdown (03 4.8 step 3), the proof form with live checks and
// "N items left to fix" (4.9 step 2), and the vendor's submissions. The server checks everything again.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { useToast } from "@/components/Toaster";
import { peso } from "@/lib/money";
import { itemsLeft, proofErrors, type ProofErrors, type ProofForm, type ProofOption } from "@/lib/proof-rules";
import { holdLeft, relativePast, shortDate, stampLabel, todayISO } from "@/lib/time";

export type VendorProof = { id: number; what: string; amount: number; ref: string; paid: string; sent: string; status: "pending" | "accepted" | "rejected"; reason: string | null; note: string | null };
type Hold = { id: number; unit: string; fee: number; until: string; status: string };

const EMPTY: ProofForm = { purpose: "", amount: "", date: "", ref: "", note: "" };
const ST: Record<VendorProof["status"], [string, string, string]> = {
  pending: ["Pending review", "b-yellow", "ico-yellow"], accepted: ["Accepted", "b-green", "ico-green"], rejected: ["Rejected", "b-red", "ico-red"],
};

function holdCard(h: Hold, now: number, lastRejected: boolean) {
  const past = new Date(h.until).getTime() <= now;
  const when = stampLabel(h.until, now);
  if (h.status === "confirmed") return { bg: "#15803D", label: "Reservation confirmed", big: "Confirmed", sub: "The leasing office will contact you to sign the lease.", chip: `Unit ${h.unit} is yours` };
  if (h.status === "proof_in_review") return { bg: "#1E3A8A", label: "Proof under review · hold paused", big: "In review", sub: "Your unit stays held until staff decide, even past the deadline.", chip: "Usually within 1 working day" };
  if (h.status === "lapsed" || h.status === "cancelled" || past) {
    return { bg: "#334155", label: "Hold expired", big: "Released", sub: `No accepted payment by ${when}. Unit ${h.unit} is open to others again. Ask the leasing office for a new reservation.`, chip: "You can still reserve if it is free" };
  }
  return { bg: "#B91C1C", label: "Pay and upload proof within", big: holdLeft(h.until, now), sub: `Hold ends ${when}. If no accepted proof by then, Unit ${h.unit} opens to other applicants.`,
    chip: lastRejected ? "Last proof was rejected · submit a new one" : "Pay at the property office, then upload your receipt" };
}

export function ProofsClient({ hold, proofs, options, today: _today }: { hold: Hold | null; proofs: VendorProof[]; options: ProofOption[]; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const today = todayISO(now);
  const [f, setF] = useState<ProofForm>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [server, setServer] = useState<ProofErrors>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const opt = options.find((o) => o.value === f.purpose);
  const all = { ...proofErrors(f, opt, file ? { name: file.name, size: file.size } : null, today, proofs.map((p) => p.ref)), ...server };
  const shown: ProofErrors = {};
  for (const k of Object.keys(all) as (keyof ProofErrors)[]) if (touched[k] || server[k]) shown[k] = all[k];
  const n = Object.keys(all).length;
  const touch = (k: string) => setTouched((t) => ({ ...t, [k]: true }));
  const set = (k: keyof ProofForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF({ ...f, [k]: e.target.value }); touch(k);
    if (server[k as keyof ProofErrors]) { const c = { ...server }; delete c[k as keyof ProofErrors]; setServer(c); }
  };
  const cls = (k: keyof ProofErrors) => `input${shown[k] ? " is-err" : touched[k] && !all[k] ? " is-ok" : ""}`;
  const err = (k: keyof ProofErrors) => shown[k] ? <span className="err"><Icon name="alert" />{shown[k]}</span> : null;

  const resProofs = proofs.filter((p) => p.what.startsWith("Reservation fee"));
  const card = hold ? holdCard(hold, now, resProofs[0]?.status === "rejected") : null;
  const pending = proofs.filter((p) => p.status === "pending").length;
  const rejected = proofs.filter((p) => p.status === "rejected").length;
  const proofNote = pending ? `${pending} waiting for staff review` : rejected ? `${rejected} rejected · see the reason below` : proofs.length ? "All reviewed" : "None yet";

  async function submit() {
    setTouched({ purpose: true, amount: true, date: true, ref: true, file: true });
    if (n) return;
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file!);
    for (const [k, v] of Object.entries(f)) fd.append(k, v);
    const r = await fetch("/api/proofs", { method: "POST", body: fd }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was sent. Try again." };
    setBusy(false);
    if (r?.status === 201) {
      toast({ kind: "success", title: "Proof submitted", body: d.message });
      setF(EMPTY); setFile(null); setTouched({}); setServer({});
      router.refresh();
      return;
    }
    if (d.fields) { setServer(d.fields); return; }
    toast({ kind: "error", title: d.title ?? "Not sent", body: d.error });
  }

  return (
    <>
      <div><h1>Payments &amp; Proofs</h1><p className="muted" style={{ marginTop: 4 }}>Pay at the property office or by bank deposit, then upload your receipt here. Staff check it and post it to your ledger.</p></div>

      <div className="bento">
        {hold && card && (
          <div className="bt span2 rows2" style={{ background: card.bg, color: "#fff" }} data-hold={hold.status}>
            <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: "rgba(255,255,255,.09)" }} />
            <div className="row"><span className="lb">Unit {hold.unit} reservation</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="clock" /></span></div>
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="sub" data-hold-label>{card.label}</span><div className="big" suppressHydrationWarning>{card.big}</div>
              <span className="sub" suppressHydrationWarning>{card.sub}</span><span className="chip" style={{ background: "rgba(255,255,255,.16)" }}>{card.chip}</span></div>
          </div>
        )}
        {hold && (
          <div className="bt span2" style={{ background: "#FFFFFF", color: "#1E293B", border: "1px solid #E2E8F0" }}>
            <div className="row"><span className="lb" style={{ color: "#64748B" }}>Reservation fee</span><span className="ico-w" style={{ background: "#EFF6FF", color: "#2563EB" }}><Icon name="file" /></span></div>
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{peso(hold.fee)}</div>
              <span className="sub" style={{ color: "#64748B" }}>One month of rent · credited to your deposit when the lease is signed</span></div>
          </div>
        )}
        <div className={`bt ${hold ? "span2" : "span2"}`} style={{ background: "#FFFFFF", color: "#1E293B", border: "1px solid #E2E8F0" }}>
          <div className="row"><span className="lb" style={{ color: "#64748B" }}>Proofs submitted</span><span className="ico-w" style={{ background: "#F0FDF4", color: "#16A34A" }}><Icon name="upload" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid" data-tile="proofs">{proofs.length}</div><span className="sub" style={{ color: "#64748B" }}>{proofNote}</span></div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(360px,1fr))", gap: 20, alignItems: "start" }}>
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 16 }} aria-label="Upload proof of payment">
          <div><h2>Upload proof of payment</h2><p className="small muted" style={{ marginTop: 4 }}>All fields are required except the note. Type the details exactly as printed on your receipt.</p></div>
          <div className="field"><label htmlFor="pp-for">Payment for<span className="req">*</span></label>
            <select id="pp-for" className={cls("purpose")} value={f.purpose} onChange={set("purpose")} onBlur={() => touch("purpose")}>
              <option value="">Choose…</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>{err("purpose")}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 14 }}>
            <div className="field"><label htmlFor="pp-amt">Amount paid (₱)<span className="req">*</span></label>
              <input id="pp-amt" className={cls("amount")} inputMode="decimal" placeholder="0.00" value={f.amount} onChange={set("amount")} onBlur={() => touch("amount")} />{err("amount")}</div>
            <div className="field"><label htmlFor="pp-date">Date paid<span className="req">*</span></label>
              <input id="pp-date" className={cls("date")} type="date" max={today} value={f.date} onChange={set("date")} onBlur={() => touch("date")} />{err("date")}</div>
          </div>
          <div className="field"><label htmlFor="pp-ref">Receipt or deposit reference no.<span className="req">*</span></label>
            <input id="pp-ref" className={cls("ref")} placeholder="e.g. OR-2026-1210" value={f.ref} onChange={set("ref")} onBlur={() => touch("ref")} autoComplete="off" />{err("ref")}</div>
          <div className="field"><span className="flabel">Photo or scan of the receipt<span className="req">*</span></span>
            <div className={`drop${file && !all.file ? " is-ok" : shown.file ? " is-err" : ""}`} style={{ padding: "20px 16px" }}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const fl = e.dataTransfer.files?.[0]; if (fl) { setFile(fl); touch("file"); } }}>
              <span className="ico ico-blue"><Icon name="upload" /></span>
              <b style={{ color: "#1E293B" }}>{file ? `${file.name} · ${(file.size / 1048576).toFixed(1)} MB` : "Drag your receipt here"}</b>
              <span className="small muted">PDF, PNG or JPEG · 5 MB max · all corners visible</span>
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => fileRef.current?.click()} onBlur={() => touch("file")}>{file ? "Replace file" : shown.file ? "Try again" : "Choose file"}</button>
              <input ref={fileRef} type="file" hidden aria-label="Receipt file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                onChange={(e) => { const fl = e.target.files?.[0] ?? null; setFile(fl); touch("file"); if (server.file) { const c = { ...server }; delete c.file; setServer(c); } e.target.value = ""; }} />
            </div>{err("file")}</div>
          <div className="field"><label htmlFor="pp-note">Note to staff</label>
            <textarea id="pp-note" className="input" maxLength={200} value={f.note} onChange={set("note")} placeholder="Optional" rows={2} /></div>
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12 }}>
            {n > 0 && <span className="small" style={{ color: "#B45309" }} data-left>{itemsLeft(n)}</span>}
            <button className="btn btn-primary" type="button" onClick={submit} disabled={n > 0 || busy}>{busy && <span className="spin" />}Submit for review</button>
          </div>
        </section>

        <section className="card"><div className="card-h"><h2>My submissions</h2><span className="small muted">Newest first</span></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {proofs.length === 0 && <span className="small muted">No proofs sent yet.</span>}
            {proofs.map((p) => {
              const [label, badge, ico] = ST[p.status];
              return (
                <div key={p.id} data-proof={p.ref} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, border: "1px solid #F1F5F9", borderRadius: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className={`ico ${ico}`}><Icon name="file" /></span>
                    <div style={{ flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B", display: "block" }}>{p.what} · {peso(p.amount)}</b>
                      <span className="small muted" suppressHydrationWarning>{p.ref} · paid {shortDate(p.paid, now)} · sent {relativePast(p.sent, now).replace(/^Y/, "y")}</span></div>
                    <span className={`badge ${badge}`}><span className="dot" />{label}</span>
                  </div>
                  {p.status === "pending" && <span className="okmsg"><Icon name="check" size="sm" />Received. Staff will check it against your receipt and post it to your ledger.</span>}
                  {p.status === "rejected" && p.reason && <div className="alert a-error"><Icon name="alert" /><div><b>{p.reason}</b>{p.note ? `${p.note} ` : ""}Fix it and submit a new proof using the form.</div></div>}
                </div>
              );
            })}
          </div></section>
      </div>
    </>
  );
}

"use client";
// Screen AS interactions: holds with live time left, the proof queue, the selected proof with the submission vs
// receipt table, Accept and post to ledger, and Reject with a preset reason (03 4.8, 4.9). Times refresh every 30 s.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso, pesoWhole } from "@/lib/money";
import { holdLeft, mediumDate, relativePast, stampLabel } from "@/lib/time";

export type FinanceProof = {
  id: number; vendor: string; vid: string; what: string; purpose: string; amount: number; paid: string; ref: string; sent: string;
  status: "pending" | "accepted" | "rejected"; flag: { text: string; detail: string } | null; unit: string | null;
  fileName: string | null; hasFile: boolean; url: string | null; before: string; after: string; vnote: string | null;
  reason: string | null; staffNote: string | null;
};
export type FinanceHold = { id: number; unit: string; vendor: string; fee: number; until: string; status: string; closedAt: string | null };

const LAB: Record<FinanceProof["status"], [string, string]> = { pending: ["Pending review", "b-yellow"], accepted: ["Accepted · posted", "b-green"], rejected: ["Rejected", "b-gray"] };

function holdRow(h: FinanceHold, now: number) {
  const past = new Date(h.until).getTime() <= now;
  if (h.status === "confirmed") return { left: "n/a", status: "Confirmed · lease signing next", badge: "b-green" };
  if (h.status === "proof_in_review") return { left: past ? "Paused" : holdLeft(h.until, now), status: "Proof in review · hold paused", badge: "b-blue" };
  if (h.status === "lapsed" || past) return { left: "Expired", status: h.closedAt ? `Released ${relativePast(h.closedAt, now).toLowerCase()} · no payment` : "Released · unit Available again", badge: "b-gray" };
  return { left: holdLeft(h.until, now), status: "Waiting for payment proof", badge: "b-red" };
}

async function post(url: string, body?: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
  return { ok: !!r?.ok, d };
}

export function FinanceProofs({ proofs, holds, selId, holdDays, reasons }: {
  proofs: FinanceProof[]; holds: FinanceHold[]; selId: number; holdDays: number; reasons: { code: string; label: string; needsNote: boolean }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const [modal, setModal] = useState(false);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const pend = proofs.filter((p) => p.status === "pending");
  const oldest = pend.reduce<string | null>((a, p) => (!a || p.sent < a ? p.sent : a), null);
  const hrows = holds.map((h) => ({ h, ...holdRow(h, now) }));
  const nHold = hrows.filter((x) => x.badge === "b-red" || x.badge === "b-blue").length;
  const nLapsed = hrows.filter((x) => x.badge === "b-gray").length;
  const cur = proofs.find((p) => p.id === selId) ?? null;
  const sel = reasons.find((r) => r.code === pick);
  const rErr = tried ? (!pick ? "Choose a reason." : sel?.needsNote && note.trim().length < 10 ? "Explain in the note (at least 10 characters)." : "") : "";

  const tiles: [string, React.ReactNode, React.ReactNode, string, string, string?][] = [
    ["Proofs to review", <div key="b" className="big">{pend.length}</div>, <><span className="sub" suppressHydrationWarning>{oldest ? `Oldest sent ${relativePast(oldest, now).toLowerCase()}` : "Nothing waiting"}</span><span className="chip" style={{ background: "rgba(255,255,255,.16)" }}>Accepting a proof posts the payment to the ledger</span></>, "#1E3A8A", "span2 rows2"],
    ["Units on hold", <div key="m" className="mid">{nHold}</div>, <span className="sub">Released automatically if not paid in time</span>, "#FBBF24", "", "#1E293B"],
    ["Flagged by checks", <div key="m" className="mid">{pend.filter((p) => p.flag).length}</div>, <span className="sub">Duplicate reference or amount mismatch</span>, "#B91C1C", ""],
    ["Released this week", <div key="m" className="mid">{nLapsed}</div>, <span className="sub">Holds that expired without an accepted payment</span>, "#334155", "span2"],
  ];

  const done = !cur ? "" : cur.status === "accepted"
    ? (cur.purpose === "reservation_fee" && cur.unit ? `Posted to the ledger as ${cur.ref}. Reservation confirmed, so Unit ${cur.unit} will not be released. Leasing was notified to schedule the lease signing.` : `Posted to the ledger as ${cur.ref}.`)
    : cur.status === "rejected" ? `Rejected${cur.reason ? `: ${cur.reason}` : ""}. The vendor was told the reason and can submit a new proof.` : "";

  return (
    <>
      <div className="ph"><div><h1>Payment Proofs &amp; Reservations</h1><p>Vendors pay at the office or by bank deposit and upload the receipt. Check each one, then accept it to post it to the ledger.</p></div></div>
      <div className="bento">
        {tiles.map(([lb, big, sub, bg, span, fg]) => (
          <div key={lb} className={`bt ${span}`} style={{ background: bg, color: fg ?? "#FFFFFF" }} data-tile={lb}>
            <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: "rgba(255,255,255,.09)" }} />
            <div className="row"><span className="lb">{lb}</span></div>
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}>{big}{sub}</div>
          </div>
        ))}
      </div>

      <section className="card" id="reservations"><div className="card-h"><h2>Unit holds</h2><span className="small muted">Hold length: {holdDays} days · paused while a proof is in review</span></div>
        <div className="tw"><table className="t"><thead><tr><th scope="col">Unit</th><th scope="col">Vendor</th><th scope="col">Hold ends</th><th scope="col">Time left</th><th scope="col">Status</th></tr></thead><tbody>
          {hrows.length === 0 && <tr><td colSpan={5} className="muted">No units on hold.</td></tr>}
          {hrows.map(({ h, left, status, badge }) => (
            <tr key={h.id} data-hold={h.unit}><th scope="row"><b>Unit {h.unit}</b><div className="small muted">{pesoWhole(h.fee)} fee</div></th><td>{h.vendor}</td>
              <td suppressHydrationWarning>{stampLabel(h.until, now)}</td><td suppressHydrationWarning><b>{left}</b></td><td><span className={`badge ${badge}`} suppressHydrationWarning>{status}</span></td></tr>
          ))}
        </tbody></table></div></section>

      <div className="fp-split" style={{ display: "grid", gridTemplateColumns: "minmax(240px,1fr) minmax(0,2.2fr)", gap: 20, alignItems: "start" }}>
        <section className="card"><div className="card-h"><h3>Submitted proofs</h3></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 4, padding: 10 }} aria-label="Submitted proofs">
            {proofs.length === 0 && <span className="small muted">No proofs yet.</span>}
            {proofs.map((p) => {
              const flagged = p.flag && p.status === "pending";
              const [st, b] = flagged ? ["Flagged", "b-red"] : LAB[p.status];
              return (
                <Link key={p.id} href={`/finance/proofs?id=${p.id}`} data-proof={p.ref} aria-current={p.id === selId ? "true" : undefined}
                  style={{ display: "flex", padding: "10px 12px", borderRadius: 10, textDecoration: "none", background: p.id === selId ? "#EFF6FF" : "transparent" }}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B" }}>{p.vendor}</b>
                    <span className="small muted" suppressHydrationWarning>{p.what} · {peso(p.amount)} · {relativePast(p.sent, now)}</span>
                    <span className={`badge ${b}`} style={{ alignSelf: "flex-start" }}>{st}</span></span>
                </Link>
              );
            })}
          </div></section>

        {cur ? (
          <section className="card" aria-label="Selected proof"><div className="card-h"><div><h2>{cur.vendor} · {cur.what}</h2>
            <span className="small muted" suppressHydrationWarning>{cur.vid} · sent {stampLabel(cur.sent, now)} · {cur.fileName ?? "receipt"}</span></div>
            <span className={`badge ${LAB[cur.status][1]}`}><span className="dot" />{LAB[cur.status][0]}</span></div>
            <div className="card-b fp-two" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
              <div style={{ minHeight: 200, borderRadius: 12, gridColumn: "span 2", background: "#F1F5F9", border: "1px dashed #CBD5E1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#64748B", padding: 16, textAlign: "center" }}>
                {cur.url && /\.(png|jpe?g)$/i.test(cur.fileName ?? "") ? <img src={cur.url} alt="Receipt" style={{ maxWidth: "100%", maxHeight: 320, objectFit: "contain", borderRadius: 8 }} /> : <Icon name="file" size="xl" />}
                <b style={{ color: "#334155" }}>Receipt preview</b>
                {cur.url ? <><a className="btn btn-secondary btn-sm" href={cur.url} target="_blank" rel="noreferrer">Open {cur.fileName}</a><span className="small">Signed link · expires in 5 minutes</span></>
                  : <span className="small">{cur.hasFile ? "" : "Demo record: the file isn't stored on this server."}</span>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0, gridColumn: "span 2" }}>
                <span className="sec-t">Submission vs receipt</span>
                <div className="tw"><table className="t"><thead><tr><th scope="col">Field</th><th scope="col">Vendor typed</th><th scope="col">Read from receipt</th><th scope="col">Result</th></tr></thead><tbody>
                  {([["Amount", peso(cur.amount), null], ["Date paid", mediumDate(cur.paid), null], ["Reference", cur.ref, cur.flag && cur.status === "pending" ? [cur.flag.text, "b-red"] : ["Not used before", "b-green"]], ["Payer", cur.vendor, null]] as const).map(([f, t, res]) => (
                    <tr key={f} data-row={f}><th scope="row">{f}</th><td>{t}</td><td className="muted">Couldn&apos;t read</td>
                      <td><span className={`badge ${res ? res[1] : "b-gray"}`}>{res ? res[0] : "Compare by eye"}</span></td></tr>
                  ))}
                </tbody></table></div>
                <dl className="kv"><dt>Balance before</dt><dd>{cur.status === "pending" ? cur.before : "—"}</dd><dt>After posting</dt><dd>{cur.status === "pending" ? cur.after : "—"}</dd><dt>Vendor note</dt><dd>{cur.vnote ?? "n/a"}</dd></dl>
                {cur.flag && cur.status === "pending" && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Can&apos;t accept</b>{cur.flag.detail}</div></div>}
                {done && <div className={`alert ${cur.status === "accepted" ? "a-success" : "a-info"}`} role="note"><Icon name={cur.status === "accepted" ? "check" : "info"} /><div>{done}{cur.staffNote && cur.status === "rejected" ? ` Note: ${cur.staffNote}` : ""}</div></div>}
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button className="btn btn-success" type="button" disabled={cur.status !== "pending" || !!cur.flag || busy} onClick={async () => {
                    setBusy(true);
                    const r = await post(`/api/proofs/${cur.id}/accept`);
                    setBusy(false);
                    if (!r.ok) { toast({ kind: "error", title: r.d.title ?? "Not posted", body: r.d.error }); router.refresh(); return; }
                    toast({ kind: "success", title: "Proof accepted", body: `${r.d.vendor}: ${peso(r.d.amount)} posted to the ledger as ${r.d.reference}.` });
                    router.refresh();
                  }}><Icon name="check" />Accept and post to ledger</button>
                  <button className="btn btn-danger" type="button" disabled={cur.status !== "pending" || busy}
                    onClick={() => { setModal(true); setTried(false); setNote(""); setPick(cur.flag ? "proof_ref_used" : ""); }}>Reject…</button>
                </div>
              </div>
            </div></section>
        ) : <section className="card card-b muted">No proof selected.</section>}
      </div>

      {modal && cur && (
        <Modal id="pr-t" title="Reject this proof?" icon="xcircle" tone="red" onClose={() => setModal(false)}
          sub="The vendor sees the reason word for word and can submit a new proof. A rejected proof does not pause the unit hold."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={async () => {
              setTried(true);
              if (!pick || (sel?.needsNote && note.trim().length < 10)) return;
              setBusy(true);
              const r = await post(`/api/proofs/${cur.id}/reject`, { code: pick, note });
              setBusy(false);
              if (!r.ok) { toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error }); return; }
              setModal(false);
              toast({ kind: "error", title: "Proof rejected", body: `${r.d.vendor} was told: ${r.d.label}.` });
              router.refresh();
            }}>Reject proof</button></>}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }} role="radiogroup" aria-label="Reason">
            {reasons.map((r) => (
              <label key={r.code} className={`chk${pick === r.code ? " on-red" : ""}`}><input type="radio" name="prr" checked={pick === r.code} onChange={() => setPick(r.code)} /><span>{r.label}</span></label>
            ))}
          </div>
          <div className="field"><label htmlFor="pr-n">Note to vendor</label><textarea id="pr-n" className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          {rErr && <span className="err"><Icon name="alert" />{rErr}</span>}
        </Modal>
      )}
    </>
  );
}

"use client";
// Screen AL interactions: final warning acknowledgment, Dispute (once, within 7 days), View my dispute.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso } from "@/lib/money";
import { disputeFileError, MIN_TEXT, RANK, REASON_ERR, vendorStanding } from "@/lib/standing-rules";
import { dayIndex, mediumDate, plural, stampLabel } from "@/lib/time";

export type StandingItem = {
  id: number; type: string; detail: string; status: string; badge: string; at: string;
  dispute: { text: string; filedAt: string; decision: "upheld" | "removed" | null; reason: string | null; decidedAt: string | null; proof: string | null } | null;
};

const TILE: Record<string, string> = { good: "#15803D", warning: "#A16207", final_warning: "#C2410C", suspension_recommended: "#C2410C", termination_recommended: "#C2410C", suspended: "#B91C1C" };

export function StandingClient({ name, count, limit, level, ack, mustAck, windowDays, items, balance, penalty }: {
  name: string; count: number; limit: number; level: string; ack: string | null; mustAck: boolean; windowDays: number;
  items: StandingItem[]; balance: number; penalty: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const [acked, setAcked] = useState<string | null>(ack);
  const [hideNext, setHideNext] = useState(false);
  const [openId, setOpenId] = useState(0);
  const [expanded, setExpanded] = useState(0);
  const [reason, setReason] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const needAck = mustAck && !acked;
  const suspended = level === "suspended";
  const left = (at: string) => windowDays - (dayIndex(now) - dayIndex(at));
  const view = items.map((it) => {
    const l = left(it.at);
    const pending = it.status === "Under dispute";
    const decided = !!it.dispute?.decision;
    const window = pending ? `Recorded ${mediumDate(it.at)} · waiting for the Property Manager`
      : decided ? `Recorded ${mediumDate(it.at)} · dispute ${it.dispute!.decision === "removed" ? "accepted" : "not accepted"}`
      : l > 0 ? `Recorded ${mediumDate(it.at)} · ${plural(l, "day")} left to dispute` : `Recorded ${mediumDate(it.at)} · dispute window closed`;
    return { ...it, l, pending, decided, window, canDispute: !needAck && !suspended && it.status === "Active" && !it.dispute && l > 0 };
  });
  const cur = view.find((v) => v.id === openId) ?? null;
  const rErr = tried && reason.trim().length < MIN_TEXT ? REASON_ERR : server.reason ?? "";
  const pErr = disputeFileError(proof ? { name: proof.name, size: proof.size } : null) || server.proof || "";
  const n = reason.trim().length;
  const standing = vendorStanding(level);
  const note = suspended ? "Contact the property office to resolve the suspension"
    : acked && RANK[level] >= RANK.final_warning ? `Acknowledged ${stampLabel(acked, now)}`
    : needAck ? "Please acknowledge the final warning"
    : level === "warning" ? "One more violation leads to a final warning" : "No active violations";

  async function ackNow() {
    setBusy(true);
    const r = await fetch("/api/standing/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { toast({ kind: "error", title: d.title ?? "Not saved", body: d.error ?? "No connection. Try again." }); return; }
    setAcked(d.at);
    router.refresh();
  }

  async function sendDispute() {
    setTried(true);
    if (reason.trim().length < MIN_TEXT || pErr || !cur) return;
    const fd = new FormData();
    fd.append("violationId", String(cur.id)); fd.append("reason", reason);
    if (proof) fd.append("proof", proof);
    setBusy(true);
    const r = await fetch("/api/standing/disputes", { method: "POST", body: fd }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was sent. Try again." };
    setBusy(false);
    if (!r?.ok) {
      if (d.fields) { setServer(d.fields); return; }
      toast({ kind: "error", title: d.title ?? "Dispute not sent", body: d.error }); setOpenId(0); router.refresh(); return;
    }
    setOpenId(0); setExpanded(cur.id);
    toast({ kind: "success", title: "Dispute sent", body: "It no longer counts while the Property Manager reviews it. You will be notified of the decision." });
    router.refresh();
  }

  return (
    <>
      <div><h1>My Standing</h1><p className="muted" style={{ marginTop: 4 }}>Violations on your account in the last 12 months, and what happens next.</p></div>
      <div className="bento">
        <div className="bt span2 rows2" style={{ background: TILE[level] ?? "#C2410C", color: "#FFFFFF" }} data-tile="count">
          <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: "rgba(255,255,255,.09)" }} />
          <div className="row"><span className="lb">Violations</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="warn" /></span></div>
          <div style={{ display: "flex", gap: 6, position: "relative" }}>{Array.from({ length: limit }, (_, i) => <span key={i} style={{ flex: 1, height: 10, borderRadius: 5, background: i < count ? "#FFFFFF" : "rgba(255,255,255,.3)" }} />)}</div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="big">{count} of {limit}</div>
            <span className="sub">{limit - 1} leads to suspension, {limit} to termination</span></div>
        </div>
        <div className="bt span2" style={{ background: "#FBBF24", color: "#1E293B" }} data-tile="standing">
          <div className="row"><span className="lb">Current standing</span><span className="ico-w" style={{ background: "rgba(15,23,42,.08)" }}><Icon name="shield" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{standing}</div><span className="sub" suppressHydrationWarning>{note}</span></div>
        </div>
        <Link className="bt span2" href="/portal/ledger" style={{ background: "#1E3A8A", color: "#FFFFFF" }}>
          <div className="row"><span className="lb">Outstanding balance</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="file" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{peso(Math.max(0, balance))}</div>
            <span className="sub">{penalty > 0 ? `Includes a ${peso(penalty)} late penalty · pay at the property office` : balance > 0 ? "Pay at the property office" : "Nothing to pay"}</span></div>
        </Link>
      </div>

      {acked && RANK[level] >= RANK.final_warning && !suspended && !hideNext && (
        <div className="alert a-info" role="status"><Icon name="info" /><div style={{ flex: 1 }}><b suppressHydrationWarning>Final warning acknowledged {stampLabel(acked, now)}</b>
          Think a violation is wrong? Press <b style={{ display: "inline" }}>Dispute</b> next to it below. You have {windowDays} days from the day it was recorded. While a dispute is reviewed, that violation does not count.</div>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setHideNext(true)}>Got it</button></div>
      )}

      <section className="card" style={{ overflow: "hidden" }}><div className="card-h"><h2>Violations</h2><span className="small muted">You can dispute a violation within {windowDays} days of the day it was recorded</span></div>
        <div className="card-b" style={{ paddingTop: 4, paddingBottom: 4 }}>
          {view.length === 0 && <p className="small muted" style={{ padding: "14px 0" }}>No violations in the last 12 months.</p>}
          {view.map((it) => (
            <div key={it.id} style={{ borderBottom: "1px solid #F1F5F9", padding: "14px 0" }} data-violation={it.id}>
              <div className="feed-i" style={{ border: 0, padding: 0 }}>
                <span className={`ico ${it.status === "Active" ? "ico-red" : "ico-slate"}`} style={{ width: 32, height: 32 }}><Icon name="warn" size="sm" /></span>
                <div className="tx" style={{ flex: 1 }}><b>{it.type}</b><p>{it.detail}</p>
                  <p style={{ marginTop: 6 }}><span className={`badge ${it.badge}`}>{it.status}</span> <span className="small muted" suppressHydrationWarning>{it.window}</span></p></div>
                {it.canDispute && <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setOpenId(it.id); setReason(""); setProof(null); setTried(false); setServer({}); }}>Dispute</button>}
                {it.dispute && <button className="btn btn-ghost btn-sm" type="button" onClick={() => setExpanded(expanded === it.id ? 0 : it.id)}>{expanded === it.id ? "Hide my dispute" : "View my dispute"}</button>}
              </div>
              {it.dispute && expanded === it.id && (
                <div style={{ margin: "12px 0 0 44px", padding: "14px 16px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, display: "flex", flexDirection: "column", gap: 12 }} aria-label="My dispute">
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 8 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><span className="ico ico-green" style={{ width: 26, height: 26 }}><Icon name="check" size="sm" /></span><div><b style={{ fontSize: 13, color: "#1E293B" }}>1. Dispute sent</b><div className="small muted" suppressHydrationWarning>{stampLabel(it.dispute.filedAt, now)}</div></div></div>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><span className={`ico ${it.decided ? "ico-green" : "ico-blue"}`} style={{ width: 26, height: 26 }}><Icon name={it.decided ? "check" : "clock"} size="sm" /></span><div><b style={{ fontSize: 13, color: "#1E293B" }}>2. Property Manager reviews</b><div className="small muted">{it.decided ? "Done" : `In progress · decision due by ${mediumDate(new Date(new Date(it.dispute.filedAt).getTime() + 7 * 86400000))}`}</div></div></div>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><span className={`ico ${it.decided ? (it.dispute.decision === "removed" ? "ico-green" : "ico-red") : "ico-slate"}`} style={{ width: 26, height: 26 }}><Icon name={it.decided ? (it.dispute.decision === "removed" ? "check" : "x") : "clock"} size="sm" /></span><div><b style={{ fontSize: 13, color: "#1E293B" }}>3. Decision</b><div className="small muted" suppressHydrationWarning>{it.decided ? `${it.dispute.decision === "removed" ? "Removed" : "Upheld"} · ${stampLabel(it.dispute.decidedAt!, now)}` : "Waiting"}</div></div></div>
                  </div>
                  <div style={{ fontSize: 13 }}><b style={{ color: "#1E293B" }}>You wrote</b><p style={{ marginTop: 2 }}>&quot;{it.dispute.text}&quot;</p><p className="small muted" style={{ marginTop: 4 }}>Proof attached: {it.dispute.proof ?? "none"}</p></div>
                  {it.decided && <div className={`alert ${it.dispute.decision === "removed" ? "a-success" : "a-warn"}`}><Icon name={it.dispute.decision === "removed" ? "check" : "warn"} /><div>
                    <b>{it.dispute.decision === "removed" ? "Violation removed" : "Violation upheld"}</b>
                    Reason from the Property Manager: &quot;{it.dispute.reason}&quot; {it.dispute.decision === "removed" ? "It stays in your history as Removed and never counts." : "It counts again toward your standing."}</div></div>}
                </div>
              )}
            </div>
          ))}
        </div></section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(380px,100%),1fr))", gap: 24 }}>
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}><h3>How disputes work</h3>
          <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
            <li><b>Acknowledge first.</b> If you have a final warning, press I acknowledge. This does not mean you agree with the violations.</li>
            <li><b>Press Dispute</b> next to the violation, within {windowDays} days of the day it was recorded. After {windowDays} days the button is gone.</li>
            <li><b>Explain what happened</b> in at least 10 characters. Attach proof if you have it, such as an official receipt or a screenshot (PDF, PNG or JPEG, up to 5 MB).</li>
            <li><b>While it is reviewed</b>, the violation is marked Under dispute and does not count toward suspension.</li>
            <li><b>The Property Manager decides</b>, gives a reason, and you get a notification. <b>Removed:</b> it stays in your history as Removed and never counts. <b>Upheld:</b> it counts again.</li>
          </ol></section>
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}><h3>How to get back to good standing</h3>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
            <li>Pay your balance at the property office before the due date each month, then upload your receipt under Payments &amp; Proofs.</li>
            <li>Upload your renewed permit before it expires. You get reminders 30, 7 and 1 days before.</li>
            <li>Violations stop counting 12 months after they were recorded.</li></ul></section>
      </div>

      {needAck && (
        <div className="scrim" role="dialog" aria-modal="true" aria-labelledby="fw-t"><div className="modal">
          <div className="modal-h"><span className="ico ico-red"><Icon name="alert" /></span><div style={{ flex: 1 }}><h2 id="fw-t">Final warning</h2><p className="small muted" style={{ marginTop: 4 }}>{name} now has {count} violations in the last 12 months.</p></div></div>
          <div className="modal-b">
            <div className="alert a-warn"><Icon name="warn" /><div><b>One more violation leads to suspension</b>While suspended you can still view your ledger, pay and upload a permit, but you cannot open for business.</div></div>
            <div style={{ fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}><b style={{ color: "#1E293B" }}>Your violations</b>
              {view.filter((v) => v.status === "Active").map((it) => (
                <div key={it.id} style={{ display: "flex", justifyContent: "space-between", gap: 12 }} data-ack-item={it.id}><span>{it.type}</span>
                  <span className="small muted" suppressHydrationWarning>{it.l > 0 ? `can be disputed for ${plural(it.l, "more day")}` : "dispute window closed"}</span></div>
              ))}</div>
            <p style={{ fontSize: 14 }}>Acknowledging means you have read this notice. It does not mean you agree. If you think a violation is wrong, you can dispute it on the next screen with the Dispute button next to it.</p>
          </div>
          <div className="modal-f"><button className="btn btn-primary" type="button" disabled={busy} onClick={ackNow}>I acknowledge</button></div>
        </div></div>
      )}

      {cur && (
        <Modal id="dp-t" title="Dispute this violation" icon="info" tone="blue" onClose={() => setOpenId(0)}
          sub="It will not count toward suspension while the Property Manager reviews it."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setOpenId(0)}>Cancel</button><button className="btn btn-primary" type="button" disabled={busy} onClick={sendDispute}>{busy && <span className="spin" />}Send dispute</button></>}>
          <div style={{ padding: "12px 14px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, fontSize: 13 }}>
            <b style={{ color: "#1E293B" }}>{cur.type}</b><p style={{ marginTop: 2 }}>{cur.detail}</p><p className="small muted" style={{ marginTop: 4 }}>Recorded {mediumDate(cur.at)} · {plural(cur.l, "day")} left to dispute</p></div>
          <div className="field"><label htmlFor="dp-r">Why is this violation wrong?<span className="req">*</span></label>
            <textarea id="dp-r" className={`input ${rErr ? "is-err" : ""}`} value={reason} onChange={(e) => { setReason(e.target.value); if (server.reason) setServer({}); }} placeholder="Explain what happened" maxLength={2000} />
            <span className="small muted">{n >= MIN_TEXT ? `${n} characters` : `${n} of 10 characters minimum`}</span>
            {rErr && <span className="err"><Icon name="alert" />{rErr}</span>}</div>
          <div className="field"><span className="flabel">Attach proof (optional)</span>
            {!proof ? (
              <div className={`drop ${pErr ? "is-err" : ""}`} style={{ padding: 16 }}>
                <Icon name="upload" /><b style={{ color: "#334155", fontSize: 13 }}>Click to attach a receipt or screenshot</b><span className="small muted">PDF, PNG or JPEG · up to 5 MB</span>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => fileRef.current?.click()}>Choose file</button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid", ...(pErr ? { borderColor: "#FCA5A5", background: "#FEF2F2" } : { borderColor: "#86EFAC", background: "#F0FDF4" }) }}>
                <span className="ico ico-blue"><Icon name="file" /></span>
                <div style={{ flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B", fontSize: 13 }}>{proof.name}</b><div className="small muted">{(proof.size / 1048576).toFixed(1)} MB · {pErr ? "not accepted" : "ready to send"}</div></div>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setProof(null); setServer({}); }}>Remove</button></div>
            )}
            <input ref={fileRef} type="file" hidden aria-label="Choose proof file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => { setProof(e.target.files?.[0] ?? null); setServer({}); e.target.value = ""; }} />
            {pErr && <span className="err"><Icon name="alert" />{pErr}</span>}</div>
          <div style={{ fontSize: 13 }}><b style={{ color: "#1E293B" }}>What happens next</b><p className="muted" style={{ marginTop: 2 }}>The violation changes to Under dispute right away. The Property Manager is asked to decide within 7 days, gives a reason, and you get a notification either way. You can only dispute a violation once.</p></div>
        </Modal>
      )}
    </>
  );
}

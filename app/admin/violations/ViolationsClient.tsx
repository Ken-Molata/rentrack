"use client";
// Screen AK interactions: pick a vendor, record a violation, suspend, lift, terminate and ban, decide disputes.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { DESC_ERR, MANUAL_TYPES, MIN_TEXT, NEXT_EFFECT, photoFileError, REASON_ERR } from "@/lib/standing-rules";
import { daysAgoLabel, decideLabel, mediumDate } from "@/lib/time";

export type VendorLine = {
  id: string; name: string; unit: string; count: number; label: string; badge: string; color: string; key: string;
  bal: string; lift: "balance" | "permit" | null; unpaid90: boolean;
};
export type SelItem = {
  id: number; type: string; detail: string; status: string; badge: string; active: boolean; by: string; at: string;
  photo: { name: string; url: string } | null;
  dispute: { id: number; text: string; filedAt: string; decision: string | null; reason: string | null; proof: { name: string; url: string } | null } | null;
};
type Bento = {
  active: number; vendors: number; spark: number[]; staff: number; system: number; recommend: string[]; disputes: number;
  firstDispute: { vendor: string; filedAt: string } | null; suspended: number; banned: number;
};
type Perms = { record: boolean; suspend: boolean; decide: boolean; terminate: boolean };

async function send(url: string, body?: unknown, form?: FormData) {
  const r = await fetch(url, form ? { method: "POST", body: form } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
  return { ok: !!r?.ok, status: r?.status ?? 0, d };
}

export function ViolationsClient({ lines, sel, items, limit, bento, recordable, perms }: {
  lines: VendorLine[]; sel: VendorLine | null; items: SelItem[]; limit: number; bento: Bento;
  recordable: { id: string; name: string; count: number }[]; perms: Perms;
}) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const [modal, setModal] = useState<"" | "record" | "suspend" | "term" | "upheld" | "removed">("");
  const [disputeId, setDisputeId] = useState(0);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ vendor: "", type: MANUAL_TYPES[0].label, desc: "" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [server, setServer] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const reasonErr = tried && reason.trim().length < MIN_TEXT ? REASON_ERR : server.reason ?? "";
  const descErr = tried && form.desc.trim().length < MIN_TEXT ? DESC_ERR : server.description ?? "";
  const photoErr = photoFileError(photo ? { name: photo.name, size: photo.size } : null) || server.photo || "";
  const target = recordable.find((r) => r.id === form.vendor);
  const nextCount = (target?.count ?? 0) + 1;
  const open = (m: typeof modal, id = 0) => { setModal(m); setTried(false); setServer({}); setReason(""); setTyped(""); setDisputeId(id); };
  const close = () => setModal("");
  const max = Math.max(1, ...bento.spark);

  async function act(url: string, body: unknown, ok: () => void) {
    setTried(true);
    if (reason.trim().length < MIN_TEXT) return;
    setBusy(true);
    const r = await send(url, body);
    setBusy(false);
    if (!r.ok) {
      if (r.d.fields) { setServer(r.d.fields); return; }
      toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error });
      close(); router.refresh(); return;
    }
    close(); ok(); router.refresh();
  }

  async function saveRecord() {
    setTried(true);
    if (!form.vendor || form.desc.trim().length < MIN_TEXT || photoErr) { if (!form.vendor) setServer({ vendor: "Choose a vendor from the list." }); return; }
    const fd = new FormData();
    fd.append("vendorId", form.vendor); fd.append("type", form.type); fd.append("description", form.desc);
    if (photo) fd.append("photo", photo);
    setBusy(true);
    const r = await send("/api/violations", null, fd);
    setBusy(false);
    if (!r.ok) { if (r.d.fields) { setServer(r.d.fields); return; } toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error }); return; }
    close(); setPhoto(null);
    toast({ kind: "success", title: "Violation recorded", body: `Vendor notified. ${NEXT_EFFECT[Math.min(nextCount, limit)] ?? NEXT_EFFECT[4]}` });
    router.push(`/admin/violations?v=${encodeURIComponent(form.vendor)}`);
    router.refresh();
  }

  const showSuspendRec = !!sel && sel.key === "suspension_recommended";
  const showTermRec = !!sel && sel.key !== "banned" && (sel.key === "termination_recommended" || (sel.key === "suspended" && (sel.count >= limit || sel.unpaid90)));
  const showLift = !!sel && sel.key === "suspended" && !!sel.lift;

  return (
    <>
      <div className="ph"><div><h1>Violations &amp; Standing</h1><p>Every vendor&apos;s violation count for the last 12 months. RentTrack recommends warnings, suspension or termination; staff confirm.</p></div>
        {perms.record && <button className="btn btn-primary" type="button" onClick={() => { open("record"); setForm({ vendor: sel && sel.key !== "banned" ? sel.id : "", type: MANUAL_TYPES[0].label, desc: "" }); setPhoto(null); }}><Icon name="plus" />Record violation</button>}</div>

      <div className="bento">
        <div className="bt span2 rows2" style={{ background: "#0F172A", color: "#FFFFFF" }} data-tile="active">
          <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: "rgba(255,255,255,.09)" }} />
          <div className="row"><span className="lb">Active violations</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="warn" /></span></div>
          <div className="spark" aria-hidden="true">{bento.spark.map((n, i) => <i key={i} className={i === bento.spark.length - 1 ? "hi" : ""} style={{ height: `${Math.max(6, Math.round((n / max) * 100))}%` }} />)}</div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="big">{bento.active}</div>
            <span className="sub">Across {bento.vendors} {bento.vendors === 1 ? "vendor" : "vendors"} in the last 12 months · counts by month below</span>
            <span className="chip" style={{ background: "rgba(255,255,255,.16)" }}>{bento.staff} recorded by staff · {bento.system} by the system</span></div>
        </div>
        <div className="bt" style={{ background: "#B91C1C", color: "#FFFFFF" }} data-tile="suspension">
          <div className="row"><span className="lb">Suspension recommended</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="alert" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{bento.recommend.length}</div>
            <span className="sub">{bento.recommend.length === 0 ? "No vendor needs a decision" : bento.recommend.length === 1 ? `${bento.recommend[0]} needs a Property Manager decision` : `${bento.recommend.length} vendors need a Property Manager decision`}</span></div>
        </div>
        <div className="bt" style={{ background: "#2563EB", color: "#FFFFFF" }} data-tile="dispute">
          <div className="row"><span className="lb">Under dispute</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="info" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{bento.disputes}</div>
            <span className="sub" suppressHydrationWarning>{bento.firstDispute ? `${bento.firstDispute.vendor} · ${decideLabel(bento.firstDispute.filedAt, now)}` : "Nothing to decide"}</span></div>
        </div>
        <div className="bt span2" style={{ background: "#334155", color: "#FFFFFF" }} data-tile="banned">
          <div className="row"><span className="lb">Suspended / banned</span><span className="ico-w" style={{ background: "rgba(255,255,255,.16)" }}><Icon name="lock" /></span></div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid">{bento.suspended} / {bento.banned}</div>
            <span className="sub">Banned vendors are blocked from logging in and from applying again</span></div>
        </div>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}><h2>Escalation ladder</h2><span className="small muted">Rolling 12 months · thresholds set in Settings · staff confirm every suspension and ban</span></div>
        <div className="ladder">
          <div style={{ background: "#FBBF24", color: "#1E293B" }}><span className="n">1</span><b>Warning</b><span>Written notice by notification and email</span></div>
          <div style={{ background: "#C2410C", color: "#FFFFFF" }}><span className="n">2</span><b>Final warning</b><span>Vendor must click I acknowledge before using the portal</span></div>
          <div style={{ background: "#B91C1C", color: "#FFFFFF" }}><span className="n">3</span><b>Suspension</b><span>Recommended; Property Manager confirms. Front desk shows Access: suspended</span></div>
          <div style={{ background: "#0F172A", color: "#FFFFFF" }}><span className="n">4</span><b>Termination and ban</b><span>Or 90 days unpaid. System Admin types TERMINATE; lease ends, vendor banned</span></div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.25fr)", gap: 20, alignItems: "start" }}>
        <section className="card" style={{ overflow: "hidden" }}><div className="card-h"><h2>Vendors with violations</h2></div>
          <div className="tw"><table className="dt" style={{ minWidth: 520 }}><thead><tr><th scope="col" style={{ width: "44%" }}>Vendor</th><th scope="col" style={{ width: "22%" }}>Count</th><th scope="col" style={{ width: "34%" }}>Standing</th></tr></thead><tbody>
            {lines.length === 0 && <tr><td colSpan={3} className="muted">No vendor has a violation.</td></tr>}
            {lines.map((v) => (
              <tr key={v.id} style={{ background: v.id === sel?.id ? "#EFF6FF" : "transparent" }} data-vendor={v.id}>
                <td><Link href={`/admin/violations?v=${encodeURIComponent(v.id)}`} style={{ textDecoration: "none" }}><b style={{ color: "#1D4ED8", display: "block" }}>{v.name}</b><span className="small muted">{v.id} · {v.unit}</span></Link></td>
                <td><b style={{ color: v.color }}>{v.count} of {limit}</b><div className="meter" style={{ marginTop: 6, width: 80 }}><i style={{ width: `${Math.min(100, (v.count / limit) * 100)}%`, background: v.color }} /></div></td>
                <td><span className={`badge ${v.badge}`}><span className="dot" />{v.label}</span></td>
              </tr>
            ))}
          </tbody></table></div></section>

        {sel ? (
          <section className="card" style={{ overflow: "hidden" }} aria-label="Selected vendor">
            <div className="card-h"><div><h2>{sel.name}</h2><span className="small muted">{sel.id} · {sel.unit} · balance {sel.bal}</span></div><span className={`badge ${sel.badge}`}><span className="dot" />{sel.label}</span></div>
            <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {showSuspendRec && <div className="alert a-error" style={{ alignItems: "center", flexWrap: "wrap" }}><Icon name="alert" /><div style={{ flex: 1, minWidth: 220 }}><b>Suspension recommended</b>{sel.count} active violations in 12 months. Nothing changes for the vendor until you confirm.</div>
                {perms.suspend && <button className="btn btn-danger btn-sm" type="button" onClick={() => { open("suspend"); setReason(""); }}>Suspend vendor</button>}</div>}
              {showTermRec && <div className="alert a-error" style={{ alignItems: "center", flexWrap: "wrap" }}><Icon name="alert" /><div style={{ flex: 1, minWidth: 220 }}><b>Termination recommended</b>{limit} violations, or a balance unpaid for 90 days. Only the System Administrator can confirm.</div>
                {perms.terminate && <button className="btn btn-danger btn-sm" type="button" onClick={() => open("term")}>Terminate and ban</button>}</div>}
              {showLift && <div className="alert a-success" style={{ alignItems: "center", flexWrap: "wrap" }}><Icon name="check" /><div style={{ flex: 1, minWidth: 220 }}><b>Ready to lift suspension</b>{sel.lift === "balance" ? "Balance is now ₱0.00." : "A new permit was approved."} The violation count does not reset.</div>
                {perms.suspend && <button className="btn btn-success btn-sm" type="button" disabled={busy} onClick={async () => {
                  setBusy(true); const r = await send(`/api/vendors/${encodeURIComponent(sel.id)}/lift`); setBusy(false);
                  if (r.ok) toast({ kind: "success", title: "Suspension lifted", body: "The vendor was notified." }); else toast({ kind: "error", title: r.d.title ?? "Not lifted", body: r.d.error });
                  router.refresh();
                }}>Lift suspension</button>}</div>}
              <div style={{ display: "flex", flexDirection: "column" }}>
                {items.length === 0 && <p className="small muted">No violations in the last 12 months.</p>}
                {items.map((it) => (
                  <div className="feed-i" key={`${it.id}-${it.type}`} data-violation={it.id}>
                    <span className={`ico ${it.active ? "ico-red" : "ico-slate"}`} style={{ width: 32, height: 32 }}><Icon name="warn" size="sm" /></span>
                    <div className="tx"><b>{it.type}</b><p>{it.detail}</p>
                      {it.photo && <p><a href={it.photo.url} target="_blank" rel="noreferrer">Photo: {it.photo.name}</a></p>}
                      <p style={{ marginTop: 4 }}><span className={`badge ${it.badge}`}>{it.status}</span> <span className="small muted">{it.by}</span></p>
                      {it.dispute && (
                        <div style={{ marginTop: 8, padding: "10px 12px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 13 }} data-dispute={it.dispute.id}>
                          <b style={{ fontSize: 13 }}>Vendor&apos;s dispute</b> &quot;{it.dispute.text}&quot;
                          {it.dispute.proof && <div className="small" style={{ marginTop: 4 }}>Proof: <a href={it.dispute.proof.url} target="_blank" rel="noreferrer">{it.dispute.proof.name}</a></div>}
                          {!it.dispute.decision ? <>
                            <div className="small muted" style={{ marginTop: 4 }} suppressHydrationWarning>Sent {mediumDate(it.dispute.filedAt)} · {decideLabel(it.dispute.filedAt, now)}</div>
                            {perms.decide && <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                              <button className="btn btn-secondary btn-sm" type="button" onClick={() => open("upheld", it.dispute!.id)}>Uphold</button>
                              <button className="btn btn-secondary btn-sm" type="button" onClick={() => open("removed", it.dispute!.id)}>Remove violation</button></div>}
                          </> : <div className="small muted" style={{ marginTop: 4 }}>{it.dispute.decision === "removed" ? "Removed" : "Upheld"}: &quot;{it.dispute.reason}&quot;</div>}
                        </div>
                      )}
                    </div>
                    <span className="small muted" suppressHydrationWarning style={{ whiteSpace: "nowrap" }}>{mediumDate(it.at)} · {daysAgoLabel(it.at, now)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : <section className="card card-b muted">No vendor selected.</section>}
      </div>

      {modal === "record" && (
        <Modal id="vr-t" title="Record a violation" icon="warn" tone="yellow" maxWidth={540} onClose={close}
          sub="Late payment, expired permit and missing permit violations are recorded automatically. Use this for rule violations."
          footer={<><button className="btn btn-secondary" type="button" onClick={close}>Cancel</button><button className="btn btn-primary" type="button" disabled={busy} onClick={saveRecord}>{busy && <span className="spin" />}Record violation</button></>}>
          <div className="field"><label htmlFor="vr-v">Vendor<span className="req">*</span></label>
            <select id="vr-v" className={`input ${server.vendor ? "is-err" : ""}`} value={form.vendor} onChange={(e) => { setForm({ ...form, vendor: e.target.value }); setServer({}); }}>
              <option value="">Choose a vendor…</option>
              {recordable.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.id})</option>)}
            </select>{server.vendor && <span className="err"><Icon name="alert" />{server.vendor}</span>}</div>
          <div className="field"><label htmlFor="vr-t2">Type<span className="req">*</span></label>
            <select id="vr-t2" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{MANUAL_TYPES.map((m) => <option key={m.vtype}>{m.label}</option>)}</select></div>
          <div className="field"><label htmlFor="vr-d">Description<span className="req">*</span></label>
            <textarea id="vr-d" className={`input ${descErr ? "is-err" : ""}`} value={form.desc} onChange={(e) => { setForm({ ...form, desc: e.target.value }); if (server.description) setServer({}); }} placeholder="What happened, where and when" maxLength={1000} />
            {descErr && <span className="err"><Icon name="alert" />{descErr}</span>}</div>
          <div className={`drop ${photoErr ? "is-err" : photo ? "is-ok" : ""}`} style={{ padding: 18 }}>
            <Icon name="upload" /><b style={{ color: "#334155", fontSize: 13 }}>{photo ? photo.name : "Attach a photo (optional)"}</b><span className="small muted">PNG or JPEG, up to 5 MB</span>
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => fileRef.current?.click()}>{photo ? "Replace photo" : "Choose photo"}</button>
            <input ref={fileRef} type="file" hidden aria-label="Violation photo" accept=".png,.jpg,.jpeg,image/png,image/jpeg" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setServer({}); e.target.value = ""; }} />
          </div>
          {photoErr && <span className="err"><Icon name="alert" />{photoErr}</span>}
          {form.vendor && <div className="alert a-warn"><Icon name="warn" /><div><b>This will be violation {nextCount} of {limit} for this vendor</b>{NEXT_EFFECT[Math.min(nextCount, limit)] ?? NEXT_EFFECT[4]}</div></div>}
        </Modal>
      )}

      {modal === "suspend" && sel && (
        <Modal id="vs-t" title={`Suspend ${sel.name}?`} icon="lock" tone="red" onClose={close}
          sub="The vendor can still log in, view their ledger, pay and upload a permit. Everything else is disabled, and Front Desk Vendor Lookup shows Access: suspended."
          footer={<><button className="btn btn-secondary" type="button" onClick={close}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => act(`/api/vendors/${encodeURIComponent(sel.id)}/suspend`, { reason },
              () => toast({ kind: "error", title: "Vendor suspended", body: `${sel.name} was emailed. Front desk now shows Access: suspended.` }))}>Suspend vendor</button></>}>
          <div style={{ fontSize: 14 }}><b style={{ color: "#1E293B" }}>Active violations</b>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{items.filter((i) => i.active).map((i) => <li key={i.id}>{i.type} · {mediumDate(i.at)}</li>)}</ul></div>
          <div className="field"><label htmlFor="vs-r">Reason<span className="req">*</span></label>
            <textarea id="vs-r" className={`input ${reasonErr ? "is-err" : ""}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
            {reasonErr && <span className="err"><Icon name="alert" />{reasonErr}</span>}</div>
        </Modal>
      )}

      {modal === "term" && sel && (
        <Modal id="vt-t" title={`Terminate and ban ${sel.name}?`} icon="xcircle" tone="red" onClose={close}
          sub={`The lease for ${sel.unit} ends today and the unit becomes Available. The login is deactivated and the vendor is banned. The balance of ${sel.bal} stays on the ledger. This can only be undone by the System Administrator.`}
          footer={<><button className="btn btn-secondary" type="button" onClick={close}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={typed !== "TERMINATE" || busy} onClick={() => act(`/api/vendors/${encodeURIComponent(sel.id)}/terminate`, { reason, typed },
              () => toast({ kind: "error", title: "Vendor terminated and banned", body: "Lease ended, unit set to Available, login deactivated. Future applications will be blocked." }))}>Terminate and ban</button></>}>
          <div style={{ fontSize: 14 }}><b style={{ color: "#1E293B" }}>Violations</b>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{items.filter((i) => i.active).map((i) => <li key={i.id}>{i.type} · {mediumDate(i.at)}</li>)}</ul></div>
          <div className="field"><label htmlFor="vt-r">Reason<span className="req">*</span></label>
            <textarea id="vt-r" className={`input ${reasonErr ? "is-err" : ""}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
            {reasonErr && <span className="err"><Icon name="alert" />{reasonErr}</span>}</div>
          <div className="field"><label htmlFor="vt-c">Type TERMINATE to confirm<span className="req">*</span></label>
            <input id="vt-c" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></div>
        </Modal>
      )}

      {(modal === "upheld" || modal === "removed") && sel && (
        <Modal id="vd-t" title={modal === "upheld" ? "Uphold this violation?" : "Remove this violation?"} icon={modal === "upheld" ? "warn" : "check"} tone={modal === "upheld" ? "red" : "blue"} onClose={close}
          sub={modal === "upheld" ? "It counts again and the escalation check runs. The vendor sees your reason." : "Kept in history as Removed. It will never count. The vendor sees your reason."}
          footer={<><button className="btn btn-secondary" type="button" onClick={close}>Cancel</button>
            <button className={`btn ${modal === "upheld" ? "btn-danger" : "btn-primary"}`} type="button" disabled={busy} onClick={() => act(`/api/disputes/${disputeId}/decide`, { decision: modal, reason },
              () => toast(modal === "upheld" ? { kind: "success", title: "Violation upheld", body: `${sel.name} was notified. The escalation check ran again.` }
                : { kind: "success", title: "Violation removed", body: "Kept in history as Removed. It will never count." }))}>{modal === "upheld" ? "Uphold" : "Remove violation"}</button></>}>
          <div className="field"><label htmlFor="vd-r">Reason<span className="req">*</span></label>
            <textarea id="vd-r" className={`input ${reasonErr ? "is-err" : ""}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
            {reasonErr && <span className="err"><Icon name="alert" />{reasonErr}</span>}</div>
        </Modal>
      )}
    </>
  );
}

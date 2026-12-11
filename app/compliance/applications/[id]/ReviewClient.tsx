"use client";
// Screen AJ interactions: pick a document, tick staff checks, accept / needs fix / city check, then send back,
// verify or reject (03 5.7, 5.12, 5.14 step 6, 5.15). Every decision is saved on the server at once.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { RESULT_LABEL, type DocType, type MatchResult } from "@/lib/application-docs";

export type ClientDoc = {
  ref: { docId: number } | { missing: DocType }; key: string; type: DocType; label: string; preview: string; fileName: string | null;
  url: string | null; hasFile: boolean; status: "pending" | "accepted" | "fix" | "city" | "missing"; fixReasons: string[]; note: string | null;
  checks: [string, string][]; checked: boolean[]; fields: { f: string; typed: string; read: string | null; result: string; score: number }[];
};
type Reason = { code: string; label: string; needsNote: boolean };

const STATUS: Record<ClientDoc["status"], [string, string]> = {
  pending: ["To review", "b-yellow"], accepted: ["Accepted", "b-green"], fix: ["Needs fix", "b-red"], city: ["City check", "b-blue"], missing: ["Not uploaded", "b-gray"],
};
const REJ_HINT: Record<string, string> = {
  fake: "Identity or business can't be trusted", identity: "Selfie or ID doesn't match after a re-upload",
  business_type: "For example, a type the property doesn't lease to", withdrew: "Asked to stop the application", other_app: "Explain in the note",
};

async function post(url: string, body?: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
  return { ok: !!r?.ok, d };
}

function Preview({ d, idUrl }: { d: ClientDoc; idUrl: string | null }) {
  const img = (url: string, alt: string) => <img src={url} alt={alt} style={{ width: "100%", borderRadius: 12, objectFit: "contain", background: "#F1F5F9", maxHeight: 420 }} />;
  const isImg = (n: string | null) => !!n && /\.(png|jpe?g)$/i.test(n);
  if (d.type === "selfie_with_id") {
    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
          {[{ u: idUrl, t: "ID photo", s: "From the uploaded ID" }, { u: d.url, t: "Selfie", s: "Taken by the applicant" }].map((x) => (
            <div key={x.t} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {x.u ? img(x.u, x.t) : <div style={{ width: "100%", aspectRatio: "3 / 4", borderRadius: 12, background: "#E2E8F0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#64748B" }}>{x.t}</div>}
              <span className="small muted" style={{ textAlign: "center" }}>{x.s}</span>
            </div>
          ))}
        </div>
        <span className="small muted">Side by side for the face check. Compare face shape, eyes, nose and ears.</span>
      </>
    );
  }
  if (d.url && isImg(d.fileName)) return <>{img(d.url, d.label)}<span className="small muted">Signed link · expires in 5 minutes</span></>;
  return (
    <div style={{ minHeight: 300, borderRadius: 12, background: "#F1F5F9", border: "1px dashed #CBD5E1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#64748B", textAlign: "center", padding: 20 }}>
      <b style={{ color: "#334155" }}>Document preview</b><span className="small">{d.preview}</span>
      {d.url ? <><a className="btn btn-secondary btn-sm" href={d.url} target="_blank" rel="noreferrer">Open {d.fileName}</a><span className="small">Signed link · expires in 5 minutes</span></>
        : <span className="small">{d.hasFile ? "Demo record: the file isn't stored on this server." : "Nothing uploaded yet."}</span>}
    </div>
  );
}

export function ReviewClient(props: {
  app: { id: string; status: string; vendorId: string | null; checkResult: string; ownerFirst: string; reason: string | null };
  docs: ClientDoc[]; idUrl: string | null; viewer: string; ocr: boolean;
  registry: { label: string; vendors: number; bans: number; clean: boolean };
  compare: { vendorId: string; banned: boolean; rows: { field: string; submitted: string; onRecord: string; same: boolean }[] } | null;
  docReasons: Reason[]; appReasons: Reason[];
}) {
  const { app, docs, ocr } = props;
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState(docs.find((d) => d.status === "pending" || d.status === "missing")?.key ?? docs[0]?.key);
  const [on, setOn] = useState<Record<string, boolean[]>>({});
  const [modal, setModal] = useState<"" | "fix" | "reject">("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");
  const [rej, setRej] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const closed = app.status === "verified" || app.status === "rejected";
  const banned = app.status === "blocked" || app.checkResult === "matches_banned";
  const cur = docs.find((d) => d.key === sel) ?? docs[0];
  const checks = cur.checks.map((_, i) => cur.status === "accepted" ? true : !!on[cur.key]?.[i]);
  const allChecked = checks.every(Boolean);
  const bad = cur.fields.some((m) => m.result === "mismatch" || m.result === "expired" || (ocr && m.result === "unread"));
  const nAcc = docs.filter((d) => d.status === "accepted").length;
  const nFix = docs.filter((d) => d.status === "fix").length;
  const nPend = docs.length - nAcc - nFix;
  let mT = 0, mOk = 0;
  for (const d of docs) for (const m of d.fields) { mT++; if (m.result === "match") mOk++; }


  async function decide(body: Record<string, unknown>, ok: [string, string, "success" | "info" | "error"]) {
    setBusy(true); setErr("");
    const r = await post(`/api/applications/${app.id}/documents`, { ...cur.ref, ...body });
    setBusy(false);
    if (!r.ok) { if (body.action === "fix" && r.d.fields) { setTried(true); setErr(Object.values(r.d.fields as Record<string, string>)[0]); return false; } toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error }); return false; }
    toast({ kind: ok[2], title: ok[0], body: ok[1] });
    router.refresh();
    return true;
  }

  const pickedCodes = Object.keys(picked).filter((k) => picked[k]);
  const needsNote = pickedCodes.some((c) => props.docReasons.find((r) => r.code === c)?.needsNote);
  const fixErr = tried && modal === "fix" ? (!pickedCodes.length ? "Choose at least one reason." : needsNote && note.trim().length < 10 ? 'Explain "Other" in the note (at least 10 characters).' : err) : "";
  const rejReason = props.appReasons.find((r) => r.code === rej);
  const rejErr = tried && modal === "reject" ? (!rej ? "Choose a reason." : rejReason?.needsNote && note.trim().length < 10 ? "Explain in the note (at least 10 characters)." : err) : "";

  const sendText = nFix ? `Send back for fixes (${nFix})` : "Send back for fixes";
  const actionHint = closed ? "Decision made." : banned ? "Matches a banned vendor. Only a System Administrator can override it."
    : nPend ? `Decide every document first (${nPend} left).` : nFix ? "Send the fixes back, or accept them all to verify." : "All documents accepted.";
  const acceptHint = closed ? "" : !cur.hasFile ? "Nothing uploaded yet." : bad ? "Can't accept: a field is unreadable or doesn't match." : !allChecked ? "Tick the staff checks to accept." : cur.status === "accepted" ? "Accepted." : "";
  const reasonText = cur.fixReasons.map((c) => props.docReasons.find((r) => r.code === c)?.label ?? c).join("; ");

  const cmp = props.compare;
  return (
    <>
      {cmp && cmp.rows.length > 0 && (
        <section className="card" style={{ overflow: "hidden" }} data-compare>
          <div className="card-h"><div><h2>Submitted vs on record</h2>
            <span className="small muted">The duplicate and ban check matched {cmp.vendorId}{cmp.banned ? " (banned record)" : ""}. Rows that agree are marked Same. The applicant never sees this.</span></div>
            <span className={`badge ${cmp.banned ? "b-red" : "b-yellow"}`}><span className="dot" />{cmp.rows.filter((r) => r.same).length} of {cmp.rows.length} same</span></div>
          <table className="t">
            <thead><tr><th>Field</th><th>Submitted by applicant</th><th>On record · {cmp.vendorId}</th><th>Result</th></tr></thead>
            <tbody>{cmp.rows.map((r) => (
              <tr key={r.field}><td>{r.field}</td><td>{r.submitted}</td><td>{r.onRecord}</td>
                <td><span className={`badge ${r.same ? (cmp.banned ? "b-red" : "b-yellow") : "b-gray"}`}><span className="dot" />{r.same ? "Same" : r.onRecord === "—" ? "Not on record" : "Different"}</span></td></tr>
            ))}</tbody>
          </table>
        </section>
      )}
      <div className="bento" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))", gridAutoRows: "minmax(110px,auto)" }}>
        {([["Accepted", nAcc, "documents", "#15803D", "#FFFFFF"], ["Needs fix", nFix, "will be sent back with reasons", "#B91C1C", "#FFFFFF"],
          ["To review", nPend, "documents left", "#FBBF24", "#1E293B"], ["Auto-match", `${mOk} of ${mT}`, "fields matched what the applicant typed", "#1E3A8A", "#FFFFFF"]] as const).map(([l, v, s, bg, fg]) => (
          <div key={l} className="bt" style={{ background: bg, color: fg }}>
            <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: fg === "#FFFFFF" ? "rgba(255,255,255,.09)" : "rgba(15,23,42,.06)" }} />
            <div className="row"><span className="lb">{l}</span></div>
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid" data-tile={l}>{v}</div><span className="sub">{s}</span></div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", alignItems: "center" }}>
        <span className="small muted">{actionHint}</span>
        <button className="btn btn-danger" type="button" disabled={closed || busy} onClick={() => { setModal("reject"); setTried(false); setNote(""); setRej(""); setErr(""); }}>Reject application</button>
        <button className="btn btn-secondary" type="button" disabled={closed || banned || !nFix || nPend > 0 || busy} onClick={async () => {
          setBusy(true);
          const r = await post(`/api/applications/${app.id}/send-back`);
          setBusy(false);
          if (!r.ok) { toast({ kind: "error", title: r.d.title ?? "Not sent", body: r.d.error }); return; }
          toast({ kind: "success", title: "Sent back to the applicant", body: `${app.ownerFirst} was notified (in the portal and by email) which ${r.d.n === 1 ? "document" : `${r.d.n} documents`} to fix and why. Accepted documents stay accepted.` });
          router.refresh();
        }}>{sendText}</button>
        <button className="btn btn-success" type="button" disabled={closed || banned || nAcc !== docs.length || busy} onClick={async () => {
          setBusy(true);
          const r = await post(`/api/applications/${app.id}/verify`);
          setBusy(false);
          if (!r.ok) { toast({ kind: "error", title: r.d.title ?? "Not verified", body: r.d.error }); router.refresh(); return; }
          toast({ kind: "success", title: "Applicant verified", body: r.d.message });
          router.refresh();
        }}>Verify applicant</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "250px minmax(0,1fr)", gap: 20, alignItems: "start" }}>
        <section className="card" style={{ overflow: "hidden" }}><div className="card-h"><h3>Documents</h3></div>
          <div style={{ display: "flex", flexDirection: "column", padding: 8, gap: 2 }}>
            {docs.map((d) => (
              <button key={d.key} type="button" className={`doc-pick${d.key === cur.key ? " on" : ""}`} onClick={() => { setSel(d.key); }} data-doc={d.type}>
                <span style={{ flex: 1, textAlign: "left", display: "flex", flexDirection: "column", gap: 3 }}><span>{d.label}</span>
                  <span className={`badge ${STATUS[d.status][1]}`} style={{ alignSelf: "flex-start", height: 20, fontSize: 10 }}>{STATUS[d.status][0]}</span></span>
              </button>
            ))}
          </div>
          <div style={{ padding: "12px 16px", borderTop: "1px solid #F1F5F9" }} className="small muted">
            Duplicate and ban check: <b style={{ color: props.registry.clean ? "#15803D" : "#B91C1C" }}>{props.registry.clean ? "no match" : props.registry.label}</b> in {props.registry.vendors} vendors and {props.registry.bans} banned records.
          </div>
        </section>

        <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
          <section className="card" style={{ overflow: "hidden" }}>
            <div className="card-h"><div><h2>{cur.label}</h2><span className="small muted">{cur.fileName ?? "No file"} · opened by {props.viewer} · logged</span></div>
              <span className={`badge ${STATUS[cur.status][1]}`}><span className="dot" />{STATUS[cur.status][0]}</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.2fr)", gap: 20, padding: 20 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}><Preview d={cur} idUrl={props.idUrl} /></div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="sec-t">Auto-match · typed vs read from document</span>
                  <span className="small muted">{cur.fields.length ? `${cur.fields.filter((m) => m.result === "match").length} of ${cur.fields.length} fields match` : "Staff check only"}</span></div>
                {cur.fields.length > 0 && (
                  <table className="t"><thead><tr><th style={{ width: "22%" }}>Field</th><th style={{ width: "28%" }}>Applicant typed</th><th style={{ width: "30%" }}>Read from document</th><th style={{ width: "20%" }}>Result</th></tr></thead>
                    <tbody>{cur.fields.map((m, i) => {
                      const [rl, rb] = RESULT_LABEL[m.result as MatchResult] ?? [m.result, "b-gray"];
                      return <tr key={i}><td style={{ fontWeight: 600, color: "#1E293B" }}>{m.f}</td><td>{m.typed}</td>
                        <td style={m.result === "unread" ? { color: "#B91C1C", fontStyle: "italic" } : { color: "#1E293B", fontWeight: 500 }}>{m.read ?? "Couldn't read"}</td>
                        <td><span className={`badge ${rb}`} style={{ whiteSpace: "normal", height: "auto", padding: "3px 9px" }}>{rl}{m.score ? ` · ${m.score}%` : ""}</span></td></tr>;
                    })}</tbody></table>
                )}
                {cur.type === "selfie_with_id" && <div className="alert a-info"><div>Faces are compared by staff. RentTrack does not use face recognition.</div></div>}
                {!ocr && cur.fields.some((m) => m.result === "unread") && <div className="alert a-info"><div>Text recognition is off on this server, so fields show Couldn&apos;t read. Compare each typed value with the document by eye before you accept it.</div></div>}
                {ocr && bad && <div className="alert a-error"><div>Some fields couldn&apos;t be read, so this document can&apos;t be accepted. Mark it as needs fix.</div></div>}
                <span className="sec-t" style={{ marginTop: 6 }}>Staff checks · things the system can&apos;t confirm</span>
                {cur.checks.map(([t, d], i) => (
                  <label key={t} className={`chk${checks[i] ? " on" : ""}`}><input type="checkbox" checked={checks[i]} disabled={closed || cur.status === "accepted" || !cur.hasFile}
                    onChange={() => setOn((p) => { const a = [...(p[cur.key] ?? cur.checks.map(() => false))]; a[i] = !a[i]; return { ...p, [cur.key]: a }; })} /><span><b>{t}</b>{d}</span></label>
                ))}
                {cur.status === "fix" && <div className="alert a-error"><div><b>Will be sent back: {reasonText}</b>{cur.note}</div></div>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
                  <button className="btn btn-success" type="button" disabled={closed || bad || !allChecked || cur.status === "accepted" || !cur.hasFile || busy}
                    onClick={() => decide({ action: "accept", checks }, ["Document accepted", `${cur.label} accepted.`, "success"])}>Accept document</button>
                  <button className="btn btn-secondary" type="button" disabled={closed || busy}
                    onClick={() => { setModal("fix"); setTried(false); setErr(""); setNote(cur.status === "fix" ? cur.note ?? "" : ""); setPicked(Object.fromEntries(cur.fixReasons.map((c) => [c, true]))); }}>Needs fix…</button>
                  {cur.type === "business_permit" && cur.hasFile && <button className="btn btn-ghost btn-sm" type="button" disabled={closed || busy}
                    onClick={() => decide({ action: "city" }, ["Marked for city verification", "The permit stays in review until the city confirms it.", "info"])}>Mark for city verification</button>}
                  <span className="small muted">{acceptHint}</span>
                </div>
              </div>
            </div>
          </section>
          <details className="card" style={{ padding: "14px 18px" }}><summary style={{ cursor: "pointer", fontWeight: 600, color: "#1E293B" }}>How auto-match works</summary>
            <ul className="small" style={{ margin: "10px 0 0", paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, color: "#475569" }}>
              <li>When a file is uploaded, RentTrack reads its text (OCR) and any QR code, and pulls out names, numbers and dates.</li>
              <li>Numbers (ID number, TIN, registration and permit numbers) must match exactly, ignoring spaces and dashes.</li>
              <li>Names are compared after removing case, punctuation and titles. A middle initial matches the full middle name. 90% or higher similarity is a Match, 75 to 89% is Check, below 75% is a Mismatch.</li>
              <li>Dates must be equal. Expired dates are flagged even when they match.</li>
              <li>Couldn&apos;t read means the text was too blurry or cut off. A document with a mismatch or an unreadable field can&apos;t be accepted.</li>
              <li>Auto-match only helps. A staff member still decides every document.</li>
            </ul></details>
          {closed && app.reason && <div className="alert a-info"><div><b>Decision</b>{app.reason}</div></div>}
        </div>
      </div>

      {modal === "fix" && (
        <Modal id="fx-t" title={`What needs fixing in ${cur.label}?`} icon="alert" tone="red" maxWidth={560} onClose={() => setModal("")}
          sub="Pick one or more reasons. They are sent to the applicant word for word, so they know exactly what to re-upload."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setModal("")}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={async () => {
              if (!pickedCodes.length || (needsNote && note.trim().length < 10)) { setTried(true); return; }
              if (await decide({ action: "fix", reasons: pickedCodes, note }, ["Marked as needs fix", "It will be sent when you click Send back.", "error"])) setModal("");
            }}>Mark as needs fix</button></>}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
            {props.docReasons.map((r) => <label key={r.code} className={`chk${picked[r.code] ? " on-red" : ""}`}><input type="checkbox" checked={!!picked[r.code]} onChange={() => setPicked((p) => ({ ...p, [r.code]: !p[r.code] }))} /><span>{r.label}</span></label>)}
          </div>
          <div className="field"><label htmlFor="fx-n">Note to applicant <span className="muted" style={{ fontWeight: 400 }}>(required for Other)</span></label>
            <textarea id="fx-n" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional extra detail" /></div>
          {fixErr && <span className="err">{fixErr}</span>}
        </Modal>
      )}

      {modal === "reject" && (
        <Modal id="rj-t" title="Reject the whole application?" icon="alert" tone="red" maxWidth={540} onClose={() => setModal("")}
          sub="Use this only when fixing documents won't help. The applicant may apply again unless the reason is a banned match."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setModal("")}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={async () => {
              if (!rej || (rejReason?.needsNote && note.trim().length < 10)) { setTried(true); return; }
              setBusy(true);
              const r = await post(`/api/applications/${app.id}/reject`, { reason: rej, note });
              setBusy(false);
              if (!r.ok) { setTried(true); setErr(r.d.error); return; }
              setModal("");
              toast({ kind: "error", title: "Application rejected", body: "The applicant was told the reason and that they may apply again." });
              router.refresh();
            }}>Reject application</button></>}>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            <legend className="flabel" style={{ marginBottom: 6 }}>Reason<span className="req">*</span></legend>
            {props.appReasons.map((r) => <label key={r.code} className={`chk${rej === r.code ? " on-red" : ""}`}><input type="radio" name="rj" checked={rej === r.code} onChange={() => setRej(r.code)} style={{ accentColor: "#DC2626" }} /><span><b>{r.label}</b>{REJ_HINT[r.code]}</span></label>)}
          </fieldset>
          <div className="field"><label htmlFor="rj-n">Note to applicant</label><textarea id="rj-n" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          {rejErr && <span className="err">{rejErr}</span>}
        </Modal>
      )}
    </>
  );
}

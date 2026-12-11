"use client";
// Screen H interactions: pick a file (checked at once), fill the permit details, submit with an upload progress bar
// (03 5.1 steps 3 to 10). Field errors show after Submit, as on the screen; the server checks everything again.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import {
  PERMIT_TYPE_OPTIONS, PERMIT_UPLOADS_PER_HOUR, permitErrors, permitFileError, TYPE_HELP, TYPE_HELP_NONE, type PermitErrors, type PermitForm,
} from "@/lib/permit-rules";
import { addDays, deadlineLabel, mediumDate, todayISO } from "@/lib/time";

export type StatusCard = { cls: "a-warn" | "a-error" | "a-success"; title: string; text: string; expires?: string };
export type HistoryItem = { id: number; name: string; date: string; status: string; cls: string; why: string | null };

const drop = (o: PermitErrors, k: keyof PermitErrors): PermitErrors => { const c = { ...o }; delete c[k]; return c; };

const EMPTY: PermitForm = { type: "", biz: "", owner: "", no: "", exp: "", from: "", agree: false };

// "No file handy? Try:" (screen H): small sample files, made in the browser.
function samplePdf() {
  const body = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
  return new File([body], "Business_Permit_2026.pdf", { type: "application/pdf" });
}

export function PermitUploadClient(props: {
  vendor: { business: string; owner: string } | null; today: string; status: StatusCard; history: HistoryItem[];
  quota: { left: number; blocked: string | null };
}) {
  const { vendor, status, history } = props;
  const router = useRouter();
  const now = useNow();
  const today = todayISO(now);
  const [f, setF] = useState<PermitForm>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<PermitErrors>({});
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lost, setLost] = useState<number | null>(null);
  const [done, setDone] = useState("");
  const [fail, setFail] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  if (!vendor) return <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>No vendor record</b>This account isn&apos;t linked to a vendor. Contact the property office.</div></div>;

  const meta = file ? { name: file.name, size: file.size, type: file.type } : null;
  const fileErr = file ? permitFileError(meta) : "";
  const all = permitErrors(f, meta, { business: vendor.business, owner: vendor.owner }, today);
  const e: PermitErrors = submitted ? { ...all, ...server } : { ...(fileErr ? { file: fileErr } : {}), ...server };
  const n = submitted ? Object.keys(e).length : 0;
  const set = (k: keyof PermitForm) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setF({ ...f, [k]: ev.target.value });
    if (server[k as keyof PermitErrors]) setServer(drop(server, k as keyof PermitErrors));
  };
  const pick = (fl: File | null) => { setFile(fl); setDone(""); setLost(null); setServer(drop(server, "file")); };
  const cls = (k: keyof PermitErrors) => `input${e[k] ? " is-err" : ""}`;
  const err = (k: keyof PermitErrors, style?: React.CSSProperties) => e[k] ? <span className="err" style={style}><Icon name="alert" />{e[k]}</span> : null;

  function send() {
    const fd = new FormData();
    fd.append("file", file!);
    for (const [k, v] of Object.entries(f)) fd.append(k, String(v));
    setUploading(true); setProgress(0); setLost(null); setFail("");
    const x = new XMLHttpRequest();
    let pct = 0;
    x.upload.onprogress = (ev) => { if (ev.lengthComputable) { pct = Math.round((ev.loaded / ev.total) * 100); setProgress(pct); } };
    x.onerror = () => { setUploading(false); setLost(pct); };
    x.onload = () => {
      setUploading(false);
      let d: { error?: string; title?: string; fields?: PermitErrors; name?: string; exp?: string } = {};
      try { d = JSON.parse(x.responseText); } catch { /* keep empty */ }
      if (x.status === 201) {
        setProgress(100);
        setDone(`${d.name} (exp ${mediumDate(d.exp!)}) was uploaded.`);
        setF(EMPTY); setFile(null); setSubmitted(false); setServer({});
        router.refresh();
        return;
      }
      if (d.fields) { setServer(d.fields); setSubmitted(true); return; }
      setFail(d.error || "Upload failed. Try again.");
    };
    x.open("POST", "/api/permits");
    x.send(fd);
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (uploading) return;
    setSubmitted(true); setDone(""); setServer({}); setFail("");
    if (Object.keys(all).length || props.quota.blocked) return;
    send();
  }

  const expiring = status.expires ? ` (${deadlineLabel(status.expires, "expiring", now).toLowerCase()})` : "";

  return (
    <>
      <div><h1>Permit Compliance</h1><p className="muted" style={{ marginTop: 4 }}>Upload your current business permit. The Compliance Officer reviews it within 3 business days.</p></div>
      {done && <div className="alert a-success" role="status"><Icon name="check" /><div><b>Permit submitted for review</b>{done} You&apos;ll get a notification once it&apos;s approved or rejected.</div></div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))", gap: 24, alignItems: "start" }}>
        <form className="card" style={{ gridColumn: "span 2", minWidth: 0 }} onSubmit={submit} noValidate>
          <div className="card-h"><h2>Upload New Permit</h2><span className="small muted">{props.quota.left} of {PERMIT_UPLOADS_PER_HOUR} uploads left this hour</span></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 640, margin: "0 auto", width: "100%" }}>
            {n > 0 && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Please fix {n} {n === 1 ? "item" : "items"}</b>Your permit wasn&apos;t submitted.</div></div>}
            {(props.quota.blocked || fail) && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>{props.quota.blocked ? "Upload limit reached" : "Upload failed"}</b>{props.quota.blocked ?? fail}</div></div>}

            <div className="alert a-info" role="note"><Icon name="info" /><div><b>We only accept a permit issued to your verified business and owner</b>The business name and owner on the permit must match your verified account: <b style={{ display: "inline" }}>{vendor.business}</b>, owned by <b style={{ display: "inline" }}>{vendor.owner}</b>. A permit in another person&apos;s or business&apos;s name will be rejected, even if it is valid. If your details changed, ask the office to update your account first.</div></div>

            <div className="field"><label htmlFor="ptype">Permit type<span className="req">*</span></label>
              <select id="ptype" className={cls("type")} value={f.type} onChange={set("type")}>
                <option value="">Choose a type</option>
                {PERMIT_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {err("type")}<span className="help">{TYPE_HELP[f.type] ?? TYPE_HELP_NONE}</span></div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16 }}>
              <div className="field"><label htmlFor="pbiz">Business name on the permit<span className="req">*</span></label>
                <input id="pbiz" className={cls("biz")} placeholder="As printed on the permit" value={f.biz} onChange={set("biz")} autoComplete="off" />{err("biz")}</div>
              <div className="field"><label htmlFor="powner">Owner name on the permit<span className="req">*</span></label>
                <input id="powner" className={cls("owner")} placeholder="As printed on the permit" value={f.owner} onChange={set("owner")} autoComplete="off" />{err("owner")}</div>
            </div>

            <div className="field"><span className="flabel">Permit document<span className="req">*</span></span>
              {!file ? (
                <label className={`drop${e.file ? " is-err" : ""}`}
                  onDragOver={(ev) => ev.preventDefault()} onDrop={(ev) => { ev.preventDefault(); const fl = ev.dataTransfer.files?.[0]; if (fl) pick(fl); }}>
                  <input ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" aria-label="Choose permit file"
                    onChange={(ev) => { const fl = ev.target.files?.[0]; if (fl) pick(fl); ev.target.value = ""; }} />
                  <span className="ico ico-blue" style={{ width: 48, height: 48, borderRadius: "50%" }}><Icon name="upload" /></span>
                  <b style={{ color: "#1E293B" }}>Click to upload or drag and drop</b><span className="small muted">PDF, PNG or JPEG · max 5 MB · one file</span>
                </label>
              ) : (
                <div className="chip" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: "1px solid", borderRadius: 10, width: "100%", ...(fileErr || e.file ? { borderColor: "#FCA5A5", background: "#FEF2F2" } : { borderColor: "#86EFAC", background: "#F0FDF4" }) }}>
                  <span className="ico ico-blue"><Icon name="file" /></span>
                  <div style={{ flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</b>
                    <span className="small muted">{(file.size / 1048576).toFixed(2)} MB · {fileErr || e.file ? "not accepted" : "ready to upload"}</span></div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => pick(null)} aria-label="Remove file">Remove</button>
                </div>
              )}
              {err("file")}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><span className="small muted">No file handy? Try:</span>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => pick(samplePdf())}>Valid PDF</button>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => pick(new File(["PK"], "permit_scan.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }))}>Wrong type (.docx)</button>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => pick(new File([new Uint8Array(8808038)], "Permit_photo_raw.jpg", { type: "image/jpeg" }))}>Too large (8.4 MB)</button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16 }}>
              <div className="field"><label htmlFor="pno">Permit number<span className="req">*</span></label>
                <input id="pno" className={cls("no")} placeholder="e.g. BP-2026-00451" value={f.no} onChange={set("no")} autoComplete="off" />{err("no")}</div>
              {f.type === "special" && (
                <div className="field"><label htmlFor="pfrom">Permit start date<span className="req">*</span></label>
                  <input id="pfrom" className={cls("from")} type="date" value={f.from} onChange={set("from")} />{err("from")}
                  {!e.from && <span className="help">First day printed on the permit.</span>}</div>
              )}
              <div className="field"><label htmlFor="pexp">Permit expiration date<span className="req">*</span></label>
                <input id="pexp" className={cls("exp")} type="date" min={addDays(today, 1)} value={f.exp} onChange={set("exp")} />{err("exp")}
                {!e.exp && <span className="help">Must be a future date.</span>}</div>
            </div>

            <label className="check"><input type="checkbox" checked={f.agree} onChange={() => setF({ ...f, agree: !f.agree })} />I confirm this permit is authentic and was issued to {vendor.business} and {vendor.owner}.<span className="req">*</span></label>
            {err("agree", { marginTop: -10 })}

            {(uploading || (progress > 0 && progress < 100 && lost === null)) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }} className="small"><span>Uploading securely…</span><span>{progress}%</span></div>
                <div style={{ height: 8, background: "#E2E8F0", borderRadius: 6, overflow: "hidden" }}><div style={{ height: "100%", background: "#2563EB", width: `${progress}%` }} /></div>
              </div>
            )}
            {lost !== null && (
              <div className="alert a-error" role="alert"><Icon name="wifioff" /><div style={{ flex: 1 }}><b>Upload failed. Connection lost at {lost}%.</b>
                <button className="btn btn-secondary btn-sm" type="button" style={{ marginTop: 8 }} onClick={send}>Retry upload</button></div></div>
            )}

            <button className="btn btn-primary btn-block" type="submit" disabled={uploading}>{uploading && <span className="spin" />}{uploading ? "Uploading…" : "Submit Document for Review"}</button>
            <p className="small muted" style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "center" }}><Icon name="lock" size="sm" />Stored privately · scanned and renamed on upload · only you and Compliance can view it</p>
          </div>
        </form>

        <section className="card">
          <div className="card-h"><h2>Current Status</h2></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className={`alert ${status.cls}`} role="status"><Icon name={status.cls === "a-success" ? "check" : status.cls === "a-warn" ? "clock" : "alert"} /><div><b>{status.title}</b>{status.text}{expiring}</div></div>
            <span className="label">Document history</span>
            {history.length === 0 && <span className="small muted">No permits uploaded yet.</span>}
            {history.map((h) => (
              <div key={h.id} className="hist" data-permit={h.id} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: 12, border: "1px solid #F1F5F9", borderRadius: 10 }}>
                <Icon name="file" />
                <div style={{ flex: 1, minWidth: 0 }}><b style={{ color: "#1E293B", display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.name}</b>
                  <span className="small muted">{h.date}</span>
                  {h.why && <span className="small" style={{ display: "block", color: "#991B1B", marginTop: 4 }}>Reason: {h.why}</span>}</div>
                <span className={`badge ${h.cls}`}>{h.status}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

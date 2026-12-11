"use client";
// Screen E, the selected permit: preview through a signed link, the vendor record, the 8-item validation checklist
// (03 5.12) and the decision buttons. Approve stays disabled until every item is ticked; the server checks again.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { normName, PERMIT_CHECKS, PERMIT_STATUS } from "@/lib/permit-rules";
import { mediumDate, todayISO } from "@/lib/time";

type P = {
  id: number; vendorId: string; business: string; owner: string; unit: string | null; type: string; typeLabel: string; no: string;
  from: string | null; exp: string; status: string; live: string; bizOnPermit: string | null; ownerOnPermit: string | null;
  email: string | null; uploadedAt: string; fileName: string | null; size: number | null; url: string | null; same: string[];
  inPerson: boolean; reverify: boolean;
  checklist: { checks?: Record<string, boolean>; typed_no?: string; typed_exp?: string } | null;
  decided: { by: string | null; at: string | null; reason: string | null; note: string | null } | null;
};

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
  return { ok: !!r?.ok, d };
}

export function PermitReview({ p, canDecide, reasons, nextHref }: {
  p: P; canDecide: boolean; reasons: { code: string; label: string }[]; nextHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [checks, setChecks] = useState<Record<string, boolean>>(p.checklist?.checks ?? {});
  const [typedNo, setTypedNo] = useState(p.checklist?.typed_no ?? "");
  const [typedExp, setTypedExp] = useState(p.checklist?.typed_exp ?? "");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(false);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [srvErr, setSrvErr] = useState<Record<string, string>>({});

  const isImg = !!p.fileName && /\.(png|jpe?g)$/i.test(p.fileName);
  const kind = p.fileName?.split(".").pop()?.toUpperCase() ?? "";
  const bizOk = !p.bizOnPermit || normName(p.bizOnPermit) === normName(p.business);
  const ownerOk = !p.ownerOnPermit || normName(p.ownerOnPermit) === normName(p.owner);
  // Item 6: what the officer types as printed is compared with what the vendor entered.
  const noDiff = typedNo.trim() !== "" && normName(typedNo) !== normName(p.no);
  const expDiff = typedExp !== "" && typedExp !== p.exp;
  const expPast = typedExp !== "" && typedExp < todayISO();
  const validityOk = typedNo.trim() !== "" && typedExp !== "" && !noDiff && !expDiff && !expPast;
  const ticked = PERMIT_CHECKS.filter((c) => (c.k === "validity" ? validityOk && checks[c.k] : checks[c.k])).length;
  const left = PERMIT_CHECKS.length - ticked;
  const [st, badge] = PERMIT_STATUS[p.live] ?? [p.live, "b-gray"];
  const body = () => ({ checks: { ...checks, validity: validityOk && !!checks.validity }, typedNo, typedExp });

  async function act(path: string, ok: (d: Record<string, unknown>) => [string, string, "success" | "info" | "error"]) {
    setBusy(true); setSrvErr({});
    const r = await post(`/api/permits/${p.id}/${path}`, body());
    setBusy(false);
    if (!r.ok) {
      if (r.d.fields) setSrvErr(r.d.fields);
      toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error });
      return;
    }
    const [title, text, k] = ok(r.d);
    toast({ kind: k, title, body: text });
    router.push(nextHref);
    router.refresh();
  }

  const noteLen = note.trim().length;
  const rejErr = { code: tried && !code ? "Choose a reason." : srvErr.code, note: tried && noteLen < 10 ? "Reason must be at least 10 characters" : tried && noteLen > 500 ? "Reason must be at most 500 characters" : srvErr.note };

  return (
    <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden", display: "flex", flexDirection: "column" }} aria-label="Selected permit">
      <div style={{ background: "#F1F5F9", minHeight: 240, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#64748B", padding: 16, textAlign: "center" }}>
        {p.url && isImg ? <img src={p.url} alt={`Permit ${p.no}`} style={{ maxWidth: "100%", maxHeight: 360, objectFit: "contain", borderRadius: 8 }} /> : <Icon name="file" size="xl" />}
        <b style={{ color: "#334155" }}>{p.fileName ?? `Permit ${p.no}`}</b>
        <span className="small">{p.fileName ? `${p.size ? (p.size / 1048576).toFixed(1) + " MB · " : ""}${kind}${p.url ? " · opened via signed URL (expires in 5 min)" : ""}` : "Demo record: no file is stored for this permit."}</span>
        {p.url && !isImg && <a className="btn btn-secondary btn-sm" href={p.url} target="_blank" rel="noreferrer">Open {p.fileName}</a>}
      </div>
      <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
          <h3 style={{ margin: 0 }}>{p.business} · {p.typeLabel}</h3><span className={`badge ${badge}`} data-permit-status>{st}</span>
        </div>
        <dl className="kv" style={{ margin: 0 }}>
          <dt>Vendor</dt><dd>{p.business} ({p.vendorId}){p.unit ? ` · Unit ${p.unit}` : ""}</dd>
          <dt>Verified owner</dt><dd>{p.owner}</dd>
          <dt>Permit no.</dt><dd>{p.no}</dd>
          {p.from && <><dt>Valid from</dt><dd>{mediumDate(p.from)}</dd></>}
          <dt>Expiration</dt><dd>{mediumDate(p.exp)}</dd>
          {p.bizOnPermit && <><dt>Business on permit</dt><dd style={bizOk ? undefined : { color: "#B91C1C" }}>{p.bizOnPermit}{bizOk ? "" : " · doesn't match"}</dd></>}
          {p.ownerOnPermit && <><dt>Owner on permit</dt><dd style={ownerOk ? undefined : { color: "#B91C1C" }}>{p.ownerOnPermit}{ownerOk ? "" : " · doesn't match"}</dd></>}
          <dt>Uploaded by</dt><dd>{p.email ?? p.vendorId} · {p.uploadedAt}</dd>
        </dl>

        {p.inPerson && <div className="alert a-warn" role="note"><Icon name="warn" /><div><b>In-person check needed</b>3 permits in a row were rejected. Check the next permit with the vendor at the office.</div></div>}
        {p.reverify && p.type === "amended" && <div className="alert a-info" role="note"><Icon name="info" /><div><b>Re-verification needed</b>Amended permit: approving it confirms the vendor&apos;s updated details.</div></div>}
        {p.decided && (
          <div className={`alert ${p.live === "rejected" ? "a-error" : "a-success"}`} role="note"><Icon name={p.live === "rejected" ? "xcircle" : "check"} />
            <div><b>{p.live === "rejected" ? "Rejected" : "Approved"}{p.decided.by ? ` by ${p.decided.by}` : ""}{p.decided.at ? ` · ${p.decided.at}` : ""}</b>
              {p.live === "rejected" ? [p.decided.reason, p.decided.note].filter(Boolean).join(". ") : "Checklist saved with the decision."}</div></div>
        )}

        {(canDecide || p.checklist) && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="label">Validation checklist · {ticked} of {PERMIT_CHECKS.length}</span>
            {PERMIT_CHECKS.map((c, i) => {
              const on = c.k === "validity" ? validityOk && !!checks[c.k] : !!checks[c.k];
              const disabled = !canDecide || (c.k === "validity" && !validityOk);
              return (
                <div key={c.k} className={`chk${on ? " on" : ""}`} data-check={c.k} style={{ flexDirection: "column", cursor: "default" }}>
                  <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: disabled ? "default" : "pointer" }}>
                    <input type="checkbox" checked={on} disabled={disabled} onChange={() => setChecks({ ...checks, [c.k]: !checks[c.k] })} aria-label={`${i + 1}. ${c.t}`} />
                    <span><b>{i + 1}. {c.t}</b>{c.s}</span>
                  </label>
                  {c.k === "validity" && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginLeft: 26 }}>
                      <div className="field"><label htmlFor="tno" className="small">Permit number as printed</label>
                        <input id="tno" style={{ width: "100%", height: 38, marginTop: 0 }} className={`input${noDiff || srvErr.typedNo ? " is-err" : ""}`} value={typedNo} disabled={!canDecide} onChange={(e) => setTypedNo(e.target.value)} autoComplete="off" />
                        {(noDiff || srvErr.typedNo) && <span className="err"><Icon name="alert" />{noDiff ? `Doesn't match what the vendor entered (${p.no}).` : srvErr.typedNo}</span>}</div>
                      <div className="field"><label htmlFor="texp" className="small">Expiration date as printed</label>
                        <input id="texp" type="date" style={{ width: "100%", height: 38, marginTop: 0 }} className={`input${expDiff || expPast || srvErr.typedExp ? " is-err" : ""}`} value={typedExp} disabled={!canDecide} onChange={(e) => setTypedExp(e.target.value)} />
                        {(expDiff || expPast || srvErr.typedExp) && <span className="err"><Icon name="alert" />{expDiff ? `Doesn't match what the vendor entered (${mediumDate(p.exp)}).` : expPast ? "This permit is already expired. Reject it and ask for a current permit." : srvErr.typedExp}</span>}</div>
                    </div>
                  )}
                  {c.k === "unique" && (p.same.length
                    ? <span className="small" style={{ marginLeft: 26, color: "#B45309" }} role="note">Permit number also on file for {p.same.join(", ")}.</span>
                    : <span className="small" style={{ marginLeft: 26, color: "#15803D" }}>No other vendor uses this permit number.</span>)}
                </div>
              );
            })}
          </div>
        )}

        {canDecide && (
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", alignItems: "center" }}>
            <span className="small muted">{left ? `Tick all ${PERMIT_CHECKS.length} checks to approve (${left} left).` : "All checks ticked."}</span>
            {p.url && <a className="btn btn-secondary" href={`${p.url}&download=1`} download={p.fileName ?? undefined}><Icon name="file" />Download</a>}
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => { setModal(true); setTried(false); setCode(""); setNote(""); setSrvErr({}); }}>Reject</button>
            {p.status !== "city_verification" && <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => act("city", () => ["Marked for city verification", `${p.vendorId}'s permit stays in Pending Review until the city confirms it.`, "info"])}>Mark for city verification</button>}
            <button className="btn btn-success" type="button" disabled={busy || left > 0} onClick={() => act("approve", (d) => ["Permit approved", `Vendor ${d.vendorId} notified by email.`, "success"])}><Icon name="check" />Approve</button>
          </div>
        )}
      </div>

      {modal && (
        <Modal id="rj-t" title="Reject this permit?" icon="xcircle" tone="red" onClose={() => setModal(false)}
          sub="The vendor will be notified with your reason and asked to re-upload. This decision is logged."
          footer={<>
            <button className="btn btn-secondary" type="button" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={async () => {
              setTried(true);
              if (!code || noteLen < 10 || noteLen > 500) return;
              setBusy(true); setSrvErr({});
              const r = await post(`/api/permits/${p.id}/reject`, { code, note, ...body() });
              setBusy(false);
              if (!r.ok) { if (r.d.fields) { setSrvErr(r.d.fields); return; } toast({ kind: "error", title: r.d.title ?? "Not saved", body: r.d.error }); return; }
              setModal(false);
              toast({ kind: "error", title: "Permit rejected", body: `${p.business} (${p.vendorId}) was notified with your reason.` });
              if (r.d.flagged) toast({ kind: "warn", title: "In-person check needed", body: `${p.vendorId} had 3 permits rejected in a row.` });
              router.push(nextHref);
              router.refresh();
            }}>Reject Permit</button>
          </>}>
          <div className="field"><label htmlFor="rr">Reason category<span className="req">*</span></label>
            <select id="rr" className={`input${rejErr.code ? " is-err" : ""}`} value={code} onChange={(e) => setCode(e.target.value)}>
              <option value="">Choose a reason</option>
              {reasons.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
            </select>
            {rejErr.code && <span className="err"><Icon name="alert" />{rejErr.code}</span>}</div>
          <div className="field"><label htmlFor="rd">Details for the vendor<span className="req">*</span></label>
            <textarea id="rd" className={`input${rejErr.note ? " is-err" : ""}`} aria-invalid={!!rejErr.note} value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={600} />
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              {rejErr.note ? <span className="err"><Icon name="alert" />{rejErr.note}</span> : <span />}<span className="help">{noteLen} / 500</span></div></div>
        </Modal>
      )}
    </div>
  );
}

"use client";
// Screen AH, Apply as a vendor (03 5.6, 5.11, 5.13, 10.11). Every field is checked as it changes with the same rules
// the server runs on submit (lib/apply-rules). Registry matches come from /api/apply/check.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SelfieCamera } from "./SelfieCamera";
import { Icon } from "@/components/Icon";
import {
  applyErrors, applyPasswordRules, BUSINESS_TYPES, docList, fileProblem, ID_TYPES, NO_HIT, OK_MSG, PERMIT_TYPES, REGISTRATIONS, STEP_KEYS,
  type ApplyForm, type DocKey, type RegistryHit,
} from "@/lib/apply-rules";

type Unit = { code: string; label: string };
type Up = { state: "uploading" | "ok" | "err"; name: string; key?: string; err?: string; tries: number };

const EMPTY: ApplyForm = {
  email: "", email2: "", mobile: "", pw: "", pw2: "", name: "", bday: "", addr: "", idtype: "PhilSys National ID", idno: "",
  biz: "", btype: "food", reg: "DTI", regno: "", tin: "", unit: "", ptype: "new", pno: "", pexp: "", consent: false,
};

function Msg({ err, ok }: { err?: string; ok?: string }) {
  if (err) return <span className="err"><Icon name="alert" size="sm" />{err}</span>;
  if (ok) return <span className="okmsg"><Icon name="tick" size="sm" />{ok}</span>;
  return null;
}

export function ApplyClient(props: {
  today: string; units: Unit[]; maxMb: number; preUnit: string; skipAccount: boolean; prefillName: string; staff: boolean;
}) {
  const { today, units, maxMb, skipAccount, staff } = props;
  const [step, setStep] = useState(skipAccount ? 2 : 1);
  const [f, setF] = useState<ApplyForm>({ ...EMPTY, unit: units.some((u) => u.code === props.preUnit) ? props.preUnit : "", name: props.prefillName });
  const [touched, setTouched] = useState<Record<string, boolean>>(props.preUnit ? { unit: true } : {});
  const [showAll, setShowAll] = useState<Record<number, boolean>>({});
  const [up, setUp] = useState<Partial<Record<DocKey, Up>>>({});
  const [reg, setReg] = useState<{ for: string; hit: RegistryHit }>({ for: "", hit: NO_HIT });
  const [server, setServer] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failMsg, setFailMsg] = useState("");
  const [cam, setCam] = useState(false);
  const fileRefs = useRef<Partial<Record<DocKey, HTMLInputElement | null>>>({});

  // Registry check: debounced, against the server (03 10.11 steps 1 to 5).
  const regKey = JSON.stringify([skipAccount ? "" : f.email.trim().toLowerCase(), f.tin, f.idno, f.regno, f.biz]);
  useEffect(() => {
    if (reg.for === regKey) return;
    const t = setTimeout(async () => {
      const r = await fetch("/api/apply/check", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: skipAccount ? "" : f.email, tin: f.tin, idno: f.idno, regno: f.regno, biz: f.biz }),
      }).catch(() => null);
      // If the check can't be reached, don't trap the form: the server runs it again on submit (10.11 step 6).
      setReg({ for: regKey, hit: r?.ok ? await r.json() : NO_HIT });
    }, 250);
    return () => clearTimeout(t);
  }, [regKey, reg.for, f.email, f.tin, f.idno, f.regno, f.biz, skipAccount]);
  const checking = reg.for !== regKey;

  const uploaded = useMemo(() => Object.fromEntries(Object.entries(up).map(([k, v]) => [k, v?.state === "ok"])), [up]);
  const all = useMemo(() => ({ ...applyErrors(f, { today, reg: reg.hit, units: units.map((u) => u.code), uploaded, skipAccount }), ...server }),
    [f, today, reg.hit, units, uploaded, skipAccount, server]);
  const keys = STEP_KEYS[step] ?? [];
  const shown: Record<string, string> = {};
  const ok: Record<string, string> = {};
  for (const k of keys) {
    if (all[k] && (touched[k] || showAll[step])) shown[k] = all[k];
    else if (!all[k] && touched[k] && OK_MSG[k] && !(checking && ["email", "tin", "idno", "regno", "biz"].includes(k))) ok[k] = OK_MSG[k];
  }
  const cls = (k: string) => (shown[k] ? "is-err" : ok[k] ? "is-ok" : "");
  const bad = keys.filter((k) => all[k]);
  const n = bad.length;
  const regBusy = checking && (step === 2 || (step === 1 && !skipAccount));
  const left = n ? `${n === 1 ? "1 item left to fix" : `${n} items left to fix`}${all.docs && step === 3 ? ` (${all.docs})` : ""}` : "";

  const set = (k: keyof ApplyForm) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = ev.target.value;
    setF((p) => ({ ...p, [k]: v }));
    setTouched((p) => ({ ...p, [k]: true }));
    if (server[k]) setServer((s) => { const c = { ...s }; delete c[k]; return c; });
  };
  const go = (to: number) => () => { if (!bad.length && !regBusy) { setStep(to); window.scrollTo(0, 0); } };

  const docs = docList(f);
  // The ID is one item uploaded in two parts (front, then back); the counter counts items.
  const items = docs.filter((d) => !d.partOf).map((d) => [d, ...docs.filter((x) => x.partOf === d.k)]);
  const req = items.filter((g) => g[0].req);
  const upN = req.filter((g) => g.every((d) => up[d.k]?.state === "ok")).length;

  const pick = useCallback(async (k: DocKey, file: File) => {
    const tries = (up[k]?.tries ?? 0) + 1;
    setTouched((p) => ({ ...p, docs: true }));
    const pre = fileProblem(file.name, file.size, maxMb);
    if (pre) { setUp((p) => ({ ...p, [k]: { state: "err", name: file.name, err: pre, tries } })); return; }
    setUp((p) => ({ ...p, [k]: { state: "uploading", name: file.name, tries } }));
    const fd = new FormData();
    fd.set("file", file);
    const r = await fetch("/api/apply/upload", { method: "POST", body: fd }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) setUp((p) => ({ ...p, [k]: { state: "ok", name: d.name, key: d.key, tries } }));
    else setUp((p) => ({ ...p, [k]: { state: "err", name: file.name, err: d.error ?? "The upload didn't finish. Check your connection and try again.", tries } }));
  }, [up, maxMb]);

  async function submit() {
    if (all.consent) { setTouched((p) => ({ ...p, consent: true })); return; }
    setSubmitting(true);
    setFailMsg("");
    const files = Object.fromEntries(Object.entries(up).filter(([, v]) => v?.state === "ok").map(([k, v]) => [k, v!.key!]));
    const r = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form: f, files }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setSubmitting(false);
    if (r?.ok) { setDone(d.id); setStep(5); window.scrollTo(0, 0); return; }
    if (d.fields) {
      // Show the server's messages on the step that has them (5.13 step 5).
      setServer(d.fields);
      const first = [1, 2, 3, 4].find((s) => (STEP_KEYS[s] ?? []).some((k) => d.fields[k])) ?? 4;
      setShowAll({ 1: true, 2: true, 3: true, 4: true });
      setStep(skipAccount && first === 1 ? 2 : first);
      return;
    }
    setFailMsg(d.error ?? "Something went wrong on our side. Nothing was submitted. Try again.");
  }

  function fillDemo() {
    setF((p) => ({
      ...p, ...(skipAccount ? {} : { email: "carmen.rivera@lutong.demo", email2: "carmen.rivera@lutong.demo", mobile: "0917 555 0188", pw: "Lutong#2026", pw2: "Lutong#2026" }),
      name: "Carmen D. Rivera", bday: "1991-08-03", addr: "Purok 2, Barangay Tinago, Naga City", idno: "PSN-DEMO-7720", biz: "Tinago Lutong Bahay",
      regno: "DTI-DEMO-2101", tin: "301-554-118-000", unit: units[0]?.code ?? "", pno: "NC-BP-DEMO-2101", pexp: "2027-12-31",
    }));
    const t: Record<string, boolean> = {};
    for (const k of ["email", "email2", "mobile", "pw", "pw2", "name", "bday", "addr", "idno", "biz", "regno", "tin", "unit", "pno", "pexp"]) t[k] = true;
    setTouched((p) => ({ ...p, ...t }));
  }

  const labels = ["Account", "Owner and business", "Documents", "Review", "Submitted"];
  const digits = f.tin.replace(/\D/g, "");
  const noPermitYet = f.ptype === "later";
  const blocked = !!all.blocked && step === 2;

  const footer = (next: () => void, backable = true) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", borderTop: "1px solid #F1F5F9", paddingTop: 16 }}>
      {backable ? <button className="btn btn-secondary" type="button" onClick={() => setStep((s) => Math.max(1, s - 1))}>Back</button> : <span />}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {left && <span className="small" style={{ color: "#854D0E" }}>{left} <button type="button" className="linkbtn" onClick={() => setShowAll((p) => ({ ...p, [step]: true }))}>Show me</button></span>}
        <button className="btn btn-primary" type="button" onClick={next} disabled={n > 0 || regBusy}>Continue</button>
      </div>
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div><h1 style={{ fontSize: 28 }}>Apply as a vendor</h1><p className="muted" style={{ marginTop: 6 }}>Every field is checked as you type. You can continue once everything on a step is filled in correctly.</p></div>
        {step < 5 && <button className="btn btn-ghost btn-sm" type="button" onClick={fillDemo}>Fill demo data</button>}
      </div>

      <nav className="steps" aria-label="Application steps">
        {labels.map((l, i) => (
          <span key={l} style={{ display: "contents" }}>
            <div className={`step${i + 1 === step ? " on" : i + 1 < step ? " done" : ""}`}><i>{i + 1 < step ? "✓" : i + 1}</i>{l}</div>
            {i < 4 && <span className="sline" style={{ width: 28 }} />}
          </span>
        ))}
      </nav>

      {step === 1 && (
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div><h2>1. Create your account</h2><p className="small muted" style={{ marginTop: 4 }}>You&apos;ll use this to log in and track your application. Staff confirm your contact details when they review your documents.</p></div>
          <div className="grid2" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 }}>
            <div className="field"><label htmlFor="ap-email">Email address<span className="req">*</span></label>
              <div className="inwrap"><span className="lead"><Icon name="mail" /></span><input id="ap-email" className={`input has-lead ${cls("email")}`} type="email" value={f.email} onChange={set("email")} placeholder="name@business.ph" autoComplete="email" /></div>
              <Msg err={shown.email} ok={ok.email} /></div>
            <div className="field"><label htmlFor="ap-email2">Confirm email<span className="req">*</span></label>
              <input id="ap-email2" className={`input ${cls("email2")}`} type="email" value={f.email2} onChange={set("email2")} placeholder="Type it again" /><Msg err={shown.email2} ok={ok.email2} /></div>
            <div className="field"><label htmlFor="ap-mob">Mobile number<span className="req">*</span></label>
              <div className="inwrap"><span className="lead"><Icon name="phone" /></span><input id="ap-mob" className={`input has-lead ${cls("mobile")}`} inputMode="tel" value={f.mobile} onChange={set("mobile")} placeholder="09XX XXX XXXX" /></div>
              <Msg err={shown.mobile} ok={ok.mobile} /></div>
            <div />
            <div className="field"><label htmlFor="ap-pw">Password<span className="req">*</span></label>
              <input id="ap-pw" className={`input ${cls("pw")}`} type="password" value={f.pw} onChange={set("pw")} autoComplete="new-password" /><Msg err={shown.pw} ok={ok.pw} />
              <div className="pw-rules small">{applyPasswordRules(f.pw).map((r) => <span key={r.t} style={{ display: "block", color: r.ok ? "#15803D" : "#64748B" }}>{r.ok ? "✓" : "○"} {r.t}</span>)}</div></div>
            <div className="field"><label htmlFor="ap-pw2">Confirm password<span className="req">*</span></label>
              <input id="ap-pw2" className={`input ${cls("pw2")}`} type="password" value={f.pw2} onChange={set("pw2")} autoComplete="new-password" /><Msg err={shown.pw2} ok={ok.pw2} /></div>
          </div>
          <div className="alert a-info"><Icon name="info" /><div><b>No codes to enter</b>We don&apos;t send verification links or SMS codes. Type your email and number carefully. The compliance officer checks them against your documents, and the leasing office may call this number.</div></div>
          {footer(go(2), false)}
        </section>
      )}

      {step === 2 && (
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div><h2>2. Owner, business and unit</h2><p className="small muted" style={{ marginTop: 4 }}>Type details exactly as printed on your ID and registration. RentTrack compares them with your documents automatically.</p></div>
          <span className="sec-t">Business owner</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 }}>
            <div className="field"><label htmlFor="ap-name">Full name<span className="req">*</span></label>
              <input id="ap-name" className={`input ${cls("name")}`} value={f.name} onChange={set("name")} placeholder="First, middle and last name" /><Msg err={shown.name} ok={ok.name} /></div>
            <div className="field"><label htmlFor="ap-bd">Birthdate<span className="req">*</span></label>
              <input id="ap-bd" className={`input ${cls("bday")}`} type="date" value={f.bday} onChange={set("bday")} max={today} /><Msg err={shown.bday} ok={ok.bday} /></div>
            <div className="field" style={{ gridColumn: "span 2" }}><label htmlFor="ap-addr">Home address<span className="req">*</span></label>
              <input id="ap-addr" className={`input ${cls("addr")}`} value={f.addr} onChange={set("addr")} placeholder="House no., street, barangay, city" /><Msg err={shown.addr} ok={ok.addr} /></div>
            <div className="field"><label htmlFor="ap-idt">ID type<span className="req">*</span></label>
              <select id="ap-idt" className="input" value={f.idtype} onChange={set("idtype")}>{ID_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
            <div className="field"><label htmlFor="ap-idn">ID number<span className="req">*</span></label>
              <input id="ap-idn" className={`input ${cls("idno")}`} value={f.idno} onChange={set("idno")} placeholder="As printed on the ID" /><Msg err={shown.idno} ok={ok.idno} /></div>
          </div>
          <span className="sec-t">Business</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 }}>
            <div className="field"><label htmlFor="ap-biz">Business name<span className="req">*</span></label>
              <input id="ap-biz" className={`input ${cls("biz")}`} value={f.biz} onChange={set("biz")} placeholder="As registered with DTI, SEC or CDA" /><Msg err={shown.biz} ok={ok.biz} /></div>
            <div className="field"><label htmlFor="ap-type">Business type<span className="req">*</span></label>
              <select id="ap-type" className="input" value={f.btype} onChange={set("btype")}>{BUSINESS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
              <span className="help">Food businesses also need a Sanitary Permit</span></div>
            <div className="field"><label htmlFor="ap-reg">Registration<span className="req">*</span></label>
              <select id="ap-reg" className="input" value={f.reg} onChange={set("reg")}>{REGISTRATIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
            <div className="field"><label htmlFor="ap-regno">Registration number<span className="req">*</span></label>
              <input id="ap-regno" className={`input ${cls("regno")}`} value={f.regno} onChange={set("regno")} placeholder="From your certificate" /><Msg err={shown.regno} ok={ok.regno} /></div>
            <div className="field"><label htmlFor="ap-tin">TIN<span className="req">*</span></label>
              <input id="ap-tin" className={`input ${cls("tin")}`} value={f.tin} onChange={set("tin")} placeholder="000-000-000-000" /><Msg err={shown.tin} ok={ok.tin} /></div>
            <div className="field"><label htmlFor="ap-unit">Preferred unit<span className="req">*</span></label>
              <select id="ap-unit" className={`input ${cls("unit")}`} value={f.unit} onChange={set("unit")}>
                <option value="">Choose an available unit…</option>{units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}</select>
              <Msg err={shown.unit} ok={ok.unit} /><Link className="small" href="/units">Compare available units →</Link></div>
          </div>
          {blocked && <div className="alert a-warn" role="alert"><Icon name="info" /><div><b>We can&apos;t continue this application online</b>Please visit the property office with your valid ID. Staff will help you complete your application in person.</div></div>}
          <p className="small muted">Each business, TIN, ID number and registration number can be registered only once. Demo: TIN 100-200-304-000 is already registered; TIN 552-552-552-000 matches a record that can&apos;t apply online.</p>
          {footer(go(3), !skipAccount)}
        </section>
      )}

      {step === 3 && (
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 4 }}>
            <div><h2>3. Upload your documents</h2><p className="small muted" style={{ marginTop: 4 }}>PDF, PNG or JPEG, up to {maxMb} MB each. Each file is checked the moment you upload it.</p></div>
            <span className={`badge ${upN === req.length ? "b-green" : "b-yellow"}`}>{upN} of {req.length} required uploaded</span>
          </div>
          {items.map((g, i) => {
            const d = g[0];
            const u = up[d.k];
            const optHead = !d.req && (i === 0 || items[i - 1][0].req);
            if (g.length > 1) {
              const doneAll = g.every((x) => up[x.k]?.state === "ok");
              return (
                <div key={d.k} data-doc="idcard" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "10px 14px", border: `1px solid ${doneAll ? "#BBF7D0" : "#E2E8F0"}`, borderRadius: 12, background: doneAll ? "#F0FDF4" : "#fff" }}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <span className={`ico ${doneAll ? "ico-green" : "ico-slate"}`} style={{ width: 30, height: 30 }}><Icon name={doneAll ? "tick" : "file"} size="sm" /></span>
                    <div style={{ flex: 1 }}><b style={{ color: "#1E293B", display: "block", fontSize: 14 }}>Government-issued ID<span className="req">*</span></b><span className="small muted">{f.idtype} · upload the front, then the back</span></div>
                    {doneAll && <span className="badge b-green"><span className="dot" />Uploaded</span>}
                  </div>
                  {g.map((p, n) => {
                    const pu = up[p.k];
                    const pOk = pu?.state === "ok", pFail = pu?.state === "err", pBusy = pu?.state === "uploading";
                    const locked = n > 0 && up[g[n - 1].k]?.state !== "ok";
                    return (
                      <div key={p.k} data-doc={p.k} style={{ display: "flex", flexDirection: "column", gap: 6, marginLeft: 44, paddingTop: 8, borderTop: "1px solid #E2E8F0", opacity: locked ? 0.55 : 1 }}>
                        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                          <span className={`step-dot ${pOk ? "done" : ""}`} style={{ width: 24, height: 24, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, background: pOk ? "#16A34A" : "#E2E8F0", color: pOk ? "#fff" : "#475569" }}>{pOk ? <Icon name="tick" size="sm" /> : n + 1}</span>
                          <div style={{ flex: 1, minWidth: 180 }}><b style={{ color: "#1E293B", display: "block", fontSize: 13 }}>Step {n + 1} of {g.length}: {p.label}</b><span className="small muted">{locked ? "Upload the front of the ID first" : p.hint}</span></div>
                          {(pFail || pBusy) && <span className={`badge ${pFail ? "b-red" : "b-gray"}`}><span className="dot" />{pFail ? "Upload failed" : "Uploading…"}</span>}
                          <input ref={(el) => { fileRefs.current[p.k] = el; }} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" hidden aria-label={`File for ${p.label}`}
                            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void pick(p.k, file); }} />
                          <button className="btn btn-secondary btn-sm" type="button" disabled={pBusy || locked} onClick={() => fileRefs.current[p.k]?.click()}><Icon name="upload" size="sm" />{pOk ? "Replace" : pFail ? "Try again" : "Upload"}</button>
                        </div>
                        {pFail && <span className="err"><Icon name="xcircle" size="sm" />{pu!.err}</span>}
                        {pOk && <span className="okmsg"><Icon name="tick" size="sm" />{pu!.name} · PDF, PNG or JPEG under {maxMb} MB · checks passed</span>}
                      </div>
                    );
                  })}
                </div>
              );
            }
            const isOk = u?.state === "ok", failed = u?.state === "err", busy = u?.state === "uploading";
            return (
              <div key={d.k} style={{ display: "contents" }}>
              {optHead && <p className="flabel" style={{ marginTop: 8 }}>Supporting documents (not required)</p>}
              <div data-doc={d.k} style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 14px", border: `1px solid ${isOk ? "#BBF7D0" : failed ? "#FECACA" : "#E2E8F0"}`, borderRadius: 12, background: isOk ? "#F0FDF4" : failed ? "#FEF2F2" : "#fff" }}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                  <span className={`ico ${isOk ? "ico-green" : failed ? "ico-red" : "ico-slate"}`} style={{ width: 30, height: 30 }}><Icon name={isOk ? "tick" : "file"} size="sm" /></span>
                  <div style={{ flex: 1, minWidth: 220 }}><b style={{ color: "#1E293B", display: "block", fontSize: 14 }}>{d.label}{d.req && <span className="req">*</span>}</b><span className="small muted">{d.hint}</span></div>
                  {(isOk || failed || busy) && <span className={`badge ${isOk ? "b-green" : failed ? "b-red" : "b-gray"}`}><span className="dot" />{isOk ? "Uploaded" : failed ? "Upload failed" : "Uploading…"}</span>}
                  {d.k === "selfie"
                    ? <button className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={() => setCam(true)}><Icon name="camera" size="sm" />{isOk ? "Retake selfie" : failed ? "Try again" : "Take selfie"}</button>
                    : <>
                        <input ref={(el) => { fileRefs.current[d.k] = el; }} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" hidden aria-label={`File for ${d.label}`}
                          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void pick(d.k, file); }} />
                        <button className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={() => fileRefs.current[d.k]?.click()}><Icon name="upload" size="sm" />{isOk ? "Replace" : failed ? "Try again" : "Upload"}</button>
                      </>}
                </div>
                {failed && <span className="err"><Icon name="xcircle" size="sm" />{u!.err}</span>}
                {isOk && <span className="okmsg"><Icon name="tick" size="sm" />{u!.name} · PDF, PNG or JPEG under {maxMb} MB · checks passed</span>}
                {d.isPermit && (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12, paddingTop: 4 }}>
                      <div className="field"><label htmlFor="ap-pt">Permit type<span className="req">*</span></label>
                        <select id="ap-pt" className="input" value={f.ptype} onChange={set("ptype")}>{PERMIT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
                      <div className="field"><label htmlFor="ap-pno">Permit number<span className="req">*</span></label>
                        <input id="ap-pno" className={`input ${cls("pno")}`} value={f.pno} onChange={set("pno")} disabled={noPermitYet} placeholder="As printed" /><Msg err={noPermitYet ? "" : shown.pno} ok={noPermitYet ? "" : ok.pno} /></div>
                      <div className="field"><label htmlFor="ap-pexp">Expiration date<span className="req">*</span></label>
                        <input id="ap-pexp" className={`input ${cls("pexp")}`} type="date" value={f.pexp} onChange={set("pexp")} disabled={noPermitYet} /><Msg err={noPermitYet ? "" : shown.pexp} ok={noPermitYet ? "" : ok.pexp} /></div>
                    </div>
                    {noPermitYet && <div className="alert a-info"><Icon name="info" /><div><b>Conditional assignment</b>If verified, your unit can be reserved. Upload the permit for that unit within 30 days. You cannot open for business until it is approved.</div></div>}
                  </>
                )}
              </div>
              </div>
            );
          })}
          {cam && <SelfieCamera onClose={() => setCam(false)} onPhoto={(file) => void pick("selfie", file)} />}
          <p className="small muted">Applications must be submitted by the business owner. Applications filed by a representative are not accepted.</p>
          {footer(go(4))}
        </section>
      )}

      {step === 4 && (
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <h2>4. Review and submit</h2>
          <dl className="kv">
            <dt>Owner</dt><dd>{f.name} · {f.idtype}</dd><dt>Business</dt><dd>{f.biz} · {BUSINESS_TYPES.find((b) => b.value === f.btype)?.label}</dd>
            <dt>TIN</dt><dd>•••-•••-{digits.slice(6, 9)}{digits.length > 9 ? `-${digits.slice(9)}` : ""}</dd><dt>Unit</dt><dd>Unit {f.unit}</dd>
            {!skipAccount && <><dt>Email</dt><dd>{f.email}</dd><dt>Mobile</dt><dd>{f.mobile}</dd></>}
            <dt>Permit</dt><dd>{PERMIT_TYPES.find((p) => p.value === f.ptype)?.label}</dd><dt>Documents</dt><dd>{upN} of {req.length} required uploaded</dd>
          </dl>
          <div className="alert a-info"><Icon name="lock" /><div><b>Data Privacy Act of 2012 notice</b>Your ID and documents are used only to verify your identity and business and to manage your lease. Only compliance staff and the system administrator can view them, and each view is recorded.</div></div>
          <label className="check"><input type="checkbox" checked={f.consent} onChange={() => { setF((p) => ({ ...p, consent: !p.consent })); setTouched((p) => ({ ...p, consent: true })); }} />I confirm the information is true and I consent to the processing of my personal data for this application.<span className="req">*</span></label>
          <Msg err={shown.consent} />
          {failMsg && <div className="alert a-error" role="alert"><Icon name="alert" /><div>{failMsg}</div></div>}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", borderTop: "1px solid #F1F5F9", paddingTop: 16 }}>
            <button className="btn btn-secondary" type="button" onClick={() => setStep(3)}>Back</button>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>{left && <span className="small" style={{ color: "#854D0E" }}>{left}</span>}
              <button className="btn btn-primary" type="button" onClick={submit} disabled={n > 0 || submitting}>{submitting && <span className="spin" />}{submitting ? "Matching details and checking for duplicates…" : "Submit application"}</button></div>
          </div>
        </section>
      )}

      {step === 5 && done && (
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
          <div className="alert a-success" style={{ width: "100%" }} role="status"><Icon name="check" /><div><b>Application submitted</b>Reference {done}. You can see its status any time under Track my application.</div></div>
          <span className="badge b-yellow"><span className="dot" />Pending Verification</span>
          <div className="tl" style={{ width: "100%" }}>
            <div><b>Automatic checks done</b><span className="small muted">Your typed details were matched against your documents, and no duplicate record was found.</span></div>
            <div className="fut"><b>Staff review</b><span className="small muted">Usually 1 to 3 working days. If a document needs fixing, you&apos;ll be told which one and why, and you can re-upload it.</span></div>
            <div className="fut"><b>Verified</b><span className="small muted">You get your vendor ID and the leasing office contacts you about Unit {f.unit}.</span></div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {staff ? <Link className="btn btn-primary" href={`/compliance/applications/${done}`}>Open in Applications</Link> : <Link className="btn btn-primary" href="/apply/status">Track my application</Link>}
          </div>
        </section>
      )}
    </>
  );
}

"use client";
// Screen AN, Settings · Violations & Verification. Numbers are saved to `settings`; the switches show fixed behaviour.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { FixSummary, Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { settingsErrors, VIOLATION_FIELDS, type SettingField } from "@/lib/settings-rules";

const VERIFY: [string, string, boolean, boolean][] = [
  ["Contact details checked by staff", "No email link or SMS code. Staff confirm email and mobile during review", true, true],
  ["Email notices", "Send status emails through the free SMTP account (in-app notices always on)", true, false],
  ["Selfie holding the ID", "Compared with the ID photo by the reviewer", true, false],
  ["Sanitary Permit for food businesses", "Required when business type is Food and beverage", true, false],
  ["Fire Safety Inspection Certificate", "Ask every applicant for an FSIC", false, false],
  ["Allow conditional assignment", "Reserve a unit before the permit is issued", true, false],
];
const MATCH: [string, string, boolean, boolean][] = [
  ["Block on ID number, TIN or registration number", "Exact match with a banned vendor blocks the application", true, true],
  ["Flag on name and birthdate, email or mobile", "Sends the application for a closer look", true, false],
];

function Switches({ rows }: { rows: [string, string, boolean, boolean][] }) {
  return <div>{rows.map(([t, d, on, always]) => (
    <div key={t} style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid #F1F5F9" }}>
      <div><b style={{ color: "#1E293B", fontSize: 14 }}>{t}</b>{always && <> <span className="badge b-gray">Always on</span></>}<div className="small muted">{d}</div></div>
      <span className={`toggle${on ? "" : " off"}`} role="img" aria-label={on ? "On" : "Off"} />
    </div>))}</div>;
}

export function SettingsViolations({ values, nav }: { values: Record<string, string>; nav: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(values);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState(false);
  const [pw, setPw] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = Object.keys(v).some((k) => v[k] !== values[k]);

  const field = (f: SettingField) => (
    <div className="field" key={f.key}><label htmlFor={f.id}>{f.label}<span className="req">*</span></label>
      <input id={f.id} className={`input ${errs[f.key] ? "is-err" : ""}`} inputMode="numeric" value={v[f.key]} aria-invalid={!!errs[f.key]}
        onChange={(e) => { setV({ ...v, [f.key]: e.target.value }); if (errs[f.key]) { const c = { ...errs }; delete c[f.key]; setErrs(c); } }} />
      {errs[f.key] ? <span className="err"><Icon name="alert" />{errs[f.key]}</span> : <span className="help">{f.help}</span>}</div>
  );
  const grid = (fs: SettingField[], cols: number) => <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`, gap: 14 }}>{fs.map(field)}</div>;
  const [pen, esc, perm, priv] = VIOLATION_FIELDS;

  async function save() {
    setPwErr(""); setBusy(true);
    const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: v, password: pw }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
    setBusy(false);
    if (r?.ok) { setAsk(false); setPw(""); toast({ kind: "success", title: "Settings saved", body: d.changed ? `${d.changed} ${d.changed === 1 ? "value" : "values"} changed. The change was logged.` : "Nothing changed." }); router.refresh(); return; }
    if (d.fields?.password) { setPwErr(d.fields.password); return; }
    if (d.fields) { setErrs(d.fields); setAsk(false); return; }
    toast({ kind: "error", title: d.title ?? "Not saved", body: d.error });
  }

  return (
    <>
      <div className="ph"><div><h1>Settings</h1><p>Changes apply to the next nightly check, billing run or application. Saving asks for your password again, and every change is audited.</p></div>
        <button className="btn btn-primary" type="button" disabled={!dirty} onClick={() => { const e = settingsErrors(v); setErrs(e); if (!Object.keys(e).length) { setAsk(true); setPw(""); setPwErr(""); } }}>Save changes</button></div>
      <FixSummary n={Object.keys(errs).length} what="Your changes weren't saved." />
      <section className="card" style={{ overflow: "hidden" }}>{nav}
        <div className="card-b" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(380px,100%),1fr))", gap: 28 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}><h3>{pen.group}</h3>{grid(pen.fields, 3)}
            <h3 style={{ marginTop: 8 }}>{esc.group}</h3>{grid(esc.fields, 3)}{grid(perm.fields, 2)}
            <div className="alert a-info"><Icon name="info" /><div><b>Staff always confirm</b>RentTrack recommends suspension and termination but never applies them on its own. This cannot be turned off.</div></div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}><h3>Applicant verification</h3><Switches rows={VERIFY} />
            <h3 style={{ marginTop: 8 }}>Duplicate and ban matching</h3><Switches rows={MATCH} />
            <h3 style={{ marginTop: 8 }}>{priv.group}</h3>{grid(priv.fields, 2)}
          </div>
        </div></section>
      {ask && (
        <Modal id="sp-t" title="Confirm with your password" icon="lock" tone="blue" onClose={() => setAsk(false)} sub="Settings change how RentTrack treats every vendor. The change is audited."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setAsk(false)}>Cancel</button><button className="btn btn-primary" type="button" disabled={busy || !pw} onClick={save}>{busy && <span className="spin" />}Save changes</button></>}>
          <div className="field"><label htmlFor="sp-p">Your password<span className="req">*</span></label>
            <input id="sp-p" className={`input ${pwErr ? "is-err" : ""}`} type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setPwErr(""); }} />
            {pwErr && <span className="err"><Icon name="alert" />{pwErr}</span>}</div>
        </Modal>
      )}
    </>
  );
}

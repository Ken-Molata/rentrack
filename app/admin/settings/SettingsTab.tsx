"use client";
// Screen T tabs with stored numbers (Billing, Security): edit, range-check, confirm with the password, save (03 6.4).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { settingsErrors, type SettingField } from "@/lib/settings-rules";

export function SettingsTab({ fields, values, nav, title }: { fields: SettingField[]; values: Record<string, string>; nav: React.ReactNode; title: string }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(values);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState(false);
  const [pw, setPw] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = fields.some((f) => v[f.key] !== values[f.key]);
  const save = async () => {
    setBusy(true);
    const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: v, password: pw }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "No connection. Try again." };
    setBusy(false);
    if (r?.ok) { setAsk(false); toast({ kind: "success", title: "Settings saved", body: d.changed ? `${d.changed} ${d.changed === 1 ? "value" : "values"} changed. The change was logged.` : "Nothing changed." }); router.refresh(); return; }
    if (d.fields?.password) { setPwErr(d.fields.password); return; }
    setAsk(false); setErrs(d.fields ?? {}); toast({ kind: "error", title: d.title ?? "Not saved", body: d.error });
  };
  return (
    <>
      <div className="ph"><div><h1>Settings</h1><p>Changes apply to the next login, billing run or nightly check. Saving asks for your password again, and every change is audited.</p></div>
        <button className="btn btn-primary" type="button" disabled={!dirty} onClick={() => { const e = settingsErrors(v, fields); setErrs(e); if (!Object.keys(e).length) { setAsk(true); setPw(""); setPwErr(""); } }}>Save changes</button></div>
      <section className="card" style={{ overflow: "hidden" }}>{nav}
        <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }}><h3>{title}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16 }}>
            {fields.map((f) => (
              <div className="field" key={f.key}><label htmlFor={f.id}>{f.label}<span className="req">*</span></label>
                <input id={f.id} className={`input ${errs[f.key] ? "is-err" : ""}`} inputMode="numeric" value={v[f.key] ?? ""} onChange={(e) => { setV({ ...v, [f.key]: e.target.value }); setErrs({}); }} />
                {errs[f.key] ? <span className="err"><Icon name="alert" />{errs[f.key]}</span> : <span className="small muted">{f.help}</span>}</div>
            ))}</div></div></section>
      {ask && (
        <Modal id="st-pw" title="Confirm with your password" icon="lock" tone="blue" onClose={() => setAsk(false)}
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setAsk(false)}>Cancel</button><button className="btn btn-primary" type="button" disabled={busy || !pw} onClick={save}>{busy && <span className="spin" />}Save changes</button></>}>
          <div className="field"><label htmlFor="st-p">Password<span className="req">*</span></label>
            <input id="st-p" type="password" className={`input ${pwErr ? "is-err" : ""}`} value={pw} onChange={(e) => { setPw(e.target.value); setPwErr(""); }} autoComplete="current-password" />
            {pwErr && <span className="err"><Icon name="alert" />{pwErr}</span>}</div>
        </Modal>
      )}
    </>
  );
}

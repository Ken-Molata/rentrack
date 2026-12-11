"use client";
// "Edit details" for the office (team decision 2026-12-11): correct a vendor's or applicant's typed details after
// checking their valid ID. Every field is required; a reason is required; the change is audited.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { useToast } from "./Toaster";

export type DetailValues = { business_name: string; owner_name: string; owner_birthdate: string; id_type: string; id_number: string; registration_no: string; tin: string; email: string; mobile: string };
const ID_TYPES = ["PhilSys National ID", "Passport", "Driver's license", "UMID", "PRC ID"];

export function EditDetails({ endpoint, initial, hasLogin, who }: { endpoint: string; initial: DetailValues; hasLogin: boolean; who: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ ...initial, reason: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const field = (k: keyof typeof v, label: string, type = "text") => (
    <div className="field"><label htmlFor={`ed-${k}`}>{label}<span className="req">*</span></label>
      <input id={`ed-${k}`} className={`input${err[k] ? " is-err" : ""}`} type={type} value={v[k]} onChange={set(k)} />
      {err[k] && <span className="err"><Icon name="alert" size="sm" />{err[k]}</span>}</div>
  );
  async function save() {
    setBusy(true);
    const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { setErr(d.fields ?? { reason: d.error ?? "Could not save. Try again." }); return; }
    setOpen(false);
    toast({ kind: "success", title: "Details updated", body: `Changed: ${d.changed.join(", ")}.${d.permitNeeded ? " The vendor was asked to upload an amended permit." : ""}` });
    router.refresh();
  }
  return (
    <>
      <button className="btn btn-secondary" type="button" onClick={() => { setV({ ...initial, reason: "" }); setErr({}); setOpen(true); }}><Icon name="user" size="sm" />Edit details</button>
      {open && (
        <Modal id="ed-h" title="Edit details" icon="user" tone="blue" maxWidth={640} onClose={() => setOpen(false)} closeButton
          sub={<>Check {who}&apos;s valid ID before changing anything. Every field is required. The change is logged with your name and the reason.</>}
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>{busy && <span className="spin" />}Save changes</button></>}>
          <div className="grid2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {field("business_name", "Business name")}{field("owner_name", "Owner name")}
            {field("owner_birthdate", "Birthdate", "date")}
            <div className="field"><label htmlFor="ed-id_type">ID type<span className="req">*</span></label>
              <select id="ed-id_type" className="input" value={v.id_type} onChange={set("id_type")}>{ID_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              {err.id_type && <span className="err"><Icon name="alert" size="sm" />{err.id_type}</span>}</div>
            {field("id_number", "ID number")}{field("registration_no", "Registration number")}{field("tin", "TIN")}
            {hasLogin && <>{field("email", "Email", "email")}{field("mobile", "Mobile number")}</>}
          </div>
          {!hasLogin && <p className="small muted">This record has no login account, so there is no email or mobile to edit.</p>}
          <div className="field" style={{ marginTop: 12 }}><label htmlFor="ed-reason">Reason for the change<span className="req">*</span></label>
            <textarea id="ed-reason" className={`input${err.reason ? " is-err" : ""}`} rows={3} value={v.reason} onChange={set("reason")} placeholder="e.g. TIN typed wrong; checked against BIR Form 2303 at the office" />
            {err.reason && <span className="err"><Icon name="alert" size="sm" />{err.reason}</span>}</div>
        </Modal>
      )}
    </>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toaster";
import { contactSchema, fieldErrors } from "@/lib/validation";

export function ContactForm(props: { contactPerson: string; mobile: string; emailReminders: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [contactPerson, setContactPerson] = useState(props.contactPerson);
  const [mobile, setMobile] = useState(props.mobile);
  const [emailReminders, setEmailReminders] = useState(props.emailReminders);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = { contactPerson, mobile, emailReminders };
    const f = fieldErrors(contactSchema, data);
    setErrs(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    const res = await fetch("/api/portal/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    setBusy(false);
    if (res.ok) { toast({ kind: "success", title: "Contact saved", body: "Your contact details were updated." }); router.refresh(); }
    else { const d = await res.json().catch(() => ({})); if (d.field) setErrs({ [d.field]: d.error }); else toast({ kind: "error", title: "Contact not saved", body: "Try again in a moment." }); }
  }
  return (
    <form className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="v1">Contact person<span className="req" aria-hidden="true">*</span></label>
        <input id="v1" className={`input ${errs.contactPerson ? "is-err" : ""}`} value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
        {errs.contactPerson && <span className="err"><Icon name="alert" size="sm" />{errs.contactPerson}</span>}</div>
      <div className="field"><label htmlFor="v2">Mobile number<span className="req" aria-hidden="true">*</span></label>
        <input id="v2" className={`input ${errs.mobile ? "is-err" : ""}`} value={mobile} inputMode="tel" onChange={(e) => setMobile(e.target.value)} aria-invalid={!!errs.mobile} />
        {errs.mobile && <span className="err"><Icon name="alert" size="sm" />{errs.mobile}</span>}</div>
      <label className="check"><input type="checkbox" checked={emailReminders} onChange={(e) => setEmailReminders(e.target.checked)} />Email me payment and permit reminders</label>
      <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }} disabled={busy}>{busy && <span className="spin" />}Save contact</button>
    </form>
  );
}

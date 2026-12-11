"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toaster";
import { fieldErrors, profileSchema } from "@/lib/validation";

export function ProfileForm(props: { fullName: string; email: string; mobile: string; role: string }) {
  const toast = useToast();
  const router = useRouter();
  const [fullName, setFullName] = useState(props.fullName);
  const [mobile, setMobile] = useState(props.mobile);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = fieldErrors(profileSchema, { fullName, mobile });
    setErrs(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    const res = await fetch("/api/account/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fullName, mobile }) });
    setBusy(false);
    if (res.ok) { toast({ kind: "success", title: "Profile saved", body: "Your details were updated." }); router.refresh(); }
    else { const d = await res.json().catch(() => ({})); if (d.field) setErrs({ [d.field]: d.error }); else toast({ kind: "error", title: "Profile not saved", body: "Try again in a moment." }); }
  }
  return (
    <form className="card-b" style={{ display: "flex", flexDirection: "column", gap: 16 }} onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="p1">Full name<span className="req" aria-hidden="true">*</span></label>
        <input id="p1" className={`input ${errs.fullName ? "is-err" : ""}`} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        {errs.fullName && <span className="err"><Icon name="alert" size="sm" />{errs.fullName}</span>}</div>
      <div className="field"><label htmlFor="p2">Email</label><input id="p2" className="input" value={props.email} disabled />
        <span className="help">Only another System Administrator can change your email.</span></div>
      <div className="field"><label htmlFor="p3">Phone</label>
        <input id="p3" className={`input ${errs.mobile ? "is-err" : ""}`} value={mobile} onChange={(e) => setMobile(e.target.value)} />
        {errs.mobile && <span className="err"><Icon name="alert" size="sm" />{errs.mobile}</span>}</div>
      <div className="field"><label htmlFor="p4">Role</label><input id="p4" className="input" value={props.role} disabled /></div>
      <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }} disabled={busy}>{busy && <span className="spin" />}Save profile</button>
    </form>
  );
}

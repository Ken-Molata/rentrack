"use client";
// Screen AB (03 2.2). Same message whether or not the email has an account.
import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthCardPage, BrandHeading } from "@/components/auth/AuthAside";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toaster";
import { countdown } from "@/lib/time";
import { fieldErrors, forgotSchema } from "@/lib/validation";

const RESEND_SECONDS = 58;

export function ForgotForm() {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [limit, setLimit] = useState<{ used: number; limit: number; nextInMinutes: number | null } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const errs = fieldErrors(forgotSchema, { email });
    setErr(errs.email ?? "");
    if (errs.email) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(data.error ?? "Enter a valid email, e.g. name@company.com"); return; }
      setSentTo(email.trim());
      setResendIn(RESEND_SECONDS);
      setLimit({ used: data.used, limit: data.limit, nextInMinutes: data.nextInMinutes });
    } catch {
      toast({ kind: "error", title: "You're offline", body: "Changes can't be saved until you reconnect." });
    } finally { setBusy(false); }
  }

  if (sentTo) {
    const exhausted = !!limit && limit.used >= limit.limit;
    return (
      <AuthCardPage>
        <div className="card" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14 }}>
          <span className="ico ico-green" style={{ width: 52, height: 52, borderRadius: "50%" }}><Icon name="mail" size="lg" /></span>
          <h2>Check your email</h2>
          <p className="small muted" style={{ fontSize: 13 }}>If an account exists for <b style={{ color: "#1E293B" }}>{sentTo}</b>, a reset link is on its way. It expires in 30 minutes and works once.</p>
          <button className="btn btn-secondary btn-block" type="button" disabled={resendIn > 0 || exhausted || busy} onClick={() => send()}>
            {resendIn > 0 ? `Resend in ${countdown(resendIn)}` : "Send reset link"}</button>
          {exhausted && (
            <div className="alert a-warn"><Icon name="warn" /><div><b>{limit!.used} of {limit!.limit} requests used</b>You can ask for another link in {limit!.nextInMinutes} minutes.</div></div>
          )}
          <p className="small muted" style={{ textAlign: "center" }}>No email after a few minutes? Visit the property office with your valid ID and ask for a password link.</p>
          <Link className="small" href="/login" style={{ textAlign: "center" }}>← Back to login</Link>
        </div>
      </AuthCardPage>
    );
  }

  return (
    <AuthCardPage>
      <form className="card" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14 }} onSubmit={send} noValidate>
        <BrandHeading />
        <h2>Forgot your password?</h2>
        <p className="small muted" style={{ fontSize: 13 }}>Enter your account email and we&apos;ll send a reset link.</p>
        <div className="field">
          <label htmlFor="f1">Email address<span className="req" aria-hidden="true">*</span></label>
          <input id="f1" className={`input ${err ? "is-err" : ""}`} type="email" autoComplete="username" placeholder="name@company.com"
            value={email} onChange={(e) => { setEmail(e.target.value); if (err) setErr(""); }} aria-invalid={!!err} />
          {err && <span className="err"><Icon name="alert" size="sm" />{err}</span>}
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy && <span className="spin" />}Send reset link</button>
        <p className="small muted" style={{ textAlign: "center" }}>No email after a few minutes? Visit the property office with your valid ID and ask for a password link.</p>
          <Link className="small" href="/login" style={{ textAlign: "center" }}>← Back to login</Link>
      </form>
    </AuthCardPage>
  );
}

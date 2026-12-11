"use client";
// Screen A, /login (03 2.1). Text copied from ui/Login.dc.html and ui/Auth-States.dc.html.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { flashNext, useToast } from "@/components/Toaster";
import { countdown } from "@/lib/time";
import { fieldErrors, loginEmail, loginSchema } from "@/lib/validation";

export function LoginForm(props: { next: string; expired: boolean; loggedOut: boolean; reset: boolean }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [emailErr, setEmailErr] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [capsOn, setCapsOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [lockLeft, setLockLeft] = useState(0);
  const [refused, setRefused] = useState<string | null>(null);
  const [refusedMsg, setRefusedMsg] = useState("");

  useEffect(() => {
    if (props.loggedOut) toast({ kind: "success", title: "You've been logged out", body: "Your session ended securely." });
    if (props.reset) toast({ kind: "success", title: "Password updated", body: "Log in with your new password. Other sessions were signed out." });
  }, [props.loggedOut, props.reset, toast]);

  useEffect(() => {
    if (!lockUntil) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000));
      setLockLeft(left);
      if (left === 0) { setLockUntil(null); setAttemptsLeft(null); }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [lockUntil]);

  const locked = !!lockUntil && lockLeft > 0;
  const vEmail = (v: string) => { const r = loginEmail.safeParse(v); return r.success ? "" : r.error.issues[0].message; };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked || loading) return;
    const errs = fieldErrors(loginSchema, { email, password: pw });
    setEmailErr(errs.email ?? "");
    setPwErr(errs.password ?? "");
    setRefused(null);
    if (errs.email || errs.password) return; // the request is not sent until both fields pass
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: pw, remember, next: props.next || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        flashNext({ kind: "success", title: "Logged in", body: `Welcome back, ${data.name}.` });
        window.location.href = data.redirect;
        return;
      }
      setPw("");
      if (res.status === 429 && !data.locked) {
        toast({ kind: "error", title: "Slow down a little", body: "Too many requests. Try again in 30 seconds." });
      } else if (res.status === 429) {
        setLockUntil(Date.now() + (data.retryAfter ?? 900) * 1000);
        setAttemptsLeft(null);
      } else if (res.status === 403) {
        setRefused(data.refused ?? "banned");
        setRefusedMsg(data.error);
        setAttemptsLeft(null);
      } else if (res.status === 401) {
        setAttemptsLeft(data.attemptsLeft);
      } else {
        toast({ kind: "error", title: "Something went wrong", body: "Your data is safe. Try again in a moment." });
      }
    } catch {
      toast({ kind: "error", title: "You're offline", body: "Changes can't be saved until you reconnect." });
    } finally {
      setLoading(false);
    }
  }

  // Deactivated: its own card (Auth-States 04). Text from 08 D4.
  if (refused === "deactivated") {
    return (
      <div className="card" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }} role="alert">
        <span className="ico ico-slate" style={{ width: 56, height: 56, borderRadius: "50%" }}><Icon name="lock" size="lg" /></span>
        <h2>Account deactivated</h2>
        <p className="muted small">{refusedMsg}</p>
        <span className="badge b-gray"><span className="dot" />Deactivated</span>
        <button className="btn btn-secondary btn-block" type="button" onClick={() => { setRefused(null); setEmail(""); }}>Back to login</button>
      </div>
    );
  }

  const emailCls = emailErr ? "is-err" : email && !vEmail(email) ? "is-ok" : "";
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 style={{ fontSize: 28 }}>Log in to RentTrack</h1>
        <p className="muted">Use the account issued by your property administrator.</p>
      </div>

      {props.expired && !locked && (
        <div className="alert a-warn" role="status"><Icon name="clock" /><div><b>Session expired</b>Log in again to continue. You&apos;ll return to the page you were on.</div></div>
      )}
      {props.loggedOut && !locked && (
        <div className="alert a-success" role="status"><Icon name="check" /><div><b>You&apos;ve been logged out</b>Your session ended securely.</div></div>
      )}
      {refused === "banned" && (
        <div className="alert a-error" role="alert"><Icon name="xcircle" /><div>{refusedMsg}</div></div>
      )}
      {locked && (
        <div className="alert a-error" role="alert"><Icon name="lock" /><div><b>Too many login attempts</b>For your security, sign-in is paused. Try again in{" "}
          <b style={{ display: "inline", fontVariantNumeric: "tabular-nums" }}>{countdown(lockLeft)} min</b> or{" "}
          <Link href="/forgot-password">reset your password</Link>.{" "}
          <span style={{ display: "block", marginTop: 4, fontSize: 12 }}>Error 429 · this attempt was logged with your IP address.</span></div></div>
      )}
      {!locked && attemptsLeft !== null && (
        <div className="alert a-error" role="alert"><Icon name="xcircle" /><div><b>Invalid email or password</b>
          Check your details and try again. {attemptsLeft}{attemptsLeft === 1 ? " attempt" : " attempts"} remaining before a 15-minute lockout.</div></div>
      )}
      {!locked && attemptsLeft === 1 && (
        <div className="alert a-warn" role="status"><Icon name="warn" /><div><b>Last attempt before lockout</b>One more failed attempt locks sign-in for 15 minutes.</div></div>
      )}

      <form className="card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 18 }} onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="email">Email address<span className="req" aria-hidden="true">*</span></label>
          <div className="inwrap"><span className="lead"><Icon name="mail" /></span>
            <input id="email" name="email" className={`input has-lead ${emailCls}`} type="email" autoComplete="username"
              placeholder="name@company.com" value={email} disabled={locked}
              onChange={(e) => { setEmail(e.target.value); if (emailErr) setEmailErr(vEmail(e.target.value)); }}
              onBlur={() => { if (email) setEmailErr(vEmail(email)); }}
              aria-invalid={!!emailErr} aria-describedby="email-msg" required /></div>
          {emailErr && <span className="err" id="email-msg"><Icon name="alert" size="sm" />{emailErr}</span>}
        </div>

        <div className="field">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <label htmlFor="pw" className="flabel">Password<span className="req" aria-hidden="true">*</span></label>
            <Link href="/forgot-password" className="small">Forgot password?</Link>
          </div>
          <div className="inwrap"><span className="lead"><Icon name="lock" /></span>
            <input id="pw" name="password" className={`input has-lead ${pwErr ? "is-err" : ""}`} type={showPw ? "text" : "password"}
              autoComplete="current-password" placeholder="Enter your password" value={pw} disabled={locked}
              onChange={(e) => { setPw(e.target.value); if (pwErr) setPwErr(e.target.value ? "" : "Password is required."); }}
              onKeyUp={(e) => setCapsOn(e.getModifierState?.("CapsLock") ?? false)}
              aria-invalid={!!pwErr} aria-describedby="pw-msg" required style={{ paddingRight: 44 }} />
            <button className="trail" type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? "Hide password" : "Show password"}>
              <Icon name={showPw ? "eyeoff" : "eye"} /></button></div>
          {pwErr && <span className="err" id="pw-msg"><Icon name="alert" size="sm" />{pwErr}</span>}
          {capsOn && !pwErr && <span className="err" style={{ color: "#854D0E" }}><Icon name="warn" size="sm" />Caps Lock is on</span>}
        </div>

        <label className="check"><input type="checkbox" checked={remember} onChange={() => setRemember(!remember)} />Keep me signed in on this device (7 days)</label>

        <button className="btn btn-primary btn-block" type="submit" disabled={locked || loading}>
          {loading && <span className="spin" />}{locked ? "Locked — try again later" : loading ? "Verifying…" : "Log in"}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }} className="small muted">
          <Icon name="shield" size="sm" />HTTPS · 5 attempts per 15 min · sessions expire after 15 min idle
        </div>
      </form>
    </>
  );
}

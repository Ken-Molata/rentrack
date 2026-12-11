"use client";
// Change password while logged in (03 2.4). Layout "stack" is screen U, "grid" is screen AA.
import { useState } from "react";
import { Icon } from "../Icon";
import { useToast } from "../Toaster";
import { passwordReady } from "../auth/PasswordFields";
import { passwordRules } from "@/lib/validation";

export function ChangePassword({ minLength, layout }: { minLength: number; layout: "stack" | "grid" }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [currentErr, setCurrentErr] = useState("");
  const [busy, setBusy] = useState(false);
  const rulesOk = passwordRules(minLength).every((r) => r.ok(pw));
  const differs = !!pw && pw !== current;
  const mismatch = !!confirm && confirm !== pw;
  const ready = !!current && differs && passwordReady(pw, confirm, minLength);
  const strong = rulesOk;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const res = await fetch("/api/account/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, password: pw, confirm }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setCurrent(""); setPw(""); setConfirm("");
      toast({ kind: "success", title: "Password updated", body: "Other sessions were signed out." });
      setTimeout(() => window.location.reload(), 800);
    } else if (data.field === "current") setCurrentErr(data.error);
    else toast({ kind: "error", title: "Password not updated", body: data.error ?? "Check the rules and try again." });
  }

  const meter = pw ? (
    <>
      <div className="meter"><i style={{ width: strong ? "100%" : "50%", background: strong ? "#16A34A" : "#EAB308" }} /></div>
      {strong ? <span className="okmsg">Strong</span> : <span className="small" style={{ color: "#854D0E", fontWeight: 600 }}>Fair — 10+ characters, mixed case, number, symbol</span>}
    </>
  ) : null;

  const currentField = (
    <div className="field"><label htmlFor="c1">Current password<span className="req" aria-hidden="true">*</span></label>
      <input id="c1" className={`input ${currentErr ? "is-err" : ""}`} type="password" autoComplete="current-password" value={current}
        onChange={(e) => { setCurrent(e.target.value); setCurrentErr(""); }} aria-invalid={!!currentErr} />
      {currentErr && <span className="err"><Icon name="alert" size="sm" />{currentErr}</span>}</div>
  );
  const newField = (
    <div className="field"><label htmlFor="c2">New password<span className="req" aria-hidden="true">*</span></label>
      <input id="c2" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {layout === "grid" && meter}</div>
  );
  const confirmField = (
    <div className="field"><label htmlFor="c3">Confirm new password<span className="req" aria-hidden="true">*</span></label>
      <input id="c3" className={`input ${mismatch ? "is-err" : confirm && !mismatch ? "is-ok" : ""}`} type="password" autoComplete="new-password"
        value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} />
      {mismatch && <span className="err"><Icon name="alert" size="sm" />Passwords don&apos;t match.</span>}
      {confirm && !mismatch && <span className="okmsg"><Icon name="check" size="sm" />Passwords match</span>}</div>
  );
  const button = <button className="btn btn-primary" type="submit" disabled={!ready || busy} style={layout === "stack" ? { alignSelf: "flex-start" } : undefined}>{busy && <span className="spin" />}Update password</button>;

  if (layout === "grid") {
    return (
      <form className="card-b" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16, alignItems: "start" }} onSubmit={submit} noValidate>
        {currentField}{newField}{confirmField}
        <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className="small muted">After a change you&apos;ll be logged out of your other devices.</span>{button}
        </div>
      </form>
    );
  }
  return (
    <form className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit} noValidate>
      {currentField}{newField}{meter}{confirmField}
      <div className="pw-rules">
        <span className={differs ? "okmsg" : "err"}><Icon name={differs ? "check" : "alert"} size="sm" />Different from your current password</span>
        <span className={rulesOk ? "okmsg" : "err"}><Icon name={rulesOk ? "check" : "alert"} size="sm" />10+ characters, mixed case, number, symbol</span>
      </div>
      {button}
      <p className="small muted">Changing your password logs you out of all other devices.</p>
    </form>
  );
}

"use client";
// New password + confirm with live checklist and strength meter (03 2.3 step 4; screens AC, U, AA).
import { Icon } from "../Icon";
import { passwordRules } from "@/lib/validation";

function strength(p: string, min: number) {
  const missing: string[] = [];
  if (p.length < min) missing.push(`${min}+ characters`);
  if (!(/[a-z]/.test(p) && /[A-Z]/.test(p))) missing.push("upper- and lowercase");
  if (!/\d/.test(p)) missing.push("a number");
  if (!/[^A-Za-z0-9\s]/.test(p)) missing.push("a symbol");
  const score = 4 - missing.length;
  if (!p) return { width: 0, color: "#E2E8F0", text: "" };
  if (score === 4) return { width: 100, color: "#16A34A", text: "Strong" };
  if (score === 3) return { width: 60, color: "#EAB308", text: `Fair — add ${missing[0]}` };
  return { width: 25, color: "#DC2626", text: `Weak — add ${missing.join(", ")}` };
}

export function PasswordFields(props: {
  password: string; confirm: string; onPassword: (v: string) => void; onConfirm: (v: string) => void;
  minLength: number; newLabel?: string; confirmLabel?: string; idPrefix?: string;
}) {
  const id = props.idPrefix ?? "np";
  const s = strength(props.password, props.minLength);
  const mismatch = !!props.confirm && props.confirm !== props.password;
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-1`}>{props.newLabel ?? "New password"}<span className="req" aria-hidden="true">*</span></label>
        <input id={`${id}-1`} className="input" type="password" autoComplete="new-password" value={props.password}
          onChange={(e) => props.onPassword(e.target.value)} aria-describedby={`${id}-rules`} />
      </div>
      {props.password && (
        <>
          <div className="meter"><i style={{ width: `${s.width}%`, background: s.color }} /></div>
          <span className="small" style={{ color: s.color === "#16A34A" ? "#15803D" : s.color === "#EAB308" ? "#854D0E" : "#B91C1C", fontWeight: 600 }}>{s.text}</span>
        </>
      )}
      <div className="pw-rules" id={`${id}-rules`} aria-live="polite">
        {passwordRules(props.minLength).map((r) => r.ok(props.password)
          ? <span key={r.id} className="okmsg"><Icon name="check" size="sm" />{r.label}</span>
          : <span key={r.id} className="err"><Icon name="alert" size="sm" />{r.label}</span>)}
      </div>
      <div className="field">
        <label htmlFor={`${id}-2`}>{props.confirmLabel ?? "Confirm password"}<span className="req" aria-hidden="true">*</span></label>
        <input id={`${id}-2`} className={`input ${mismatch ? "is-err" : ""}`} type="password" autoComplete="new-password"
          placeholder="Re-enter the new password" value={props.confirm} onChange={(e) => props.onConfirm(e.target.value)} aria-invalid={mismatch} />
        {mismatch && <span className="err"><Icon name="alert" size="sm" />Passwords don&apos;t match.</span>}
      </div>
    </>
  );
}

export function passwordReady(p: string, c: string, min: number) {
  return passwordRules(min).every((r) => r.ok(p)) && p === c;
}

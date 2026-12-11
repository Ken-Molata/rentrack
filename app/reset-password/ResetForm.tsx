"use client";
// Screen AC (03 2.3).
import { useState } from "react";
import { AuthCardPage, BrandHeading } from "@/components/auth/AuthAside";
import { PasswordFields, passwordReady } from "@/components/auth/PasswordFields";
import { useToast } from "@/components/Toaster";

export function ResetForm({ token, minLength }: { token: string; minLength: number }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = passwordReady(password, confirm, minLength);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const res = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password, confirm }) });
    if (res.ok) { window.location.href = "/login?reset=1"; return; }
    const data = await res.json().catch(() => ({}));
    if (data.invalid) { window.location.reload(); return; }
    setBusy(false);
    toast({ kind: "error", title: "Password not updated", body: data.error ?? "Check the rules and try again." });
  }

  return (
    <AuthCardPage>
      <form className="card" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit} noValidate>
        <BrandHeading />
        <h2>Set a new password</h2>
        <PasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} minLength={minLength} />
        <button className="btn btn-primary btn-block" type="submit" disabled={!ready || busy}>{busy && <span className="spin" />}Update password</button>
      </form>
    </AuthCardPage>
  );
}

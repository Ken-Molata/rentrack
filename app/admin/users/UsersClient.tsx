"use client";
// Screen F, Users & Roles: Add user form and row actions (03 6.1, 6.2).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";

export type UserRow = { id: number; full_name: string; email: string; role: string; roleLabel: string; status: string; lastLogin: string; self: boolean };

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return { ok: !!r?.ok, d: r ? await r.json().catch(() => ({})) : { error: "No connection. Try again." } };
}

/** Shows a one-time password link for the admin to give the person at the office. */
function LinkModal({ title, sub, link, onClose }: { title: string; sub: string; link: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { (document.getElementById("pw-link-v") as HTMLInputElement | null)?.select(); setCopied(false); }
  };
  return (
    <Modal id="pw-link" title={title} icon="lock" tone="blue" onClose={onClose} sub={sub}
      footer={<><button className="btn btn-secondary" type="button" onClick={onClose}>Done</button>
        <button className="btn btn-primary" type="button" onClick={copy}>{copied ? "Copied. Paste it in your message app" : "Copy link"}</button></>}>
      <div className="field"><label htmlFor="pw-link-v">One-time link</label>
        <input id="pw-link-v" className="input" readOnly value={link} onFocus={(e) => e.target.select()} /></div>
      <div className="alert a-warn" role="note"><Icon name="alert" /><div><b>RentTrack does not send this link</b>
        Copy link only copies it on this computer. To send it, paste it into your own phone or messaging app (SMS, Viber or Messenger) outside RentTrack.
        Check the person&apos;s valid ID first, and send it only to their own number on file, never to a group chat. Anyone who has the link can set the password.
        It works once; making a new link cancels this one.</div></div>
    </Modal>
  );
}

export function AddUser({ roles }: { roles: [string, string][] }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ name: "", email: "", role: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ name: string; email: string; link: string; hours: number } | null>(null);
  const save = async () => {
    setBusy(true);
    const { ok, d } = await post("/api/users", f);
    setBusy(false);
    if (!ok) { setErr(d.fields ?? { email: d.error }); return; }
    toast({ kind: "success", title: "User created", body: `User created. Setup link sent to ${d.email}.` });
    setMade({ name: f.name.trim(), email: d.email, link: d.link, hours: d.hours });
    setF({ name: "", email: "", role: "" }); setErr({}); router.refresh();
  };
  const field = (k: "name" | "email", label: string, type = "text") => (
    <div className="field"><label htmlFor={`u-${k}`}>{label}<span className="req">*</span></label>
      <input id={`u-${k}`} type={type} className={`input ${err[k] ? "is-err" : ""}`} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setErr({}); }} />
      {err[k] && <span className="err"><Icon name="alert" />{err[k]}</span>}</div>
  );
  return (
    <section className="card card-b" aria-label="Add user" style={{ display: "flex", flexDirection: "column", gap: 14 }}><h2>Add user</h2>
      {field("name", "Full name")}{field("email", "Email", "email")}
      <div className="field"><label htmlFor="u-role">Role<span className="req">*</span></label>
        <select id="u-role" className={`input ${err.role ? "is-err" : ""}`} value={f.role} onChange={(e) => { setF({ ...f, role: e.target.value }); setErr({}); }}>
          <option value="">Select a role…</option>{roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {err.role && <span className="err"><Icon name="alert" />{err.role}</span>}</div>
      <p className="small muted">Vendor accounts are created when an application is verified.</p>
      <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>{busy && <span className="spin" />}Create user</button>
      {made && <LinkModal title={`Setup link for ${made.name}`} link={made.link} onClose={() => setMade(null)}
        sub={`Give this link to ${made.email} so they can set their password. It expires in ${made.hours} hours.`} />}
    </section>
  );
}

export function UserActions({ u }: { u: UserRow }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [link, setLink] = useState<{ link: string; hours: number } | null>(null);
  const issue = async () => {
    const { ok, d } = await post(`/api/users/${u.id}/reset-link`, {});
    if (!ok) { toast({ kind: "error", title: d.title ?? "Not saved", body: d.error }); return; }
    setLink({ link: d.link, hours: d.hours });
  };
  const run = async (op: string) => {
    const { ok, d } = await post(`/api/users/${u.id}/status`, { op, typed });
    if (!ok) { toast({ kind: "error", title: d.title ?? "Not saved", body: d.error }); return; }
    setOpen(false);
    toast({ kind: "success", title: op === "deactivate" ? "User deactivated" : op === "reactivate" ? "User reactivated" : "Account unlocked", body: u.full_name });
    router.refresh();
  };
  if (u.self || u.status === "banned") return <span className="small muted">—</span>;
  const canLink = u.status === "active" || u.status === "locked";
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {canLink && <button className="btn btn-secondary btn-sm" type="button" onClick={issue}>Password link</button>}
      {link && <LinkModal title={`Password link for ${u.full_name}`} link={link.link} onClose={() => setLink(null)}
        sub={`They open it to set a new password. It expires in ${link.hours} hours and works once.`} />}
      {u.role !== "vendor" && u.status === "active" && <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setTyped(""); setOpen(true); }}>Deactivate</button>}
      {u.role !== "vendor" && u.status === "deactivated" && <button className="btn btn-secondary btn-sm" type="button" onClick={() => run("reactivate")}>Reactivate</button>}
      {u.role !== "vendor" && u.status === "locked" && <button className="btn btn-secondary btn-sm" type="button" onClick={() => run("unlock")}>Unlock</button>}
      {open && (
        <Modal id={`ud-${u.id}`} title={`Deactivate ${u.full_name}?`} icon="lock" tone="red" onClose={() => setOpen(false)}
          sub="They'll be logged out everywhere and can't sign in. Their history stays in the audit log. You can reactivate later."
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-danger" type="button" disabled={typed !== "DEACTIVATE"} onClick={() => run("deactivate")}>Deactivate</button></>}>
          <div className="field"><label htmlFor={`ud-c-${u.id}`}>Type DEACTIVATE to confirm<span className="req">*</span></label>
            <input id={`ud-c-${u.id}`} className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></div>
        </Modal>
      )}
    </div>
  );
}

"use client";
// Active sessions table (screen U).
import { useState } from "react";
import { Live } from "../Live";
import { useToast } from "../Toaster";

export type SessionRow = { ref: string; device: string; ip: string; lastSeen: string; current: boolean };

export function Sessions({ rows }: { rows: SessionRow[] }) {
  const toast = useToast();
  const [list, setList] = useState(rows);
  async function revoke(body: object, keep: (r: SessionRow) => boolean) {
    const res = await fetch("/api/account/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) return toast({ kind: "error", title: "Couldn't log out the session", body: "Try again in a moment." });
    setList(list.filter(keep));
    toast({ kind: "success", title: "Logged out", body: "The session was revoked." });
  }
  return (
    <section className="card">
      <div className="card-h"><h2>Active sessions</h2>
        <button className="btn btn-secondary btn-sm" type="button" style={{ color: "#B91C1C" }} disabled={list.length < 2}
          onClick={() => revoke({ allOthers: true }, (r) => r.current)}>Log out all other sessions</button></div>
      <div className="tw"><table className="t" style={{ minWidth: 0 }}>
        <thead><tr><th>Device</th><th>Location / IP</th><th>Last active</th><th></th></tr></thead>
        <tbody>{list.map((r) => (
          <tr key={r.ref}>
            <td><b>{r.device}</b> {r.current && <span className="badge b-green">This device</span>}</td>
            <td>{r.ip}</td>
            <td>{r.current ? "Now" : <Live kind="ago" value={r.lastSeen} />}</td>
            <td>{!r.current && <a href="#" onClick={(e) => { e.preventDefault(); revoke({ ref: r.ref }, (x) => x.ref !== r.ref); }}>Log out</a>}</td>
          </tr>))}</tbody>
      </table></div>
    </section>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/Modal";
import { flashNext, useToast } from "@/components/Toaster";

export function UnitActions({ code, canEdit, archivable, toggle }: { code: string; canEdit: boolean; archivable: boolean; toggle: "available" | "occupied" | null }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function post(url: string, body?: unknown) {
    setBusy(true);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    return { ok: res.ok, d };
  }
  async function archive() {
    const r = await post(`/api/units/${encodeURIComponent(code)}/archive`);
    setConfirm(false);
    if (r.ok) { flashNext({ kind: "success", title: `Unit ${code} archived`, body: "It no longer appears on the grid. Its history is kept." }); router.push("/admin/spaces"); }
    else toast({ kind: "error", title: r.d.title ?? "Unit not archived", body: r.d.error ?? "Try again in a moment." });
  }
  async function setStatus(status: "available" | "occupied") {
    const r = await post(`/api/units/${encodeURIComponent(code)}/status`, { status });
    if (r.ok) { toast({ kind: "success", title: `Unit ${code} set to ${status === "available" ? "Available" : "Occupied"}`, body: "The change was logged." }); router.refresh(); }
    else toast({ kind: "error", title: r.d.title ?? "Status not changed", body: r.d.error ?? "Try again in a moment." });
  }

  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {toggle && <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setStatus(toggle)}>{toggle === "available" ? "Mark as Available" : "Mark as Occupied"}</button>}
      {canEdit && <Link className="btn btn-secondary" href={`/admin/spaces/${encodeURIComponent(code)}/edit`}>Edit Unit</Link>}
      {canEdit && <button className="btn btn-secondary" type="button" disabled={!archivable || busy} title={archivable ? undefined : "Units can't be archived while occupied"} onClick={() => setConfirm(true)}>Archive</button>}
      {confirm && <Modal id="ar-t" title={`Archive Unit ${code}?`} sub="Archived units disappear from the grid but keep their history." icon="archive" tone="red" onClose={() => setConfirm(false)}
        footer={<><button className="btn btn-secondary" type="button" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-danger" type="button" disabled={busy} onClick={archive}>{busy && <span className="spin" />}Archive</button></>}>
        <p className="small muted">The unit code stays reserved, so it can&apos;t be reused for a new unit.</p></Modal>}
    </div>
  );
}

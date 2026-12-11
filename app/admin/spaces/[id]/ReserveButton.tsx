"use client";
// "Reserve for vendor" on Unit Detail (08 D10, 03 4.8 steps 1 and 2). Styled like the Assign Vendor modal (screen C).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { FieldError, Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso } from "@/lib/money";

export function ReserveButton({ code, size, floor, rent, holdDays, vendors }: {
  code: string; size: number; floor: number; rent: number; holdDays: number; vendors: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [err, setErr] = useState("");
  const [server, setServer] = useState<{ title: string; error: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setServer(null);
    if (!vendorId) { setErr("Choose a vendor."); return; }
    setErr(""); setBusy(true);
    const res = await fetch("/api/reservations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unit: code, vendorId }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : { error: "No connection. Nothing was saved. Try again." };
    setBusy(false);
    if (res?.ok) { setOpen(false); toast({ kind: "success", title: "Unit reserved", body: d.message }); router.refresh(); return; }
    if (d.fields?.vendorId) setErr(d.fields.vendorId);
    else setServer({ title: d.title ?? "Reservation not saved", error: d.error ?? "Try again in a moment." });
    if (res?.status === 409) router.refresh();
  }

  return (
    <>
      <button className="btn btn-primary" type="button" onClick={() => { setOpen(true); setVendorId(""); setErr(""); setServer(null); }}>Reserve for vendor</button>
      {open && (
        <Modal id="rv-t" title={`Reserve Unit ${code}`} sub={`${size} m² · Floor ${floor} · base rent ${peso(rent)}/month`} icon="building" tone="blue" maxWidth={540}
          onClose={() => setOpen(false)} closeButton
          footer={<><button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={submit}>{busy && <span className="spin" />}Reserve for vendor</button></>}>
          {server && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>{server.title}</b>{server.error}</div></div>}
          <div className="field"><label htmlFor="rv">Vendor<span className="req" aria-hidden="true">*</span></label>
            <select id="rv" className={`input ${err ? "is-err" : ""}`} aria-invalid={!!err} value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">Select a registered vendor…</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.id}</option>)}
            </select><FieldError msg={err} /></div>
          <dl className="kv"><dt>Reservation fee</dt><dd>{peso(rent)}</dd><dt>Hold length</dt><dd>{holdDays} days</dd></dl>
          <div className="alert a-info"><Icon name="info" /><div>The vendor pays the fee at the office and uploads the receipt. If no proof is accepted before the hold ends, the unit is released automatically.</div></div>
        </Modal>
      )}
    </>
  );
}

"use client";
// Header buttons that open the ledger forms (screens D, O and the staff vendor ledger).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toaster";
import { AddChargeDrawer, AdjustmentModal, RecordPaymentModal, type AdjTarget, type VendorOpt } from "./LedgerForms";

export function LedgerActions(p: { vendors: VendorOpt[]; dueDay: number; vendorId?: string; show: ("charge" | "payment" | "adjust")[];
  primary?: "payment" | "charge"; openPayment?: boolean; targets?: AdjTarget[]; extra?: React.ReactNode }) {
  const [open, setOpen] = useState<"charge" | "payment" | "adjust" | null>(p.openPayment ? "payment" : null);
  const cls = (k: "payment" | "charge") => `btn ${(p.primary ?? "payment") === k ? "btn-primary" : "btn-secondary"}`;
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {p.extra}
      {p.show.includes("adjust") && <button className="btn btn-secondary" type="button" onClick={() => setOpen("adjust")}>Post adjustment</button>}
      {p.show.includes("charge") && <button className={cls("charge")} type="button" onClick={() => setOpen("charge")}>Add Charge</button>}
      {p.show.includes("payment") && <button className={cls("payment")} type="button" onClick={() => setOpen("payment")}>Record Payment</button>}
      {open === "payment" && <RecordPaymentModal vendors={p.vendors} vendorId={p.vendorId} onClose={() => setOpen(null)} />}
      {open === "charge" && <AddChargeDrawer vendors={p.vendors} vendorId={p.vendorId} dueDay={p.dueDay} onClose={() => setOpen(null)} />}
      {open === "adjust" && p.vendorId && <AdjustmentModal vendorId={p.vendorId} targets={p.targets ?? []} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** "Send Notice" beside a delinquent vendor (03 4.6 step 3). */
export function SendNoticeButton({ vendorId }: { vendorId: string }) {
  const toast = useToast(); const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function send(e: React.MouseEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/vendors/${encodeURIComponent(vendorId)}/notice`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) { toast({ kind: "success", title: "Notice sent", body: `${d.name} was reminded of the overdue balance.` }); router.refresh(); }
    else toast({ kind: "error", title: d.title ?? "Notice not sent", body: d.error ?? "Try again in a moment." });
  }
  return <a href="#" onClick={send} aria-disabled={busy}>Send Notice</a>;
}

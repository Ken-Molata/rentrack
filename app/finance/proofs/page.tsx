// HF-Payment-Proofs.dc.html, Payment Proofs & Reservations (03 4.8, 4.9 steps 4 to 7). Finance Officer and Admin.
import { AppShell } from "@/components/AppShell";
import { signedFileUrl } from "@/lib/files";
import { requirePage } from "@/lib/guard";
import { daysLateLabel } from "@/lib/time";
import { vendorBalance } from "@/lib/ledger";
import { peso } from "@/lib/money";
import { proofFlag, proofQueue, proofReasons, proofWhat, type ProofRow } from "@/lib/proofs";
import { holdsForFinance } from "@/lib/reservations";
import { setting } from "@/lib/settings";
import { FinanceProofs, type FinanceProof, type FinanceHold } from "./FinanceProofs";

export const metadata = { title: "RentTrack — Payment Proofs & Reservations" };

async function detail(p: ProofRow, flagged: string | null) {
  const bal = await vendorBalance(p.vendor_id);
  const before = Number(bal.balance);
  const after = Math.round((before - Number(p.amount)) * 100) / 100;
  const isRes = p.purpose === "reservation_fee";
  return {
    before: isRes ? `${peso(p.amount)} due` : `${peso(before)}${bal.oldestDue && Number(bal.overdue) > 0 ? ` · ${daysLateLabel(bal.oldestDue)}` : ""}`,
    after: flagged ? "n/a" : isRes ? `${peso(Math.max(0, before))} · reservation confirmed` : `${peso(after)}${after <= 0 ? " · up to date" : ""}`,
  };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requirePage("/finance/proofs");
  const sp = await searchParams;
  const [rows, holds, reasons, holdDays] = await Promise.all([proofQueue(), holdsForFinance(), proofReasons(), setting("reservation_hold_days")]);
  const flags = await Promise.all(rows.map((r) => (r.status === "pending" ? proofFlag(r) : Promise.resolve(null))));
  const selId = Number(sp.id) || rows.find((r) => r.status === "pending")?.id || rows[0]?.id || 0;
  const list: FinanceProof[] = [];
  for (let i = 0; i < rows.length; i++) {
    const p = rows[i], fl = flags[i];
    const base: FinanceProof = {
      id: p.id, vendor: p.business_name, vid: p.vendor_id, what: proofWhat(p), purpose: p.purpose, amount: Number(p.amount), paid: p.paid_on,
      ref: p.reference, sent: p.submitted_at, status: p.status, flag: fl ? { text: fl.text, detail: fl.detail } : null, unit: p.unit_code,
      fileName: p.file_name, hasFile: p.has_file, url: null, before: "", after: "", vnote: p.vendor_note, reason: p.reason_label, staffNote: p.staff_note,
    };
    if (p.id === selId) {
      const d = await detail(p, fl?.text ?? null);
      base.before = d.before; base.after = d.after;
      base.url = p.has_file ? signedFileUrl(p.id, Date.now(), "proof") : null;
    }
    list.push(base);
  }
  const hs: FinanceHold[] = holds.map((h) => ({ id: h.id, unit: h.unit_code, vendor: `${h.business_name} · ${h.vendor_id}`, fee: Number(h.fee), until: h.hold_until, status: h.status, closedAt: h.closed_at }));
  return (
    <AppShell user={user} active="/finance/proofs">
      <FinanceProofs proofs={list} holds={hs} selId={selId} holdDays={holdDays}
        reasons={reasons.map((r) => ({ code: r.code, label: r.code === "proof_other" ? "Other (explain in the note)" : r.label, needsNote: r.needs_note }))} />
    </AppShell>
  );
}

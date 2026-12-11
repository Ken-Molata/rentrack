// HF-Vendor-Payments.dc.html, Payments & Proofs (03 4.8 step 3, 4.9). The vendor's own hold and proofs only.
import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/guard";
import { proofOptions, proofWhat, vendorProofs } from "@/lib/proofs";
import { vendorReservation } from "@/lib/reservations";
import { todayISO } from "@/lib/time";
import { ProofsClient, type VendorProof } from "./ProofsClient";

export const metadata = { title: "RentTrack — Payments & Proofs" };

export default async function Page() {
  const user = await requirePage("/portal/payments");
  const vid = user.vendorId!;
  const [res, proofs, options] = await Promise.all([vendorReservation(vid), vendorProofs(vid), proofOptions(vid)]);
  const list: VendorProof[] = proofs.map((p) => ({
    id: p.id, what: proofWhat(p), amount: Number(p.amount), ref: p.reference, paid: p.paid_on, sent: p.submitted_at, status: p.status,
    reason: p.status === "rejected" ? p.reason_label ?? p.reject_reason : null, note: p.staff_note,
  }));
  return (
    <AppShell user={user} active="/portal/payments">
      <ProofsClient
        today={todayISO()}
        hold={res ? { id: res.id, unit: res.unit_code, fee: Number(res.fee), until: res.hold_until, status: res.status } : null}
        proofs={list} options={options}
      />
    </AppShell>
  );
}

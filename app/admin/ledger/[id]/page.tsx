// One vendor's ledger for staff (03 4.7 step 2): every charge, payment and adjustment with a running balance.
// Admin and Finance can record, charge and adjust; the Property Manager sees it read-only.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LedgerActions, SendNoticeButton } from "@/components/ledger/LedgerActions";
import { Statement } from "@/components/ledger/Statement";
import { ReadOnlyLedgerBanner } from "@/components/ReadOnlyLedgerBanner";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { chargeRef, chargesWithUnpaid, ledgerVendorOptions, payStatus, periodLabel, statement, STATUS_BADGE } from "@/lib/ledger";
import { peso } from "@/lib/money";
import { canOpen } from "@/lib/rbac";
import { setting } from "@/lib/settings";
import { mediumDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — Vendor Ledger" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/ledger/${id}`);
  const v = await q1<{ id: string; business_name: string }>("SELECT id, business_name FROM vendors WHERE id = $1", [id]);
  if (!v) notFound();
  const canWrite = canOpen(user.role, "/admin/payments");
  const units = (await q<{ unit_code: string }>("SELECT unit_code FROM leases WHERE vendor_id = $1 AND status IN ('active','conditional','ending') ORDER BY unit_code", [id])).map((r) => r.unit_code).join(", ") || null;
  const st = await statement(id, units ? `Unit ${units}` : null);
  const grace = await setting("grace_days");
  const charges = await chargesWithUnpaid(id);
  const oldest = charges.find((c) => Number(c.unpaid) > 0)?.due_date ?? null;
  const status = payStatus(st.balance, oldest, grace);
  // Adjustable entries: payments (reversal) and charges (waiver), with what is left on each.
  const pays = await q<{ id: number; reference: string; amount: string; paid_on: string; reversed: string }>(
    `SELECT p.id, p.reference, p.amount, p.paid_on, COALESCE((SELECT SUM(-a.amount) FROM payments a WHERE a.adjusts_payment_id = p.id), 0) AS reversed
       FROM payments p WHERE p.vendor_id = $1 AND p.kind = 'payment' ORDER BY p.paid_on DESC`, [id]);
  const waived = new Map((await q<{ id: number; s: string }>("SELECT adjusts_charge_id AS id, SUM(amount)::text AS s FROM payments WHERE vendor_id = $1 AND adjusts_charge_id IS NOT NULL GROUP BY 1", [id])).map((r) => [r.id, Number(r.s)]));
  const targets = [
    ...pays.map((p) => ({ value: `payment:${p.id}`, label: `Reverse payment ${p.reference} · ${peso(p.amount)} · ${mediumDate(p.paid_on)}`, max: Number(p.amount) - Number(p.reversed) })),
    ...charges.map((c) => ({ value: `charge:${c.id}`, label: `Waive ${chargeRef(c)} · ${periodLabel(c.period)} · ${peso(c.amount)}`, max: Number(c.amount) - (waived.get(c.id) ?? 0) })),
  ].filter((t) => t.max > 0.004);

  return (
    <AppShell user={user} active="/admin/ledger">
      {!canWrite && <ReadOnlyLedgerBanner />}
      <div className="ph"><div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <h1>{v.business_name} · Ledger</h1><span className={`badge ${STATUS_BADGE[status]}`}><span className="dot" />{status}</span></div>
        {canWrite && <LedgerActions vendors={await ledgerVendorOptions(grace)} dueDay={await setting("rent_due_day")} vendorId={id} show={["adjust", "charge", "payment"]} targets={targets}
          extra={status === "Delinquent" ? <span className="btn btn-secondary" style={{ display: "inline-flex" }}><SendNoticeButton vendorId={id} /></span> : null} />}</div>
      <p className="small muted" style={{ marginTop: -12 }}><Link href="/admin/ledger">← All vendors</Link> · {v.id}</p>
      <Statement {...st} asOf={mediumDate(todayISO())} unit={units} />
    </AppShell>
  );
}

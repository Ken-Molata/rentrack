// Ledger reads (03 4.7, 06). Balance = sum of charges minus sum of payments (reversals are negative payments,
// waivers positive credits). Payments apply to the oldest charges first (08 D11), as in v_overdue.
import type { PoolClient } from "pg";
import { pool, q } from "./db";
import { chargeDescription, chargeRef, payStatus, type PayStatus } from "./ledger-format";
import { mediumDate, todayISO } from "./time";

export * from "./ledger-format";

export async function vendorBalance(vendorId: string, c?: PoolClient): Promise<{ balance: string; overdue: string; oldestDue: string | null }> {
  const r = await (c ?? pool).query<{ balance: string; overdue: string; oldest: string | null }>(
    `SELECT ((SELECT COALESCE(SUM(amount), 0) FROM charges WHERE vendor_id = $1)
           - (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE vendor_id = $1))::numeric(12,2) AS balance,
            (SELECT COALESCE(SUM(unpaid), 0) FROM v_overdue WHERE vendor_id = $1)::numeric(12,2) AS overdue,
            (SELECT MIN(due_date) FROM v_overdue WHERE vendor_id = $1) AS oldest`, [vendorId]);
  return { balance: r.rows[0].balance, overdue: r.rows[0].overdue, oldestDue: r.rows[0].oldest };
}

/** Every charge with the part still unpaid after oldest-first allocation. `$1` filters a vendor (or NULL for all). */
export const CHARGE_ALLOC = `
  WITH paid AS (
    SELECT v.id AS vendor_id, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.vendor_id = v.id), 0) AS total_paid
      FROM vendors v),
  running AS (
    SELECT c.*, SUM(c.amount) OVER (PARTITION BY c.vendor_id ORDER BY c.due_date, c.id) AS cum FROM charges c)
  SELECT r.id, r.vendor_id, r.charge_type, r.period, r.due_date, r.amount, r.description, r.posted_by, r.posted_at,
         LEAST(r.amount, GREATEST(r.cum - p.total_paid, 0))::numeric(12,2) AS unpaid
    FROM running r JOIN paid p ON p.vendor_id = r.vendor_id
   WHERE ($1::text IS NULL OR r.vendor_id = $1)`;

export type ChargeRow = {
  id: number; vendor_id: string; charge_type: string; period: string; due_date: string; amount: string;
  description: string | null; posted_by: number | null; posted_at: string; unpaid: string;
};

export async function chargesWithUnpaid(vendorId: string | null, c?: PoolClient): Promise<ChargeRow[]> {
  return (await (c ?? pool).query<ChargeRow>(`${CHARGE_ALLOC} ORDER BY r.due_date, r.id`, [vendorId])).rows;
}

export type StatementLine = {
  key: string; date: string; description: string; reference: string; debit: number | null; credit: number | null;
  running: number; overdue: boolean; kind: "charge" | "payment" | "reversal" | "waiver"; note: string | null;
};

/** One vendor's statement: charges and payments in date order with a running balance (03 4.7 step 2, 7.2). */
export async function statement(vendorId: string, unitLabel: string | null): Promise<{ lines: StatementLine[]; charges: number; payments: number; balance: number }> {
  const charges = await chargesWithUnpaid(vendorId);
  const pays = await q<{ id: number; reference: string; kind: string; amount: string; paid_on: string; reason: string | null; recorded_at: string; adj_ref: string | null; adj_charge: number | null }>(
    `SELECT p.id, p.reference, p.kind, p.amount, p.paid_on, p.reason, p.recorded_at, o.reference AS adj_ref, p.adjusts_charge_id AS adj_charge
       FROM payments p LEFT JOIN payments o ON o.id = p.adjusts_payment_id WHERE p.vendor_id = $1`, [vendorId]);
  const today = todayISO();
  type Raw = Omit<StatementLine, "running"> & { sort: string };
  const raw: Raw[] = [
    ...charges.map((c): Raw => ({
      key: `c${c.id}`, date: todayISO(c.posted_at), sort: `${todayISO(c.posted_at)} 0 ${String(c.id).padStart(8, "0")}`,
      description: chargeDescription(c, unitLabel), reference: chargeRef(c),
      debit: Number(c.amount), credit: null, overdue: Number(c.unpaid) > 0 && c.due_date < today, kind: "charge", note: c.description,
    })),
    ...pays.map((p): Raw => ({
      key: `p${p.id}`, date: p.paid_on, sort: `${p.paid_on} 1 ${String(p.id).padStart(8, "0")}`,
      description: p.kind === "payment" ? "Payment" : p.kind === "reversal" ? `Reversal of ${p.adj_ref ?? "payment"}` : `Waiver${p.adj_charge ? ` of ${chargeRefById(p.adj_charge, charges)}` : ""}`,
      reference: p.reference, debit: null, credit: Number(p.amount), overdue: false, kind: p.kind as StatementLine["kind"], note: p.reason,
    })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));
  let run = 0;
  const lines = raw.map(({ sort: _s, ...l }) => { run = Math.round((run + (l.debit ?? 0) - (l.credit ?? 0)) * 100) / 100; return { ...l, running: run }; });
  const sumC = charges.reduce((t, c) => t + Number(c.amount), 0);
  const sumP = pays.reduce((t, p) => t + Number(p.amount), 0);
  return { lines, charges: sumC, payments: sumP, balance: Math.round((sumC - sumP) * 100) / 100 };
}

function chargeRefById(id: number, charges: ChargeRow[]) {
  const c = charges.find((x) => x.id === id);
  return c ? chargeRef(c) : `CHG-${String(id).padStart(4, "0")}`;
}

export type VendorSummary = {
  id: string; name: string; units: string; balance: number; oldestUnpaidDue: string | null; lastDue: string | null; status: PayStatus;
};

/** Vendors on the ledger list (screen D): anyone with an open lease or any ledger entry. */
export async function vendorSummaries(graceDays: number): Promise<VendorSummary[]> {
  const rows = await q<{ id: string; name: string; units: string | null; balance: string; oldest: string | null; last_due: string | null }>(
    `WITH alloc AS (${CHARGE_ALLOC.replace("WHERE ($1::text IS NULL OR r.vendor_id = $1)", "")})
     SELECT v.id, v.business_name AS name,
            (SELECT string_agg(l.unit_code, ', ' ORDER BY l.unit_code) FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending')) AS units,
            ((SELECT COALESCE(SUM(amount), 0) FROM charges WHERE vendor_id = v.id) - (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE vendor_id = v.id))::numeric(12,2) AS balance,
            (SELECT MIN(due_date) FROM alloc a WHERE a.vendor_id = v.id AND a.unpaid > 0) AS oldest,
            (SELECT MAX(due_date) FROM charges c WHERE c.vendor_id = v.id) AS last_due
       FROM vendors v
      WHERE EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending'))
         OR EXISTS (SELECT 1 FROM charges c WHERE c.vendor_id = v.id) OR EXISTS (SELECT 1 FROM payments p WHERE p.vendor_id = v.id)
      ORDER BY v.business_name`);
  return rows.map((r) => ({
    id: r.id, name: r.name, units: r.units ?? "—", balance: Number(r.balance), oldestUnpaidDue: r.oldest, lastDue: r.last_due,
    status: payStatus(Number(r.balance), r.oldest, graceDays),
  }));
}

/** Vendors offered in the Record Payment and Add Charge modals. */
export async function ledgerVendorOptions(graceDays: number) {
  return (await vendorSummaries(graceDays)).map((v) => ({ id: v.id, name: v.name, units: v.units, balance: v.balance }));
}

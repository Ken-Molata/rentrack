// Payments list (screen Q): every payment, reversal and waiver, newest first. Read-only.
import { q } from "./db";

export type PaymentRow = { id: number; paid_on: string; vendor_id: string; business_name: string; reference: string; kind: string; amount: string;
  reason: string | null; notes: string | null; recorded_by_name: string | null; recorded_at: string; adj_ref: string | null };

export async function paymentRows(f: { q: string; from: string | null; to: string | null }): Promise<PaymentRow[]> {
  const ymd = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return q<PaymentRow>(
    `SELECT p.id, p.paid_on, p.vendor_id, v.business_name, p.reference, p.kind, p.amount, p.reason, p.notes, u.full_name AS recorded_by_name, p.recorded_at, o.reference AS adj_ref
       FROM payments p JOIN vendors v ON v.id = p.vendor_id LEFT JOIN users u ON u.id = p.recorded_by LEFT JOIN payments o ON o.id = p.adjusts_payment_id
      WHERE ($1::text = '' OR v.business_name ILIKE '%' || $1 || '%' OR p.reference ILIKE '%' || $1 || '%' OR v.id ILIKE '%' || $1 || '%')
        AND ($2::date IS NULL OR p.paid_on >= $2::date) AND ($3::date IS NULL OR p.paid_on <= $3::date)
      ORDER BY p.paid_on DESC, p.id DESC`, [f.q.trim(), ymd(f.from), ymd(f.to)]);
}

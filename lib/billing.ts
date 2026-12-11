// Ledger writes (03 4.2 to 4.6). Append-only: nothing here updates or deletes a charge or payment.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { bump } from "./counters";
import { q, tx } from "./db";
import { LeaseError } from "./leases";
import { chargeRef, periodDueDate, periodLabel, vendorBalance } from "./ledger";
import { peso } from "./money";
import { notify, notifyRole } from "./notify";
import { setting } from "./settings";
import { mediumDate, shortDate } from "./time";
import { moneyValue } from "./validation";

type Actor = { userId: number; ip: string };

async function vendor(c: PoolClient, id: string) {
  return (await c.query<{ id: string; business_name: string; user_id: number | null }>(
    "SELECT id, business_name, user_id FROM vendors WHERE id = $1", [id])).rows[0] ?? null;
}

const TYPE_NAME: Record<string, string> = { base_rent: "Base rent", utilities: "Utilities", late_penalty: "Late penalty", other: "Other charge", final_charge: "Final charge" };

/** Add Charge (03 4.3). The same type twice for one vendor and period is blocked. */
export async function addCharge(actor: Actor, v: { vendorId: string; type: string; period: string; amount: string; dueDate: string; description?: string }) {
  const amount = moneyValue(v.amount);
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const ven = await vendor(c, v.vendorId);
    if (!ven) throw new LeaseError("Please fix 1 field", "Choose the vendor this charge is for.", 422, "vendorId");
    const dup = (await c.query("SELECT 1 FROM charges WHERE vendor_id = $1 AND charge_type = $2 AND period = $3", [v.vendorId, v.type, v.period])).rowCount;
    if (dup) {
      await audit({ actorId: actor.userId, action: "CHARGE_BLOCKED", entity: `${v.vendorId} ${v.type} ${v.period}`, ip: actor.ip, result: "blocked", after: { reason: "duplicate charge" } }, c);
      blocked = new LeaseError("Please fix 1 field", `${TYPE_NAME[v.type]} for ${periodLabel(v.period, true)} is already posted for this vendor.`, 409, "period");
      return null;
    }
    const before = await vendorBalance(v.vendorId, c);
    const r = (await c.query<{ id: number }>(
      `INSERT INTO charges (vendor_id, charge_type, period, due_date, amount, posted_by, posted_at, description)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7) RETURNING id`,
      [v.vendorId, v.type, v.period, v.dueDate, amount, actor.userId, v.description?.trim() || null])).rows[0];
    await audit({ actorId: actor.userId, action: "CHARGE_ADDED", entity: `${v.vendorId} ${chargeRef({ id: r.id, charge_type: v.type })}`, ip: actor.ip,
      before: { balance: Number(before.balance) }, after: { type: v.type, period: v.period, due: v.dueDate, amount, balance: Number(before.balance) + amount } }, c);
    return { id: r.id, message: `${TYPE_NAME[v.type].replace(" charge", "")} ${peso(amount)} posted to ${v.vendorId} for ${periodLabel(v.period)}.` };
  });
  if (blocked) throw blocked;
  return out!;
}

/** Record Payment (03 4.4). Reference numbers are unique; a duplicate is blocked, counted and Finance is alerted. */
export async function recordPayment(actor: Actor, v: { vendorId: string; amount: string; date: string; ref: string; notes?: string }) {
  const amount = moneyValue(v.amount);
  const ref = v.ref.trim().toUpperCase();
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const ven = await vendor(c, v.vendorId);
    if (!ven) throw new LeaseError("Please fix 1 field", "Choose the vendor this payment is from.", 422, "vendorId");
    // Serialize on the reference so two officers can't post the same receipt at once.
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [ref]);
    const dup = (await c.query("SELECT 1 FROM payments WHERE upper(reference) = $1", [ref])).rowCount;
    if (dup) {
      const msg = `Duplicate payment blocked. Reference ${ref} was already recorded.`;
      await bump("duplicate_payment", ref, "Reference already recorded", c);
      await audit({ actorId: actor.userId, action: "DUPLICATE_PAYMENT_BLOCKED", entity: ref, ip: actor.ip, result: "blocked", after: { vendor: v.vendorId, amount } }, c);
      await notifyRole("finance_officer", "payment", "Duplicate payment blocked", `Reference ${ref} was entered again for ${ven.business_name} (${ven.id}). Check the receipt.`, c);
      blocked = new LeaseError("Duplicate payment blocked", msg, 409, "ref");
      return null;
    }
    const before = await vendorBalance(v.vendorId, c);
    await c.query(
      `INSERT INTO payments (vendor_id, reference, kind, amount, paid_on, recorded_by, recorded_at, notes)
       VALUES ($1, $2, 'payment', $3, $4, $5, NOW(), $6)`,
      [v.vendorId, ref, amount, v.date, actor.userId, v.notes?.trim() || null]);
    const after = Math.round((Number(before.balance) - amount) * 100) / 100;
    await audit({ actorId: actor.userId, action: "PAYMENT_RECORDED", entity: `${v.vendorId} ${ref}`, ip: actor.ip,
      before: { balance: Number(before.balance) }, after: { amount, paid_on: v.date, balance: after } }, c);
    return { message: `${peso(amount)} credited to ${ven.business_name} (${ven.id}). New balance ${peso(after)}.`, balance: after };
  });
  if (blocked) throw blocked;
  return out!;
}

async function nextAdjRef(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('ADJ'))");
  const n = (await c.query<{ n: number }>(
    "SELECT COALESCE(MAX(substring(reference from '^ADJ-(\\d+)$')::int), 0) + 1 AS n FROM payments WHERE reference ~ '^ADJ-\\d+$'")).rows[0].n;
  return `ADJ-${String(n).padStart(4, "0")}`;
}

/**
 * Adjustment (03 4.5, 10.3 step 4): a reversal of a payment (posted as a negative payment) or a waiver of a
 * charge (posted as a credit). Each is its own row with a required reason; the original is never changed.
 */
export async function postAdjustment(actor: Actor, v: { vendorId: string; target: string; amount: string; reason: string }) {
  const amount = moneyValue(v.amount);
  const [kind, idText] = v.target.split(":");
  const id = Number(idText);
  return tx(async (c) => {
    let max: number, label: string;
    if (kind === "payment") {
      const p = (await c.query<{ reference: string; amount: string; kind: string }>(
        "SELECT reference, amount, kind FROM payments WHERE id = $1 AND vendor_id = $2", [id, v.vendorId])).rows[0];
      if (!p || p.kind !== "payment") throw new LeaseError("Please fix 1 field", "Choose the entry to adjust.", 422, "target");
      const done = (await c.query<{ s: string }>("SELECT COALESCE(SUM(-amount), 0) AS s FROM payments WHERE adjusts_payment_id = $1", [id])).rows[0].s;
      max = Number(p.amount) - Number(done); label = p.reference;
    } else {
      const ch = (await c.query<{ id: number; charge_type: string; amount: string }>(
        "SELECT id, charge_type, amount FROM charges WHERE id = $1 AND vendor_id = $2", [id, v.vendorId])).rows[0];
      if (!ch) throw new LeaseError("Please fix 1 field", "Choose the entry to adjust.", 422, "target");
      const done = (await c.query<{ s: string }>("SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE adjusts_charge_id = $1", [id])).rows[0].s;
      max = Number(ch.amount) - Number(done); label = chargeRef(ch);
    }
    if (amount > max + 1e-9) throw new LeaseError("Please fix 1 field", `Can't be more than ${peso(max)}, the amount left on ${label}.`, 422, "amount");
    const before = await vendorBalance(v.vendorId, c);
    const ref = await nextAdjRef(c);
    const signed = kind === "payment" ? -amount : amount;
    await c.query(
      `INSERT INTO payments (vendor_id, reference, kind, amount, paid_on, reason, recorded_by, recorded_at, adjusts_payment_id, adjusts_charge_id)
       VALUES ($1, $2, $3, $4, (NOW() AT TIME ZONE 'Asia/Manila')::date, $5, $6, NOW(), $7, $8)`,
      [v.vendorId, ref, kind === "payment" ? "reversal" : "waiver", signed, v.reason.trim(), actor.userId, kind === "payment" ? id : null, kind === "charge" ? id : null]);
    const after = Math.round((Number(before.balance) - signed) * 100) / 100;
    // 4.5 step 4: the balance before and after is kept for the auditor.
    await audit({ actorId: actor.userId, action: kind === "payment" ? "ADJUSTMENT_POSTED" : "PENALTY_WAIVED", entity: `${v.vendorId} ${ref} -> ${label}`, ip: actor.ip,
      before: { balance: Number(before.balance) }, after: { amount: signed, reason: v.reason.trim(), balance: after } }, c);
    return { ref, message: `${ref} posted: ${kind === "payment" ? "−" : ""}${peso(amount)} against ${label}. New balance ${peso(after)}.` };
  });
}

export type InvoiceRow = {
  vendorId: string; name: string; units: string; rent: number; utilities: number;
  eligible: boolean; note: "Already posted" | "Lease ending" | "Lease ended" | "Starts later" | null;
  delinquent: boolean; endsInPeriod: string | null;
};

/**
 * Review list for a billing period (03 4.2 step 3): every vendor with a lease in the period. A vendor is skipped when
 * its base rent for the period already exists, or when its leases end before the period's due date.
 */
export async function invoicePreview(period: string): Promise<{ due: string; rows: InvoiceRow[] }> {
  const due = periodDueDate(period, await setting("rent_due_day"));
  const monthStart = `${period}-01`;
  const monthEnd = (await q<{ d: string }>("SELECT (date_trunc('month', $1::date) + interval '1 month - 1 day')::date::text AS d", [monthStart]))[0].d;
  const leases = await q<{ vendor_id: string; business_name: string; unit_code: string; monthly_rent: string; start_date: string; end_date: string; status: string }>(
    `SELECT l.vendor_id, v.business_name, l.unit_code, l.monthly_rent, l.start_date, l.end_date, l.status
       FROM leases l JOIN vendors v ON v.id = l.vendor_id
      WHERE l.start_date <= $2::date AND l.end_date >= $1::date AND l.status <> 'terminated'
      ORDER BY v.business_name, l.unit_code`, [monthStart, monthEnd]);
  const posted = new Set((await q<{ vendor_id: string }>("SELECT vendor_id FROM charges WHERE charge_type = 'base_rent' AND period = $1", [period])).map((r) => r.vendor_id));
  const util = new Map((await q<{ vendor_id: string; s: string }>("SELECT vendor_id, SUM(amount)::text AS s FROM charges WHERE charge_type = 'utilities' AND period = $1 GROUP BY vendor_id", [period])).map((r) => [r.vendor_id, Number(r.s)]));
  const grace = await setting("grace_days");
  const delinquent = new Set((await q<{ vendor_id: string }>("SELECT DISTINCT vendor_id FROM v_overdue WHERE days_late > $1", [grace])).map((r) => r.vendor_id));
  const by = new Map<string, InvoiceRow>();
  for (const l of leases) {
    const covers = l.start_date <= due && l.end_date >= due && l.status !== "ended";
    const row = by.get(l.vendor_id) ?? { vendorId: l.vendor_id, name: l.business_name, units: "", rent: 0, utilities: util.get(l.vendor_id) ?? 0, eligible: false, note: null, delinquent: delinquent.has(l.vendor_id), endsInPeriod: null };
    if (covers) {
      row.units = row.units ? `${row.units}, ${l.unit_code}` : l.unit_code;
      row.rent += Number(l.monthly_rent);
      row.eligible = true;
      if (l.end_date <= monthEnd) row.endsInPeriod = l.end_date;
    } else if (!row.eligible) {
      row.units = row.units || l.unit_code;
      row.note = l.start_date > due ? "Starts later" : l.status === "ended" ? "Lease ended" : "Lease ending";
    }
    by.set(l.vendor_id, row);
  }
  const rows = [...by.values()].map((r) => posted.has(r.vendorId) ? { ...r, eligible: false, note: "Already posted" as const } : r);
  rows.sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.name.localeCompare(b.name));
  return { due, rows };
}

/** Generate Invoices (03 4.2 steps 5 to 7). Idempotent: an existing charge of the same type and period is skipped. */
export async function generateInvoices(actor: Actor, period: string, vendorIds: string[]) {
  const { due, rows } = await invoicePreview(period);
  const pick = rows.filter((r) => r.eligible && vendorIds.includes(r.vendorId));
  let posted = 0, total = 0;
  const skipped = vendorIds.length - pick.length;
  await tx(async (c) => {
    for (const r of pick) {
      const ins = await c.query(
        `INSERT INTO charges (vendor_id, charge_type, period, due_date, amount, posted_by, posted_at)
         VALUES ($1, 'base_rent', $2, $3, $4, $5, NOW()) ON CONFLICT (vendor_id, charge_type, period) DO NOTHING RETURNING id`,
        [r.vendorId, period, due, r.rent, actor.userId]);
      if (!ins.rowCount) continue;
      posted++; total += r.rent;
      const u = await vendor(c, r.vendorId);
      if (u?.user_id) await notify(u.user_id, "payment", "Rent charge posted", `${periodLabel(period, true).split(" ")[0]} base rent ${peso(r.rent)} due ${shortDate(due)}`, c);
    }
    await audit({ actorId: actor.userId, action: "INVOICES_GENERATED", entity: `Period ${period}`, ip: actor.ip,
      after: { posted, total, skipped: skipped + (pick.length - posted), due } }, c);
  });
  return { posted, total, due };
}

/** Send notice (03 4.6 step 3): a manual overdue reminder to the vendor, logged. */
export async function sendNotice(actor: Actor, vendorId: string) {
  const ven = (await q<{ id: string; business_name: string; user_id: number | null }>("SELECT id, business_name, user_id FROM vendors WHERE id = $1", [vendorId]))[0];
  if (!ven) throw new LeaseError("Vendor not found", "Refresh the page.", 404);
  const b = await vendorBalance(vendorId);
  if (!(Number(b.overdue) > 0)) throw new LeaseError("Nothing overdue", `${ven.business_name} has no overdue balance.`, 409);
  if (ven.user_id) {
    await notify(ven.user_id, "payment", "Payment overdue",
      `${peso(b.overdue)} is past due since ${mediumDate(b.oldestDue!)}. Please pay the property office and upload your receipt.`);
  }
  await audit({ actorId: actor.userId, action: "NOTICE_SENT", entity: vendorId, ip: actor.ip, after: { overdue: Number(b.overdue), oldest_due: b.oldestDue, delivered: !!ven.user_id } });
  return { name: ven.business_name, overdue: b.overdue };
}


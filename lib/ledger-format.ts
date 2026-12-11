// Pure ledger formatting and rules, safe to import in the browser (no database access).
import { addDays, calendarDays, todayISO } from "./time";

export type PayStatus = "Delinquent" | "Pending due" | "Up to date";

/**
 * 03 4.6: unpaid after the due date is Pending Due; still unpaid after the grace days is Delinquent.
 * A balance not yet due also reads Pending due (screen D shows it that way); nothing owed is Up to date.
 */
export function payStatus(balance: number, oldestUnpaidDue: string | null, graceDays: number, today = todayISO()): PayStatus {
  if (balance <= 0 || !oldestUnpaidDue) return "Up to date";
  return calendarDays(oldestUnpaidDue, today) > graceDays ? "Delinquent" : "Pending due";
}
export const STATUS_BADGE: Record<PayStatus, string> = { Delinquent: "b-red", "Pending due": "b-yellow", "Up to date": "b-green" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-12" → "Dec 2026"; repeat penalty periods "2026-11 #2" → "Nov 2026 · 2nd penalty". */
export function periodLabel(period: string, long = false): string {
  const m = /^(\d{4})-(\d{2})(?: #(\d+))?$/.exec(period);
  if (!m) return period;
  const name = MONTHS[Number(m[2]) - 1];
  const base = `${long ? name : name.slice(0, 3)} ${m[1]}`;
  if (!m[3]) return base;
  const n = Number(m[3]);
  return `${base} · ${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} penalty`;
}
export const basePeriod = (period: string) => period.slice(0, 7);

export const CHARGE_TYPE_LABEL: Record<string, string> = {
  base_rent: "Base rent", utilities: "Utilities", late_penalty: "Late penalty (3%)", final_charge: "Final charge", other: "Other",
};

/** Due date of a billing period: the rent due day of that month (03 4.1). */
export function periodDueDate(period: string, dueDay: number): string {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period}-${String(Math.min(dueDay, last)).padStart(2, "0")}`;
}
export function graceEnd(due: string, grace: number) { return addDays(due, grace); }

export function chargeRef(c: { id: number; charge_type: string }) {
  return `${c.charge_type === "late_penalty" ? "PEN" : "CHG"}-${String(c.id).padStart(4, "0")}`;
}
export function chargeDescription(c: { charge_type: string; period: string }, unitLabel: string | null) {
  const p = periodLabel(c.period);
  if (c.charge_type === "base_rent") return `Base rent${unitLabel ? ` (${unitLabel})` : ""} · ${p}`;
  if (c.charge_type === "late_penalty") return `Late penalty (3%) · ${p}`;
  return `${CHARGE_TYPE_LABEL[c.charge_type] ?? c.charge_type} · ${p}`;
}

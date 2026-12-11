// Vendor dashboard data (screen G, 03 7.1). Always for the vendor in the session, never an ID from the address.
// Server only.
import { q, q1 } from "./db";
import { statement, vendorBalance, payStatus } from "./ledger";
import { setting } from "./settings";
import { vendorStanding, VTYPE_LABEL } from "./standing-rules";
import { addDays, calendarDays, todayISO } from "./time";
import { LIVE_LEASE } from "./units";
import { vendorLevel } from "./violations";

const NOUN: Record<string, [string, string]> = {
  late_payment: ["late payment", "late payments"], expired_permit: ["expired permit", "expired permits"],
  missing_permit: ["missing permit", "missing permits"], conditional_permit_missed: ["missed permit deadline", "missed permit deadlines"],
  space_misuse: ["space misuse", "space misuses"], subleasing: ["subleasing", "subleasing"], safety_rule: ["safety rule", "safety rules"],
  sanitation: ["sanitation", "sanitation"], other_rule: ["building rule", "building rules"],
};
const ADVICE: Record<string, string> = {
  late_payment: "pay your balance", expired_permit: "keep your permit current", missing_permit: "keep your permit current",
  conditional_permit_missed: "keep your permit current",
};

export type Dashboard = Awaited<ReturnType<typeof dashboard>>;

export async function dashboard(vendorId: string) {
  const today = todayISO();
  const v = (await q1<{ id: string; business_name: string }>("SELECT id, business_name FROM vendors WHERE id = $1", [vendorId]))!;
  const lease = await q1<{ unit_code: string; floor: number; size_m2: string; monthly_rent: string; end_date: string; status: string }>(
    `SELECT l.unit_code, u.floor, u.size_m2, l.monthly_rent, l.end_date, l.status FROM leases l JOIN units u ON u.code = l.unit_code
      WHERE l.vendor_id = $1 AND l.status IN ${LIVE_LEASE} ORDER BY l.start_date LIMIT 1`, [vendorId]);

  // Balance and the delinquent banner: only when something is unpaid after its due date (03 7.1 step 3).
  const bal = await vendorBalance(vendorId);
  const balance = Number(bal.balance);
  const grace = await setting("grace_days");
  const status = payStatus(balance, bal.oldestDue, grace, today);
  const pastDue = balance > 0 && !!bal.oldestDue && bal.oldestDue < today;
  const fee = await q1<{ d: string }>("SELECT MAX(posted_at)::date::text AS d FROM charges WHERE vendor_id = $1 AND charge_type = 'late_penalty'", [vendorId]);

  // Permit card and the yellow expiring banner (03 7.1 steps 2.3 and 4).
  const permits = await q<{ live_status: string; expires_on: string; uploaded_at: string; file_name: string | null; permit_no: string }>(
    "SELECT live_status, expires_on::text, uploaded_at, file_name, permit_no FROM v_permit_status WHERE vendor_id = $1 ORDER BY uploaded_at DESC, id DESC", [vendorId]);
  const newest = permits[0] ?? null;
  const valid = permits.filter((p) => ["approved", "expiring"].includes(p.live_status)).sort((a, b) => b.expires_on.localeCompare(a.expires_on))[0] ?? null;
  const expiringSoon = valid && calendarDays(today, valid.expires_on) <= 30 ? valid.expires_on : null;
  const expiredNoValid = !valid && permits.some((p) => p.live_status === "expired") && newest?.live_status !== "pending_review" && newest?.live_status !== "city_verification"
    ? permits.filter((p) => p.live_status === "expired").sort((a, b) => b.expires_on.localeCompare(a.expires_on))[0].expires_on : null;
  const graceDays = await setting("expired_permit_grace_days");

  // Standing card (HF-Vendor-Standing): the vendor never sees a recommendation (08 D13).
  const st = await q1<{ standing: string }>("SELECT standing FROM vendors WHERE id = $1", [vendorId]);
  const lv = await vendorLevel(vendorId);
  const level = st?.standing === "suspended" ? "suspended" : lv.level;
  const months = await setting("violation_window_months");
  const active = await q<{ vtype: string; recorded_at: string }>(
    `SELECT vtype, recorded_at FROM violations WHERE vendor_id = $1 AND status = 'active'
        AND recorded_at > NOW() - make_interval(months => $2) ORDER BY recorded_at`, [vendorId, months]);
  const groups = new Map<string, string[]>();
  for (const a of active) groups.set(a.vtype, [...(groups.get(a.vtype) ?? []), a.recorded_at]);
  const limit = await setting("termination_at");
  const window = await setting("dispute_window_days");

  const st2 = await statement(vendorId, lease ? `Unit ${lease.unit_code}` : null);
  const recent = st2.lines.slice(-3).reverse();

  return {
    id: v.id, name: v.business_name, today,
    lease: lease ? { unit: lease.unit_code, floor: lease.floor, size: Number(lease.size_m2), rent: Number(lease.monthly_rent), end: lease.end_date, conditional: lease.status === "conditional" } : null,
    balance, status, pastDue, oldestDue: bal.oldestDue, lateFee: fee?.d ?? null,
    permit: newest ? { status: newest.live_status, uploaded: newest.uploaded_at, expires: newest.expires_on, file: newest.file_name, no: newest.permit_no, validTo: valid?.expires_on ?? null } : null,
    expiringSoon, expiredNoValid, violationBy: expiredNoValid ? addDays(expiredNoValid, graceDays) : null,
    standing: { label: vendorStanding(level), level, count: lv.count, limit, window,
      groups: [...groups.entries()].map(([t, at]) => ({ t, n: at.length, noun: NOUN[t]?.[at.length === 1 ? 0 : 1] ?? VTYPE_LABEL[t].toLowerCase(), at })),
      advice: [...new Set(active.map((a) => ADVICE[a.vtype] ?? "follow the space rules"))] },
    recent: recent.map((l) => ({ key: l.key, date: l.date, description: l.kind === "payment" ? `Payment · ${l.reference}` : l.description, debit: l.debit, credit: l.credit, kind: l.kind })),
  };
}

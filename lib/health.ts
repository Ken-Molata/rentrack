// System Health (03 10.9 steps 2 and 3, screen AM): counter totals for a period with their thresholds,
// a status per counter, and the counter rows and audit entries behind each number. Server only.
import { q } from "./db";
import type { Counter } from "./counters";

export type Period = "today" | "7d" | "30d";
export const PERIODS: { k: Period; label: string }[] = [{ k: "today", label: "Today" }, { k: "7d", label: "Last 7 days" }, { k: "30d", label: "Last 30 days" }];
const SINCE: Record<Period, string> = {
  today: "date_trunc('day', NOW())", "7d": "date_trunc('day', NOW()) - interval '6 days'", "30d": "date_trunc('day', NOW()) - interval '29 days'",
};

export type CounterDef = { k: Counter; label: string; where: string; threshold: string; action: string; audit: string[] };
export const COUNTERS: CounterDef[] = [
  { k: "failed_login", label: "Failed logins", where: "User Management", threshold: "5 per email and IP in 15 min", action: "Lock for 15 min, alert admin", audit: ["LOGIN_FAILED", "LOGIN_BLOCKED", "ACCOUNT_LOCKED"] },
  { k: "access_denied", label: "Access denied (403)", where: "Audit Log", threshold: "5 per user per day", action: "Security alert to System Admin", audit: ["ACCESS_DENIED"] },
  { k: "rejected_permit", label: "Rejected permits", where: "Vendor Profile, Permits", threshold: "3 in a row per vendor", action: "Flag for in-person check", audit: ["PERMIT_REJECTED", "VENDOR_IN_PERSON_CHECK"] },
  { k: "permit_upload", label: "Permit uploads", where: "Vendor Profile, Permits", threshold: "10 per vendor per hour", action: "Block uploads for the hour", audit: ["PERMIT_UPLOADED", "PERMIT_UPLOAD_BLOCKED"] },
  { k: "duplicate_payment", label: "Duplicate payments blocked", where: "Payments", threshold: "Each attempt", action: "Alert Finance Officer", audit: ["DUPLICATE_PAYMENT_BLOCKED"] },
  { k: "assignment_conflict", label: "Assignment conflicts blocked", where: "Space Allocation", threshold: "Each attempt", action: "List unit as contested", audit: ["ASSIGNMENT_CONFLICT", "UNIT_ASSIGN_REFUSED"] },
  { k: "application_flagged", label: "Applications flagged", where: "Applications", threshold: "Each match", action: "Hold for review or override", audit: ["APPLICATION_BLOCKED", "APPLICATION_VERIFY_BLOCKED"] },
  { k: "server_error", label: "Server errors (500)", where: "System Health", threshold: "10 per hour", action: "Security alert to System Admin", audit: ["SERVER_ERROR"] },
];

export const NIGHTLY = [
  ["JOB_LEASE_ENDING", "lease checks"], ["JOB_OVERDUE", "penalties"], ["JOB_PAYMENT_REMINDERS", "reminders"],
  ["JOB_PERMIT_EXPIRY", "permit expiry"], ["JOB_PERMIT_REMINDERS", "permit reminders"], ["JOB_VIOLATIONS", "violation check"],
] as const;

type Row = { counter: Counter; subject: string | null; n: number };

/** Totals and a status line per counter (screen AM "Counters and thresholds"). */
export async function counterSummary(period: Period) {
  const since = SINCE[period];
  const totals = await q<{ counter: Counter; n: number }>(`SELECT counter, COUNT(*)::int AS n FROM system_counters WHERE created_at >= ${since} GROUP BY 1`);
  const bySubject = await q<Row>(`SELECT counter, subject, COUNT(*)::int AS n FROM system_counters WHERE created_at >= ${since} GROUP BY 1, 2 ORDER BY 3 DESC`);
  // Thresholds that work on a short window: the busiest 15 minutes, hour or day for one subject.
  const peak = async (counter: Counter, bucket: string) => (await q<{ subject: string; n: number }>(
    `SELECT subject, COUNT(*)::int AS n FROM system_counters WHERE counter = $1 AND created_at >= ${since}
      GROUP BY subject, ${bucket} ORDER BY 2 DESC LIMIT 1`, [counter]))[0];
  const locks = await peak("failed_login", "date_trunc('hour', created_at) + floor(extract(minute from created_at) / 15) * interval '15 min'");
  const denied = await peak("access_denied", "date_trunc('day', created_at)");
  const uploads = await peak("permit_upload", "date_trunc('hour', created_at)");
  const errors = (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM system_counters WHERE counter = 'server_error' AND created_at >= ${since} GROUP BY date_trunc('hour', created_at) ORDER BY 1 DESC LIMIT 1`))[0];
  const inPerson = await q<{ id: string }>("SELECT id FROM vendors WHERE in_person_check_at IS NOT NULL ORDER BY id");
  const top = (k: Counter) => bySubject.find((r) => r.counter === k);
  const total = (k: Counter) => totals.find((t) => t.counter === k)?.n ?? 0;

  const status: Record<Counter, [string, string]> = {
    failed_login: locks && locks.n >= 5 ? [`Locked an account (${locks.subject})`, "b-yellow"] : ["Below limit", "b-gray"],
    access_denied: denied && denied.n >= 5 ? [`Alert sent: ${denied.subject} denied ${denied.n} times`, "b-red"] : ["Below limit", "b-gray"],
    rejected_permit: inPerson.length ? [`In-person check: ${inPerson.map((v) => v.id).join(", ")}`, "b-yellow"]
      : top("rejected_permit") ? [`${top("rejected_permit")!.subject} at ${top("rejected_permit")!.n} of 3`, "b-gray"] : ["Below limit", "b-gray"],
    permit_upload: uploads && uploads.n >= 10 ? [`Uploads blocked for ${uploads.subject}`, "b-yellow"] : ["Below limit", "b-gray"],
    duplicate_payment: top("duplicate_payment") ? [`${top("duplicate_payment")!.subject} tried again`, "b-yellow"] : ["None", "b-gray"],
    assignment_conflict: top("assignment_conflict") ? [`${top("assignment_conflict")!.subject} contested ${top("assignment_conflict")!.n === 1 ? "once" : top("assignment_conflict")!.n === 2 ? "twice" : `${top("assignment_conflict")!.n} times`}`, "b-yellow"] : ["None", "b-gray"],
    application_flagged: total("application_flagged") ? [`${total("application_flagged")} flagged`, "b-yellow"] : ["None", "b-gray"],
    server_error: errors && errors.n > 10 ? ["Alert sent: more than 10 in an hour", "b-red"] : ["Below limit", "b-gray"],
  };
  return COUNTERS.map((c) => ({ ...c, total: total(c.k), status: status[c.k][0], badge: status[c.k][1] }));
}

/** Errors (failed logins, 403s, 500s) per Manila hour of the period's last day. */
export async function errorsByHour() {
  return q<{ h: number; n: number }>(
    `SELECT extract(hour from created_at)::int AS h, COUNT(*)::int AS n FROM system_counters
      WHERE counter IN ('failed_login','access_denied','server_error') AND created_at >= date_trunc('day', NOW()) GROUP BY 1 ORDER BY 1`);
}

/** The rows behind one number: counter rows and the matching audit entries in the period. */
export async function entriesFor(k: Counter, period: Period) {
  const def = COUNTERS.find((c) => c.k === k)!;
  const since = SINCE[period];
  const counters = await q<{ id: number; subject: string | null; detail: string | null; created_at: string }>(
    `SELECT id, subject, detail, created_at FROM system_counters WHERE counter = $1 AND created_at >= ${since} ORDER BY created_at DESC LIMIT 200`, [k]);
  const audits = await q<{ id: number; action: string; entity: string; result: string; ip_address: string | null; created_at: string; actor: string | null }>(
    `SELECT a.id, a.action, a.entity, a.result, a.ip_address, a.created_at, u.full_name AS actor FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.action = ANY($1) AND a.created_at >= ${since} ORDER BY a.created_at DESC LIMIT 200`, [def.audit]);
  return { def, counters, audits };
}

export async function securityAlerts(userId: number, period: Period) {
  return q<{ id: number; title: string; body: string; is_read: boolean; created_at: string }>(
    `SELECT id, title, body, is_read, created_at FROM notifications WHERE user_id = $1 AND category = 'security' AND created_at >= ${SINCE[period]} ORDER BY created_at DESC`, [userId]);
}

export async function nightlyRuns() {
  const rows = await q<{ action: string; at: string }>(
    `SELECT action, MAX(created_at) AS at FROM audit_log WHERE action = ANY($1) AND created_at > NOW() - interval '26 hours' GROUP BY 1`, [NIGHTLY.map((j) => j[0])]);
  return { ran: rows.length, of: NIGHTLY.length, last: rows.map((r) => r.at).sort().at(-1) ?? null,
    missing: NIGHTLY.filter((j) => !rows.some((r) => r.action === j[0])).map((j) => j[1]) };
}

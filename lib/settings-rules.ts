// Settings, Violations & Verification tab (screen AN): fields, keys and checks. Shared by server and client.
export type SettingField = { key: string; id: string; label: string; help: string; min: number; max: number };

export const VIOLATION_FIELDS: { group: string; fields: SettingField[] }[] = [
  { group: "Late payment penalties", fields: [
    { key: "late_penalty_pct", id: "s1", label: "Penalty (%)", help: "Of the overdue amount", min: 0, max: 100 },
    { key: "grace_days", id: "s2", label: "Grace days", help: "After the due date", min: 0, max: 60 },
    { key: "penalty_repeat_days", id: "s3", label: "Repeat every (days)", help: "While still unpaid", min: 1, max: 365 },
  ] },
  { group: "Violation escalation", fields: [
    { key: "final_warning_at", id: "s4", label: "Final warning at", help: "Violations", min: 1, max: 20 },
    { key: "suspension_at", id: "s5", label: "Suspension at", help: "Recommended only", min: 1, max: 20 },
    { key: "termination_at", id: "s6", label: "Termination at", help: "Recommended only", min: 1, max: 20 },
    { key: "termination_unpaid_days", id: "s7", label: "Unpaid days to terminate", help: "Any balance", min: 1, max: 365 },
    { key: "violation_window_months", id: "s8", label: "Counting window (months)", help: "Older ones stop counting", min: 1, max: 60 },
    { key: "dispute_window_days", id: "s9", label: "Dispute window (days)", help: "From the record date", min: 1, max: 60 },
  ] },
  { group: "", fields: [
    { key: "expired_permit_grace_days", id: "s10", label: "Expired permit grace (days)", help: "Before it becomes a violation", min: 0, max: 60 },
    { key: "conditional_permit_days", id: "s11", label: "Conditional permit deadline (days)", help: "After a conditional assignment", min: 1, max: 365 },
  ] },
  { group: "Identity document privacy", fields: [
    { key: "rejected_application_retention_days", id: "s12", label: "Keep rejected applications (days)", help: "Then documents are deleted", min: 1, max: 3650 },
    { key: "former_vendor_retention_years", id: "s13", label: "Keep former vendors (years)", help: "After the lease ends", min: 1, max: 20 },
  ] },
];
export const VIOLATION_KEYS = VIOLATION_FIELDS.flatMap((g) => g.fields);

/** Screen T tabs that store numbers (03 6.4 step 2). General, Notifications and Backups have no stored numbers. */
export const TAB_FIELDS: Record<string, SettingField[]> = {
  billing: [
    { key: "rent_due_day", id: "b1", label: "Rent due day", help: "Day of the month", min: 1, max: 28 },
    { key: "reservation_hold_days", id: "b2", label: "Reservation hold (days)", help: "Before an unpaid hold is released", min: 1, max: 14 },
  ],
  security: [
    { key: "max_login_attempts", id: "c1", label: "Max login attempts", help: "Before the account locks", min: 3, max: 10 },
    { key: "lockout_minutes", id: "c2", label: "Lockout minutes", help: "How long a lock lasts", min: 1, max: 120 },
    { key: "idle_timeout_minutes", id: "c3", label: "Session idle timeout (minutes)", help: "Logged out after this", min: 5, max: 120 },
    { key: "password_min_length", id: "c4", label: "Password minimum length", help: "Characters", min: 8, max: 64 },
  ],
};
export const ALL_SETTING_FIELDS = [...VIOLATION_KEYS, ...Object.values(TAB_FIELDS).flat()];

/** Field errors for the tab. Values are whole numbers in range, and the ladder must go up. */
export function settingsErrors(v: Record<string, string>, list: SettingField[] = VIOLATION_KEYS): Record<string, string> {
  const e: Record<string, string> = {};
  for (const f of list) {
    const s = (v[f.key] ?? "").trim();
    if (!s) e[f.key] = `${f.label} is required.`;
    else if (!/^\d+$/.test(s)) e[f.key] = "Use whole numbers only.";
    else if (Number(s) < f.min || Number(s) > f.max) e[f.key] = `Use a number from ${f.min} to ${f.max}.`;
  }
  const n = (k: string) => Number(v[k]);
  if (!list.some((f) => f.key === "suspension_at")) return e;
  if (!e.suspension_at && !e.final_warning_at && n("suspension_at") <= n("final_warning_at")) e.suspension_at = "Must be more than Final warning at.";
  if (!e.termination_at && !e.suspension_at && n("termination_at") <= n("suspension_at")) e.termination_at = "Must be more than Suspension at.";
  return e;
}

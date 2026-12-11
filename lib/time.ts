// Live-time helpers (03 9.6). Pure functions: used by the server and by the browser,
// which recomputes every label every 30 seconds. All calendar maths is in Asia/Manila (UTC+8, no DST).

const OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type TimeInput = string | number | Date;

/** Parse a timestamp. A plain "YYYY-MM-DD" is read as midnight in Manila. */
export function toDate(v: TimeInput): Date {
  if (v instanceof Date) return v;
  if (typeof v === "number") return new Date(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + "T00:00:00+08:00");
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)) return new Date(v.replace(" ", "T") + "+08:00");
  return new Date(v);
}

/** Manila wall-clock parts of an instant. */
export function manila(v: TimeInput) {
  const d = new Date(toDate(v).getTime() + OFFSET_MS);
  return {
    y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(),
    h: d.getUTCHours(), min: d.getUTCMinutes(), s: d.getUTCSeconds(), dow: d.getUTCDay(),
  };
}

/** Whole calendar days since 1970-01-01 in Manila. */
export function dayIndex(v: TimeInput): number {
  return Math.floor((toDate(v).getTime() + OFFSET_MS) / DAY_MS);
}

/** Calendar days from `from` to `to` (to - from), in Manila. */
export function calendarDays(from: TimeInput, to: TimeInput): number {
  return dayIndex(to) - dayIndex(from);
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Dec 1" (adds the year when it is not the current year). */
export function shortDate(v: TimeInput, now: TimeInput = Date.now()): string {
  const p = manila(v);
  const base = `${MONTHS[p.m]} ${p.d}`;
  return p.y === manila(now).y ? base : `${base}, ${p.y}`;
}

/** "Dec 1, 2026" */
export function mediumDate(v: TimeInput): string {
  const p = manila(v);
  return `${MONTHS[p.m]} ${p.d}, ${p.y}`;
}

/** "8:01 AM" */
export function clock(v: TimeInput): string {
  const p = manila(v);
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${h12}:${String(p.min).padStart(2, "0")} ${p.h < 12 ? "AM" : "PM"}`;
}

/** Past events: just now, N min ago, N h ago, Yesterday, N days ago, then the date after 7 days. */
export function relativePast(v: TimeInput, now: TimeInput = Date.now()): string {
  const t = toDate(v).getTime();
  const n = toDate(now).getTime();
  const sec = Math.max(0, Math.floor((n - t) / 1000));
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const days = calendarDays(t, n);
  if (days <= 0) return `${Math.floor(min / 60)} h ago`;
  if (days === 1) return "Yesterday";
  if (days <= 7) return `${days} days ago`;
  return shortDate(t, n);
}

/** Audit and login times: "Today 8:01 AM", "Yesterday 8:01 AM", "Dec 1, 8:01 AM". */
export function auditTime(v: TimeInput, now: TimeInput = Date.now()): string {
  const days = calendarDays(v, now);
  if (days === 0) return `Today ${clock(v)}`;
  if (days === 1) return `Yesterday ${clock(v)}`;
  return `${shortDate(v, now)}, ${clock(v)}`;
}

/** Days late for a due date ("N days late"); 0 or less means not late. */
export function daysLate(due: TimeInput, now: TimeInput = Date.now()): number {
  return calendarDays(due, now);
}

export function daysLateLabel(due: TimeInput, now: TimeInput = Date.now()): string {
  const n = daysLate(due, now);
  return n > 0 ? `${plural(n, "day")} late` : "";
}

/** Badge color for an overdue item: orange for 1 to 15 days, red for more than 15. */
export function lateBadge(due: TimeInput, now: TimeInput = Date.now()): "b-orange" | "b-red" | "" {
  const n = daysLate(due, now);
  if (n <= 0) return "";
  return n > 15 ? "b-red" : "b-orange";
}

export type DeadlineKind = "ends" | "expiring" | "due";
/** Deadlines: "Ends in N days" / "Expiring in N days" / "Due in N days"; after the date: Ended, Expired, Overdue by N days. */
export function deadlineLabel(date: TimeInput, kind: DeadlineKind, now: TimeInput = Date.now()): string {
  const n = calendarDays(now, date);
  const head = kind === "ends" ? "Ends" : kind === "expiring" ? "Expiring" : "Due";
  if (n > 0) return `${head} in ${plural(n, "day")}`;
  if (n === 0) return kind === "expiring" ? "Expires today" : `${head} today`;
  if (kind === "ends") return "Ended";
  if (kind === "expiring") return "Expired";
  return `Overdue by ${plural(-n, "day")}`;
}

/** Waiting time for applications and permit reviews; overdue for review after 3 days. */
export function waitingLabel(since: TimeInput, now: TimeInput = Date.now()) {
  const n = Math.max(0, calendarDays(since, now));
  return { text: n === 0 ? "Submitted today" : `Waiting ${plural(n, "day")}`, overdue: n > 3 };
}

/** Header date: "Thursday, December 10, 2026". */
export function headerDate(now: TimeInput = Date.now()): string {
  const p = manila(now);
  return `${DAYS_LONG[p.dow]}, ${MONTHS_LONG[p.m]} ${p.d}, ${p.y}`;
}

/** Countdown "14:32" from a number of seconds. */
export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Today's date in Manila as "YYYY-MM-DD". */
export function todayISO(now: TimeInput = Date.now()): string {
  const p = manila(now);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Badge class for a lease end date (screens M, N): ended gray, 30 days or less orange, else yellow. */
export function endsBadge(date: TimeInput, now: TimeInput = Date.now()): "b-gray" | "b-orange" | "b-yellow" {
  const n = calendarDays(now, date);
  return n <= 0 ? "b-gray" : n <= 30 ? "b-orange" : "b-yellow";
}

/** Add calendar days to a "YYYY-MM-DD" date. */
export function addDays(ymd: string, n: number): string {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Time left to a deadline as "2d 3h 15m" (screens AR, AS); "" once it has passed. */
export function holdLeft(until: TimeInput, now: TimeInput = Date.now()): string {
  const ms = toDate(until).getTime() - toDate(now).getTime();
  if (ms <= 0) return "";
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return `${d ? `${d}d ` : ""}${d || h ? `${h}h ` : ""}${mm}m`;
}

/** "Dec 12, 6:00 PM", or "Today 6:00 PM" / "Yesterday 6:00 PM" (screens AR, AS). */
export function stampLabel(v: TimeInput, now: TimeInput = Date.now()): string {
  const n = calendarDays(v, now);
  return n === 0 ? `Today ${clock(v)}` : n === 1 ? `Yesterday ${clock(v)}` : n === -1 ? `Tomorrow ${clock(v)}` : `${shortDate(v, now)}, ${clock(v)}`;
}

/** Screen AK date suffix: "today", "1 day ago", "4 days ago" (Manila calendar days). */
export function daysAgoLabel(v: TimeInput, now: TimeInput = Date.now()): string {
  const n = dayIndex(now) - dayIndex(v);
  return n <= 0 ? "today" : `${plural(n, "day")} ago`;
}

/** Dispute decision timing (03 10.8 step 3): "decide within 4 days", "decide today", "decision overdue by 2 days". */
export function decideLabel(filedAt: TimeInput, now: TimeInput = Date.now(), days = 7): string {
  const n = dayIndex(filedAt) + days - dayIndex(now);
  return n > 0 ? `decide within ${plural(n, "day")}` : n === 0 ? "decide today" : `decision overdue by ${plural(-n, "day")}`;
}

/** Vendor Portal badge and mobile alert: "N days" past a due date, "due today", "not yet due" (screen G). */
export function daysPastLabel(due: TimeInput, now: TimeInput = Date.now()): string {
  const n = calendarDays(due, now);
  return n > 0 ? plural(n, "day") : n === 0 ? "due today" : "not yet due";
}

/** Mobile greeting date: "Fri, Dec 11". */
export function dayShort(now: TimeInput = Date.now()): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(toDate(now));
}

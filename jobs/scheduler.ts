// Background jobs (01 section 8). Run with `npm run jobs`; JOBS_ENABLED=false turns the schedule off.
// Each job also runs once by hand: `npm run job -- <name>`.
import cron from "node-cron";
import { runLeaseEnding } from "./leases";
import { runOverdue, runPaymentReminders } from "./overdue";
import { runPermitExpiry, runPermitReminders } from "./permits";
import { releaseHolds } from "../lib/reservations";
import { runViolations } from "./violations";
import { runSessionCleanup } from "./sessions";

// `run` takes an optional Manila date (YYYY-MM-DD) so a job can be run by hand "as of" a day: `npm run job -- <name> 2026-12-24`.
const JOBS: Record<string, { schedule: string; run: (date?: string) => Promise<unknown> }> = {
  sessions: { schedule: "* * * * *", run: () => runSessionCleanup() },
  "lease-ending": { schedule: "10 0 * * *", run: () => runLeaseEnding() }, // daily, 12:10 AM
  overdue: { schedule: "20 0 * * *", run: (d) => runOverdue(d) }, // daily, 12:20 AM
  "payment-reminders": { schedule: "0 8 * * *", run: (d) => runPaymentReminders(d) }, // daily, 8:00 AM
  "permit-expiry": { schedule: "0 2 * * *", run: (d) => runPermitExpiry(d) }, // nightly, 2:00 AM (03 5.5)
  "permit-reminders": { schedule: "10 2 * * *", run: (d) => runPermitReminders(d) }, // nightly, after the expiry check
  holds: { schedule: "*/5 * * * *", run: () => releaseHolds() }, // every 5 minutes (03 4.8 step 7)
  violations: { schedule: "20 2 * * *", run: (d) => runViolations(d) }, // nightly, after the permit checks (03 10.1, 10.4)
};

async function runOnce(name: string, date?: string) {
  const job = JOBS[name];
  if (!job) throw new Error(`Unknown job "${name}". Jobs: ${Object.keys(JOBS).join(", ")}`);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Date must be YYYY-MM-DD, got "${date}"`);
  const result = await job.run(date);
  console.log(`[job] ${name}: ${JSON.stringify(result)}`);
}

const [, , mode, name, date] = process.argv;
if (mode === "once") {
  runOnce(name, date).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
} else if (process.env.JOBS_ENABLED === "false") {
  console.log("[jobs] JOBS_ENABLED=false, nothing scheduled");
} else {
  for (const [n, j] of Object.entries(JOBS)) {
    cron.schedule(j.schedule, () => { runOnce(n).catch((e) => console.error(`[job] ${n} failed`, e)); }, { timezone: "Asia/Manila" });
    console.log(`[jobs] ${n} scheduled: ${j.schedule} (Asia/Manila)`);
  }
}

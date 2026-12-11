// Background jobs (01 section 8). Run with `npm run jobs`; JOBS_ENABLED=false turns the schedule off.
// Each job also runs once by hand: `npm run job -- <name>`.
import cron from "node-cron";
import { runSessionCleanup } from "./sessions";

const JOBS: Record<string, { schedule: string; run: () => Promise<unknown> }> = {
  sessions: { schedule: "* * * * *", run: runSessionCleanup },
  // M3 to M7 add: overdue, permit-expiry, permit-reminders, payment-reminders, lease-ending, holds.
};

async function runOnce(name: string) {
  const job = JOBS[name];
  if (!job) throw new Error(`Unknown job "${name}". Jobs: ${Object.keys(JOBS).join(", ")}`);
  const result = await job.run();
  console.log(`[job] ${name}:`, result);
}

const [, , mode, name] = process.argv;
if (mode === "once") {
  runOnce(name).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
} else if (process.env.JOBS_ENABLED === "false") {
  console.log("[jobs] JOBS_ENABLED=false, nothing scheduled");
} else {
  for (const [n, j] of Object.entries(JOBS)) {
    cron.schedule(j.schedule, () => { runOnce(n).catch((e) => console.error(`[job] ${n} failed`, e)); }, { timezone: "Asia/Manila" });
    console.log(`[jobs] ${n} scheduled: ${j.schedule} (Asia/Manila)`);
  }
}

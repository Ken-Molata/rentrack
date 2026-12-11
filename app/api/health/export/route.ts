// GET /api/health/export?period=today|7d|30d: the System Health counters as CSV (screen AM, Export). System Administrator.
import { csvResponse } from "@/lib/csv";
import { requireApi } from "@/lib/guard";
import { counterSummary, type Period } from "@/lib/health";
import { todayISO } from "@/lib/time";

export async function GET(req: Request) {
  const g = await requireApi(req, { path: "/admin/health" });
  if (g.error) return g.error;
  const p = new URL(req.url).searchParams.get("period");
  const period: Period = p === "7d" || p === "30d" ? p : "today";
  const rows = await counterSummary(period);
  return csvResponse(`system-health-${period}-${todayISO()}.csv`, ["Counter", "Threshold", "Total", "Status", "Action at threshold"],
    rows.map((r) => [r.label, r.threshold, r.total, r.status, r.action]));
}

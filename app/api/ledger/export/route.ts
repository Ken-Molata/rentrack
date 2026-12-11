// GET /api/ledger/export: the Ledger & Billing list as CSV (screen D, Export CSV). Admin, Finance, PM.
import { csvResponse } from "@/lib/csv";
import { requireApi } from "@/lib/guard";
import { vendorSummaries } from "@/lib/ledger";
import { setting } from "@/lib/settings";
import { todayISO } from "@/lib/time";

export async function GET(req: Request) {
  const g = await requireApi(req, { path: "/admin/ledger" });
  if (g.error) return g.error;
  const rows = await vendorSummaries(await setting("grace_days"));
  return csvResponse(`ledger-${todayISO()}.csv`, ["Vendor ID", "Vendor", "Unit", "Due date", "Outstanding balance", "Status"],
    rows.map((r) => [r.id, r.name, r.units, r.oldestUnpaidDue ?? r.lastDue, r.balance.toFixed(2), r.status]));
}

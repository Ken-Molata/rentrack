// GET /api/reports/<key>: CSV export of one report (screen R). 10 exports per hour per user; every export is logged.
import { csvResponse } from "@/lib/csv";
import { requireApi } from "@/lib/guard";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/session";
import { report, isReport, exportsLastHour, EXPORTS_PER_HOUR } from "@/lib/reports";

export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin", "property_manager", "finance_officer", "compliance_officer", "owner", "auditor"], path: "/admin/reports" });
  if (g.error) return g.error;
  const { key } = await ctx.params;
  if (!isReport(key)) return Response.json({ title: "Not found", message: "Unknown report." }, { status: 404 });
  const ip = await clientIp();
  if ((await exportsLastHour(g.user.userId)) >= EXPORTS_PER_HOUR) {
    await audit({ actorId: g.user.userId, action: "REPORT_EXPORTED", entity: `report ${key}`, ip, result: "blocked" });
    return Response.json({ title: "Too many exports", message: "You can export up to 10 reports per hour. Try again later." }, { status: 429 });
  }
  const r = await report(key);
  await audit({ actorId: g.user.userId, action: "REPORT_EXPORTED", entity: `report ${key}`, ip, after: { rows: r.rows.length } });
  return csvResponse(`${key}.csv`, r.header, r.rows);
}

// POST /api/leases: assign a vendor to a unit (03 3.4). Admin, Property Manager, Leasing Officer.
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { assignVendor } from "@/lib/leases";
import { clientIp } from "@/lib/session";
import { assignSchema, moneyValue } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/spaces" });
  if (g.error) return g.error;
  const p = await parseBody(req, assignSchema);
  if (p.error) return p.error;
  const d = p.data;
  try {
    const r = await assignVendor({ userId: g.user.userId, ip: await clientIp() }, {
      unit: d.unit, vendorId: d.vendorId, start: d.start, end: d.end,
      rent: moneyValue(d.rent), deposit: moneyValue(d.deposit), conditional: !!d.conditional,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return leaseErrorJson(e); }
}

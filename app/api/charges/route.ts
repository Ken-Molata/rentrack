// POST /api/charges: Add Charge (03 4.3, screen O). Admin and Finance.
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { addCharge } from "@/lib/billing";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { chargeSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/billing" });
  if (g.error) return g.error;
  const p = await parseBody(req, chargeSchema);
  if (p.error) return p.error;
  try { return NextResponse.json({ ok: true, ...(await addCharge({ userId: g.user.userId, ip: await clientIp() }, p.data)) }); }
  catch (e) { return leaseErrorJson(e); }
}

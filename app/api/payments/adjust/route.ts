// POST /api/payments/adjust: reversal of a payment or waiver of a charge, with a required reason (03 4.5, 10.3).
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { postAdjustment } from "@/lib/billing";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { adjustmentSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/payments" });
  if (g.error) return g.error;
  const p = await parseBody(req, adjustmentSchema);
  if (p.error) return p.error;
  try { return NextResponse.json({ ok: true, ...(await postAdjustment({ userId: g.user.userId, ip: await clientIp() }, p.data)) }); }
  catch (e) { return leaseErrorJson(e); }
}

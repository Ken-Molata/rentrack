// POST /api/payments: Record Payment (03 4.4, screen D). Admin and Finance. There is no PUT or DELETE (03 4.5).
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { recordPayment } from "@/lib/billing";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { todayISO } from "@/lib/time";
import { paymentSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/payments" });
  if (g.error) return g.error;
  const p = await parseBody(req, paymentSchema(todayISO()));
  if (p.error) return p.error;
  try { return NextResponse.json({ ok: true, ...(await recordPayment({ userId: g.user.userId, ip: await clientIp() }, p.data)) }); }
  catch (e) { return leaseErrorJson(e); }
}

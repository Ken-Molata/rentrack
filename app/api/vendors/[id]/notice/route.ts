// POST /api/vendors/:id/notice: Send notice to a delinquent vendor (03 4.6 step 3). Admin and Finance.
import { NextResponse } from "next/server";
import { leaseErrorJson } from "@/lib/api";
import { sendNotice } from "@/lib/billing";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const g = await requireApi(req, { path: "/admin/payments" });
  if (g.error) return g.error;
  try { return NextResponse.json({ ok: true, ...(await sendNotice({ userId: g.user.userId, ip: await clientIp() }, id)) }); }
  catch (e) { return leaseErrorJson(e); }
}

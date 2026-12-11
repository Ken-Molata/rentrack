// POST /api/leases/:id/renew {end, rent} (03 3.5 step 3).
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { q1 } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { renewLease } from "@/lib/leases";
import { clientIp } from "@/lib/session";
import { moneyValue, renewSchema } from "@/lib/validation";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const g = await requireApi(req, { path: "/admin/leases" });
  if (g.error) return g.error;
  const lease = /^\d+$/.test(id) ? await q1<{ end_date: string }>("SELECT end_date FROM leases WHERE id = $1", [Number(id)]) : null;
  if (!lease) return NextResponse.json({ error: "Lease not found" }, { status: 404 });
  const p = await parseBody(req, renewSchema(lease.end_date));
  if (p.error) return p.error;
  try {
    await renewLease({ userId: g.user.userId, ip: await clientIp() }, Number(id), { end: p.data.end, rent: moneyValue(p.data.rent) });
    return NextResponse.json({ ok: true });
  } catch (e) { return leaseErrorJson(e); }
}

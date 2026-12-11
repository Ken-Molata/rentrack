// POST /api/leases/:id/end {effective, reason, notes} (03 3.6, modal N2).
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { endLease } from "@/lib/leases";
import { clientIp } from "@/lib/session";
import { mediumDate, todayISO } from "@/lib/time";
import { endLeaseSchema } from "@/lib/validation";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const g = await requireApi(req, { path: "/admin/leases" });
  if (g.error) return g.error;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "Lease not found" }, { status: 404 });
  const today = todayISO();
  const p = await parseBody(req, endLeaseSchema(today, mediumDate(today)));
  if (p.error) return p.error;
  try {
    const r = await endLease({ userId: g.user.userId, ip: await clientIp() }, Number(id), p.data);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return leaseErrorJson(e); }
}

// POST /api/units/:code/status {status}: manual Available/Occupied toggle (03 3.3). Staff who can open Space Allocation.
import { NextResponse } from "next/server";
import { z } from "zod";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { setUnitStatus } from "@/lib/unit-write";

const schema = z.object({ status: z.enum(["available", "occupied"]) });

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const g = await requireApi(req, { path: "/admin/spaces" });
  if (g.error) return g.error;
  const p = await parseBody(req, schema);
  if (p.error) return p.error;
  try {
    await setUnitStatus({ userId: g.user.userId, ip: await clientIp() }, code, p.data.status);
    return NextResponse.json({ ok: true });
  } catch (e) { return leaseErrorJson(e); }
}

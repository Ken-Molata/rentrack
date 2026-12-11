// POST /api/units/:code/archive (03 3.2 steps 3 and 4). Admin and Property Manager.
import { NextResponse } from "next/server";
import { leaseErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { archiveUnit } from "@/lib/unit-write";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const g = await requireApi(req, { path: `/admin/spaces/${code}/edit` });
  if (g.error) return g.error;
  try {
    await archiveUnit({ userId: g.user.userId, ip: await clientIp() }, code);
    return NextResponse.json({ ok: true });
  } catch (e) { return leaseErrorJson(e); }
}

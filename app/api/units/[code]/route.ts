// PATCH /api/units/:code: edit a unit (03 3.2 step 2). Admin and Property Manager. The code itself is not editable.
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { updateUnit } from "@/lib/unit-write";
import { unitSchema } from "@/lib/validation";

export async function PATCH(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const g = await requireApi(req, { path: `/admin/spaces/${code}/edit` });
  if (g.error) return g.error;
  const p = await parseBody(req, unitSchema);
  if (p.error) return p.error;
  try {
    const u = await updateUnit({ userId: g.user.userId, ip: await clientIp() }, code, p.data);
    return NextResponse.json({ ok: true, unit: u });
  } catch (e) { return leaseErrorJson(e); }
}

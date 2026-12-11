// POST /api/disputes/:id/decide: uphold or remove a disputed violation (03 10.8 steps 3 and 4). Property Manager and Admin.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { decideDispute } from "@/lib/violations";

const Body = z.object({ decision: z.enum(["upheld", "removed"]), reason: z.string().max(2000).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["property_manager", "system_admin"], path: "/admin/violations" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await decideDispute({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id), b.data.decision, b.data.reason));
  } catch (e) { return actionErrorJson(e); }
}

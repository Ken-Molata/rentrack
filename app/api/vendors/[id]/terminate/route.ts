// POST /api/vendors/:id/terminate: terminate and ban (03 10.6, 10.10 step 1). System Administrator only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { terminateVendor } from "@/lib/violations";

const Body = z.object({ reason: z.string().max(2000).default(""), typed: z.string().max(40).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin"], path: "/admin/violations" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await terminateVendor({ userId: g.user.userId, ip: await clientIp() }, (await params).id, b.data.reason, b.data.typed));
  } catch (e) { return actionErrorJson(e); }
}

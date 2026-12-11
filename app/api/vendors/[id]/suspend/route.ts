// POST /api/vendors/:id/suspend (03 10.5). Property Manager and Admin.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { suspendVendor } from "@/lib/violations";

const Body = z.object({ reason: z.string().max(2000).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["property_manager", "system_admin"], path: "/admin/violations" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await suspendVendor({ userId: g.user.userId, ip: await clientIp() }, (await params).id, b.data.reason));
  } catch (e) { return actionErrorJson(e); }
}

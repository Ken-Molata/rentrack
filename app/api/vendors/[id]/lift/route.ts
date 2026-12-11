// POST /api/vendors/:id/lift: lift a suspension (03 10.7). Property Manager and Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { liftSuspension } from "@/lib/violations";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["property_manager", "system_admin"], path: "/admin/violations" });
  if (g.error) return g.error;
  try {
    return NextResponse.json(await liftSuspension({ userId: g.user.userId, ip: await clientIp() }, (await params).id));
  } catch (e) { return actionErrorJson(e); }
}

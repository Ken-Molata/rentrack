// POST /api/applications/:id/send-back (03 5.15 step 4). Compliance and Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { sendBack } from "@/lib/applications";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { path: "/compliance/applications" });
  if (g.error) return g.error;
  const { id } = await params;
  try {
    return NextResponse.json(await sendBack({ userId: g.user.userId, ip: await clientIp() }, id));
  } catch (e) { return actionErrorJson(e); }
}

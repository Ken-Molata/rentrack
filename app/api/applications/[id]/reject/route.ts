// POST /api/applications/:id/reject (03 5.15 step 8). Compliance and Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { rejectApplication } from "@/lib/applications";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { path: "/compliance/applications" });
  if (g.error) return g.error;
  const { id } = await params;
  const b = (await req.json().catch(() => ({}))) as { reason?: unknown; note?: unknown };
  try {
    return NextResponse.json(await rejectApplication({ userId: g.user.userId, ip: await clientIp() }, id,
      typeof b.reason === "string" ? b.reason : "", typeof b.note === "string" ? b.note.slice(0, 1000) : ""));
  } catch (e) { return actionErrorJson(e); }
}

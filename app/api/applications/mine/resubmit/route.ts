// POST /api/applications/mine/resubmit (03 5.15 step 7). Applicant only.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { latestApplicationOf, resubmitApplication } from "@/lib/applications";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["applicant"], path: "/apply/status" });
  if (g.error) return g.error;
  const a = await latestApplicationOf(g.user.userId);
  if (!a) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  try {
    await resubmitApplication({ userId: g.user.userId, ip: await clientIp() }, a.id);
    return NextResponse.json({ ok: true });
  } catch (e) { return actionErrorJson(e); }
}

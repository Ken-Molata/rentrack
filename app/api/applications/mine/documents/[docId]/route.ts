// POST /api/applications/mine/documents/:docId: attach a new file to a "needs fix" document (03 5.15 steps 5 and 6).
// Applicant only, own application only.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { replaceDocument } from "@/lib/applications";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const g = await requireApi(req, { roles: ["applicant"], path: "/apply/status" });
  if (g.error) return g.error;
  const { docId } = await params;
  const b = (await req.json().catch(() => ({}))) as { key?: unknown };
  if (typeof b.key !== "string") return NextResponse.json({ error: "Upload the file again." }, { status: 400 });
  try {
    return NextResponse.json(await replaceDocument({ userId: g.user.userId, ip: await clientIp() }, Number(docId), b.key));
  } catch (e) { return actionErrorJson(e); }
}

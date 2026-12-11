// POST /api/applications/:id/documents: one document decision (03 5.12 step 7, 5.15 steps 1 and 2). Compliance and Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { decideDocument, type DocDecision } from "@/lib/applications";
import type { DocType } from "@/lib/application-docs";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { path: "/compliance/applications" });
  if (g.error) return g.error;
  const { id } = await params;
  const b = (await req.json().catch(() => ({}))) as { docId?: number; missing?: string; action?: string; checks?: unknown; reasons?: unknown; note?: unknown };
  let d: DocDecision;
  if (b.action === "accept") d = { action: "accept", checks: Array.isArray(b.checks) ? b.checks.map((x) => x === true) : [] };
  else if (b.action === "fix") d = { action: "fix", reasons: Array.isArray(b.reasons) ? b.reasons.filter((x): x is string => typeof x === "string") : [], note: typeof b.note === "string" ? b.note.slice(0, 1000) : "" };
  else if (b.action === "city") d = { action: "city" };
  else return NextResponse.json({ error: "Choose a decision." }, { status: 400 });
  const ref = typeof b.docId === "number" ? { id: b.docId } : typeof b.missing === "string" ? { missing: b.missing as DocType } : null;
  if (!ref) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  try {
    return NextResponse.json(await decideDocument({ userId: g.user.userId, ip: await clientIp() }, id, ref, d));
  } catch (e) { return actionErrorJson(e); }
}

// POST /api/standing/disputes: the vendor disputes one of their violations (03 10.8 step 1). Multipart: violationId, reason, proof.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { fileDispute } from "@/lib/violations";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["vendor"], path: "/portal/standing" });
  if (g.error) return g.error;
  if (!g.user.vendorId) return NextResponse.json({ error: "No vendor record is linked to this account." }, { status: 403 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload failed. Try again." }, { status: 400 });
  const file = form.get("proof");
  try {
    const r = await fileDispute({ userId: g.user.userId, ip: await clientIp() }, g.user.vendorId, Number(form.get("violationId")),
      String(form.get("reason") ?? "").slice(0, 2000), file instanceof File ? file : null);
    return NextResponse.json(r, { status: 201 });
  } catch (e) { return actionErrorJson(e); }
}

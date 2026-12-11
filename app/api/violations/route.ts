// POST /api/violations: record a rule violation (03 10.2). Property Manager, Compliance Officer, Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { recordManual } from "@/lib/violations";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["property_manager", "compliance_officer", "system_admin"], path: "/admin/violations" });
  if (g.error) return g.error;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload failed. Try again." }, { status: 400 });
  const s = (k: string) => String(form.get(k) ?? "").slice(0, 2000);
  const file = form.get("photo");
  try {
    const r = await recordManual({ userId: g.user.userId, ip: await clientIp() },
      { vendorId: s("vendorId"), type: s("type"), description: s("description") }, file instanceof File ? file : null);
    return NextResponse.json(r, { status: 201 });
  } catch (e) { return actionErrorJson(e); }
}

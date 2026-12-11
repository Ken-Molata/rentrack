// POST /api/permits: a vendor uploads a business permit (03 5.1 step 8, 5.11, 10.9, 10.12). Vendors only, for their
// own record. Multipart form: file, type, biz, owner, no, exp, from (special permits), agree.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { submitPermit } from "@/lib/permits";
import { clientIp } from "@/lib/session";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["vendor"], path: "/portal/compliance" });
  if (g.error) return g.error;
  if (!g.user.vendorId) return NextResponse.json({ error: "No vendor record is linked to this account." }, { status: 403 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload failed. Try again." }, { status: 400 });
  const s = (k: string) => String(form.get(k) ?? "");
  const file = form.get("file");
  try {
    const r = await submitPermit({ userId: g.user.userId, ip: await clientIp() }, g.user.vendorId, {
      type: s("type"), biz: s("biz"), owner: s("owner"), no: s("no"), exp: s("exp"), from: s("from"), agree: s("agree") === "true",
    }, file instanceof File ? file : null);
    return NextResponse.json(r, { status: 201 });
  } catch (e) { return actionErrorJson(e); }
}

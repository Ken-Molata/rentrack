// POST /api/proofs: a vendor uploads a proof of payment (03 4.9 steps 1 to 3). Vendors only, for their own record.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { submitProof } from "@/lib/proofs";
import { clientIp } from "@/lib/session";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["vendor"], path: "/portal/payments" });
  if (g.error) return g.error;
  if (!g.user.vendorId) return NextResponse.json({ error: "No vendor record is linked to this account." }, { status: 403 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload failed. Try again." }, { status: 400 });
  const s = (k: string) => String(form.get(k) ?? "");
  const file = form.get("file");
  try {
    const r = await submitProof({ userId: g.user.userId, ip: await clientIp() }, g.user.vendorId,
      { purpose: s("purpose"), amount: s("amount"), date: s("date"), ref: s("ref"), note: s("note") }, file instanceof File ? file : null);
    return NextResponse.json(r, { status: 201 });
  } catch (e) { return actionErrorJson(e); }
}

// POST /api/standing/ack: the vendor acknowledges a final warning (03 10.4 step 3). Vendors only, for themselves.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { acknowledge } from "@/lib/violations";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["vendor"], path: "/portal/standing" });
  if (g.error) return g.error;
  if (!g.user.vendorId) return NextResponse.json({ error: "No vendor record is linked to this account." }, { status: 403 });
  try {
    return NextResponse.json(await acknowledge({ userId: g.user.userId, ip: await clientIp() }, g.user.vendorId));
  } catch (e) { return actionErrorJson(e); }
}

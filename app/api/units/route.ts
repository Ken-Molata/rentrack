// POST /api/units: add a unit (03 3.1, screen L). Admin and Property Manager.
import { NextResponse } from "next/server";
import { leaseErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { createUnit } from "@/lib/unit-write";
import { unitSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/spaces/new" });
  if (g.error) return g.error;
  const p = await parseBody(req, unitSchema);
  if (p.error) return p.error;
  try {
    const u = await createUnit({ userId: g.user.userId, ip: await clientIp() }, p.data);
    return NextResponse.json({ ok: true, unit: u });
  } catch (e) { return leaseErrorJson(e); }
}

// POST /api/reservations: Reserve for vendor (03 4.8 steps 1 and 2; 08 D10). Leasing Officer, Property Manager, Admin.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { reserveUnit } from "@/lib/reservations";
import { clientIp } from "@/lib/session";

const Body = z.object({ unit: z.string().min(1).max(20), vendorId: z.string().min(1, "Choose a vendor.").max(20) });

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["leasing_officer", "property_manager", "system_admin"], path: "/admin/spaces" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await reserveUnit({ userId: g.user.userId, ip: await clientIp() }, b.data.unit, b.data.vendorId), { status: 201 });
  } catch (e) { return actionErrorJson(e); }
}

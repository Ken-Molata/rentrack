// POST /api/permits/:id/city: Mark for city verification (03 5.12 item 7). Compliance Officer and System Administrator.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { markCityVerification } from "@/lib/permits";
import { clientIp } from "@/lib/session";

const Body = z.object({ checks: z.record(z.string(), z.boolean()).default({}), typedNo: z.string().max(40).default(""), typedExp: z.string().max(10).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["compliance_officer", "system_admin"], path: "/admin/compliance" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await markCityVerification({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id), b.data));
  } catch (e) { return actionErrorJson(e); }
}

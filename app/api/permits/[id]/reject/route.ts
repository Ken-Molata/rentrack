// POST /api/permits/:id/reject (03 5.4, 10.9, 10.12 step 4). Compliance Officer and System Administrator.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { rejectPermit } from "@/lib/permits";
import { clientIp } from "@/lib/session";

const Body = z.object({
  code: z.string().max(40).default(""), note: z.string().max(2000).default(""),
  checks: z.record(z.string(), z.boolean()).optional(), typedNo: z.string().max(40).optional(), typedExp: z.string().max(10).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["compliance_officer", "system_admin"], path: "/admin/compliance" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await rejectPermit({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id), b.data));
  } catch (e) { return actionErrorJson(e); }
}

// POST /api/applications/:id/details: the office corrects typed details with a reason (team decision 2026-12-11).
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { editApplicationDetails } from "@/lib/details-edit";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

const S = z.string().max(300).default("");
const Body = z.object({ business_name: S, owner_name: S, owner_birthdate: S, id_type: S, id_number: S, registration_no: S, tin: S, email: S, mobile: S, reason: z.string().max(2000).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["compliance_officer", "system_admin"], path: "/compliance/applications" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await editApplicationDetails({ userId: g.user.userId, ip: await clientIp() }, decodeURIComponent((await params).id), b.data));
  } catch (e) { return actionErrorJson(e); }
}

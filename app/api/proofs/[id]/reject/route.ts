// POST /api/proofs/:id/reject (03 4.9 step 7, 4.8 step 6). Finance Officer and Admin.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { rejectProof } from "@/lib/proofs";
import { clientIp } from "@/lib/session";

const Body = z.object({ code: z.string().max(40).default(""), note: z.string().max(2000).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["finance_officer", "system_admin"], path: "/finance/proofs" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try {
    return NextResponse.json(await rejectProof({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id), b.data.code, b.data.note));
  } catch (e) { return actionErrorJson(e); }
}

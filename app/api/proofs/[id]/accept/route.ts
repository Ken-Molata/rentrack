// POST /api/proofs/:id/accept: Accept and post to ledger (03 4.9 step 6, 4.8 step 5). Finance Officer and Admin.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { acceptProof } from "@/lib/proofs";
import { clientIp } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["finance_officer", "system_admin"], path: "/finance/proofs" });
  if (g.error) return g.error;
  try {
    return NextResponse.json(await acceptProof({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id)));
  } catch (e) { return actionErrorJson(e); }
}

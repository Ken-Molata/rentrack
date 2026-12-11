// POST /api/users/:id/reset-link: issue a one-time password link to hand over at the office (team decision,
// no email service). System Administrator only. Audited PASSWORD_LINK_ISSUED.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { issueResetLink } from "@/lib/users-admin";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin"], path: "/admin/users" });
  if (g.error) return g.error;
  try { return NextResponse.json(await issueResetLink({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id))); }
  catch (e) { return actionErrorJson(e); }
}

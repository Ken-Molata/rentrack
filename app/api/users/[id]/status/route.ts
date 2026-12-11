// POST /api/users/:id/status {op: deactivate|reactivate|unlock, typed}: 03 6.2. System Administrator only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { setUserStatus } from "@/lib/users-admin";

const Body = z.object({ op: z.enum(["deactivate", "reactivate", "unlock"]), typed: z.string().max(20).default("") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin"], path: "/admin/users" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try { return NextResponse.json(await setUserStatus({ userId: g.user.userId, ip: await clientIp() }, Number((await params).id), b.data.op, b.data.typed)); }
  catch (e) { return actionErrorJson(e); }
}

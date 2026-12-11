// POST /api/users: create a staff account (03 6.1). System Administrator only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { actionErrorJson, parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { createUser } from "@/lib/users-admin";

const Body = z.object({ name: z.string().max(120).default(""), email: z.string().max(200).default(""), role: z.string().max(40).default("") });

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["system_admin"], path: "/admin/users" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  try { return NextResponse.json(await createUser({ userId: g.user.userId, ip: await clientIp() }, b.data)); }
  catch (e) { return actionErrorJson(e); }
}

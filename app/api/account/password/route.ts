// POST /api/account/password: change password while logged in (03 2.4).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { checkPassword, hashPassword } from "@/lib/auth";
import { pool, q1 } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp, revokeAllForUser } from "@/lib/session";
import { setting } from "@/lib/settings";
import { changePasswordSchema } from "@/lib/validation";

const ROLES = ["system_admin", "property_manager", "leasing_officer", "finance_officer", "compliance_officer", "vendor", "owner", "auditor", "facilities", "front_desk"] as const;

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: [...ROLES] });
  if (g.error) return g.error;
  const min = await setting("password_min_length");
  const parsed = changePasswordSchema(min).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return NextResponse.json({ error: i.message, field: String(i.path[0] ?? "") }, { status: 400 });
  }
  const row = await q1<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [g.user.userId]);
  const ip = await clientIp();
  if (!(await checkPassword(parsed.data.current, row?.password_hash ?? null))) {
    await audit({ actorId: g.user.userId, action: "PASSWORD_CHANGE", entity: g.user.email, ip, result: "denied", after: { reason: "wrong_current" } });
    return NextResponse.json({ error: "Current password is incorrect.", field: "current" }, { status: 400 });
  }
  await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [g.user.userId, await hashPassword(parsed.data.password)]);
  const others = await revokeAllForUser(g.user.userId, "password changed", g.user.sessionId);
  await audit({ actorId: g.user.userId, action: "PASSWORD_CHANGE", entity: g.user.email, ip, after: { other_sessions_revoked: others } });
  return NextResponse.json({ ok: true, othersRevoked: others });
}

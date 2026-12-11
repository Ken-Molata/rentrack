// POST /api/auth/reset (03 2.3 steps 5 to 7).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { pool, q1 } from "@/lib/db";
import { checkOrigin } from "@/lib/guard";
import { findValidToken } from "@/lib/reset";
import { clientIp, revokeAllForUser } from "@/lib/session";
import { setting } from "@/lib/settings";
import { resetSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const min = await setting("password_min_length");
  const parsed = resetSchema(min).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const t = await findValidToken(parsed.data.token);
  if (!t) return NextResponse.json({ error: "This link is no longer valid.", invalid: true }, { status: 410 });
  const hash = await hashPassword(parsed.data.password);
  // Mark used first; the WHERE makes a second request with the same token fail.
  const used = await pool.query("UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1 AND used_at IS NULL", [t.id]);
  if (!used.rowCount) return NextResponse.json({ error: "This link is no longer valid.", invalid: true }, { status: 410 });
  await pool.query("UPDATE users SET password_hash = $2, failed_logins = 0 WHERE id = $1", [t.user_id, hash]);
  const revoked = await revokeAllForUser(t.user_id, "password reset");
  const u = await q1<{ email: string }>("SELECT email FROM users WHERE id = $1", [t.user_id]);
  await audit({ actorId: t.user_id, action: "PASSWORD_RESET", entity: u?.email ?? `user:${t.user_id}`, ip: await clientIp(), after: { sessions_revoked: revoked } });
  return NextResponse.json({ ok: true });
}

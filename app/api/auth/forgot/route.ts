// POST /api/auth/forgot (03 2.2, 10.10 step 3). Same answer whether or not the account exists.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool, q1 } from "@/lib/db";
import { checkOrigin } from "@/lib/guard";
import { appUrl, sendEmail } from "@/lib/mailer";
import { clientIp, sha256 } from "@/lib/session";
import { forgotSchema } from "@/lib/validation";

const PER_HOUR = 3;
const TOKEN_MINUTES = 30;

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const parsed = forgotSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const email = parsed.data.email.trim().toLowerCase();
  const ip = await clientIp();

  const used = await q1<{ n: number; next_in: number | null }>(
    `SELECT COUNT(*)::int AS n,
            CEIL(EXTRACT(EPOCH FROM (MIN(created_at) + INTERVAL '1 hour' - NOW())) / 60)::int AS next_in
       FROM audit_log WHERE action = 'PASSWORD_RESET_REQUEST' AND entity = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
    [email],
  );
  if ((used?.n ?? 0) >= PER_HOUR) {
    await audit({ actorId: null, action: "PASSWORD_RESET_REQUEST", entity: email, ip, result: "blocked", after: { reason: "limit" } });
    return NextResponse.json({ ok: true, used: PER_HOUR, limit: PER_HOUR, nextInMinutes: Math.max(1, used?.next_in ?? 60), limited: true });
  }

  const user = await q1<{ id: number; status: string }>("SELECT id, status FROM users WHERE lower(email) = $1", [email]);
  let sent = false;
  if (user && user.status === "active") {
    const token = randomBytes(32).toString("base64url");
    await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, created_at, expires_at)
       VALUES ($1, $2, NOW(), NOW() + make_interval(mins => $3))`,
      [user.id, sha256(token), TOKEN_MINUTES],
    );
    const link = `${appUrl()}/reset-password?token=${token}`;
    // Not awaited: the answer must take the same time whether or not the account exists.
    void sendEmail(email, "Reset your RentTrack password",
      `Use this link to set a new password. It expires in ${TOKEN_MINUTES} minutes and works once.\n${link}`);
    sent = true;
  }
  // Banned, deactivated and unknown emails: nothing is sent, but the answer is the same (10.10 step 3).
  await audit({ actorId: user?.id ?? null, action: "PASSWORD_RESET_REQUEST", entity: email, ip, after: { link_created: sent } });
  const n = (used?.n ?? 0) + 1;
  return NextResponse.json({
    ok: true, used: n, limit: PER_HOUR,
    nextInMinutes: n >= PER_HOUR ? Math.max(1, used?.next_in ?? 60) : null,
  });
}

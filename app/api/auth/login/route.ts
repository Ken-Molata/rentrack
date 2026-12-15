// POST /api/auth/login (03 2.1, 10.10 step 2, 08 D4).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { checkPassword, lockoutState } from "@/lib/auth";
import { bump } from "@/lib/counters";
import { pool, q1 } from "@/lib/db";
import { checkOrigin } from "@/lib/guard";
import { notifyRole } from "@/lib/notify";
import { LANDING, safeNext, shortName, type Role } from "@/lib/rbac";
import { clientIp, createSession } from "@/lib/session";
import { loginSchema } from "@/lib/validation";

const MSG_DEACTIVATED = "Account deactivated. Contact the property office to restore access.";
const MSG_BANNED = "This account is no longer active. Contact the property office.";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const parsed = loginSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check your details and try again.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const email = parsed.data.email.trim().toLowerCase();
  const ip = await clientIp();

  // 1. Rate limit for this email + IP.
  const lock = await lockoutState(email, ip);
  if (lock.locked) {
    await audit({ actorId: null, action: "LOGIN_BLOCKED", entity: email, ip, result: "blocked", after: { reason: "locked" } });
    return NextResponse.json({ error: "Too many login attempts", locked: true, retryAfter: lock.secondsLeft }, { status: 429 });
  }

  // 2. Look up the account and compare the bcrypt hash. Unknown email and wrong password get the same answer.
  const user = await q1<{ id: number; full_name: string; role: Role; status: string; password_hash: string; business_name: string | null }>(
    `SELECT u.id, u.full_name, u.role, u.status, u.password_hash, v.business_name
       FROM users u LEFT JOIN vendors v ON v.user_id = u.id WHERE lower(u.email) = $1`,
    [email],
  );
  const ok = await checkPassword(parsed.data.password, user?.password_hash ?? null);

  if (!ok) {
    await audit({ actorId: user?.id ?? null, action: "LOGIN_FAILED", entity: email, ip, result: "denied", after: { reason: "wrong_password" } });
    await bump("failed_login", email, "Wrong password");
    if (user) await pool.query("UPDATE users SET failed_logins = failed_logins + 1 WHERE id = $1", [user.id]);
    const failures = lock.failures + 1;
    if (failures >= lock.max) {
      // Shown as Locked in Users & Audit so the office can Unlock it (03 6.2).
      if (user) await pool.query("UPDATE users SET status = 'locked' WHERE id = $1 AND status = 'active'", [user.id]);
      await audit({ actorId: user?.id ?? null, action: "ACCOUNT_LOCKED", entity: email, ip, result: "blocked", after: { minutes: lock.minutes } });
      await notifyRole("system_admin", "security", "Account locked",
        `${email} · ${lock.max} failed logins from ${ip}. Sign-in paused for ${lock.minutes} minutes.`);
      return NextResponse.json(
        { error: "Too many login attempts", locked: true, retryAfter: lock.minutes * 60 },
        { status: 429 },
      );
    }
    return NextResponse.json({ error: "Invalid email or password", attemptsLeft: lock.max - failures }, { status: 401 });
  }

  // 3. Deactivated or banned accounts are refused with 403, logged and counted (08 D4).
  if (user!.status === "deactivated" || user!.status === "banned") {
    const banned = user!.status === "banned";
    await audit({ actorId: user!.id, action: "LOGIN_FAILED", entity: email, ip, result: "denied", after: { reason: user!.status } });
    await bump("failed_login", email, banned ? "Banned account login attempt" : "Deactivated account login attempt");
    return NextResponse.json({ error: banned ? MSG_BANNED : MSG_DEACTIVATED, refused: user!.status }, { status: 403 });
  }

  // 4. Success: reset counter, create the server-side session, log, route by role.
  // The lock window has passed: the account is active again.
  await pool.query("UPDATE users SET failed_logins = 0, last_login = NOW(), status = CASE WHEN status = 'locked' THEN 'active' ELSE status END WHERE id = $1", [user!.id]);
  await createSession(user!.id, !!parsed.data.remember);
  await audit({ actorId: user!.id, action: "LOGIN", entity: email, ip });
  const name = user!.role === "vendor" && user!.business_name ? user!.business_name : shortName(user!.full_name);
  const redirect = safeNext(user!.role, parsed.data.next) ?? LANDING[user!.role];
  return NextResponse.json({ ok: true, redirect, name });
}

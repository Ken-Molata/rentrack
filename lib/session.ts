import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { pool, q1 } from "./db";
import { setting } from "./settings";
import type { Role } from "./rbac";

export const COOKIE = "rt_session";
export const ABSOLUTE_HOURS = 8; // 03 2.5 step 4
const REMEMBER_DAYS = 7; // "Keep me signed in on this device (7 days)" (screen A): cookie lifetime only

export type SessionUser = {
  sessionId: string;
  userId: number;
  fullName: string;
  email: string;
  role: Role;
  vendorId: string | null;
  businessName: string | null;
  lastSeenAt: string;
  createdAt: string;
};

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "127.0.0.1").replace(/^::ffff:/, "");
}

export async function createSession(userId: number, remember: boolean): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  await pool.query(
    `INSERT INTO sessions (id, user_id, ip_address, user_agent, remember, created_at, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
    [sha256(token), userId, await clientIp(), h.get("user-agent")?.slice(0, 300) ?? null, remember],
  );
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: true, // browsers treat http://localhost as a secure context, so this also works in development
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: REMEMBER_DAYS * 24 * 3600 } : {}),
  });
  return sha256(token);
}

export type SessionState = { user: SessionUser | null; expired: boolean };

/** Reads and validates the session once per request. Idle 15 min (setting) and absolute 8 h. */
export const readSession = cache(async (): Promise<SessionState> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return { user: null, expired: false };
  const idle = await setting("idle_timeout_minutes");
  const row = await q1<{
    id: string; user_id: number; full_name: string; email: string; role: Role; status: string;
    vendor_id: string | null; business_name: string | null; last_seen_at: string; created_at: string;
    revoked_at: string | null; idle_out: boolean; abs_out: boolean;
  }>(
    `SELECT s.id, s.user_id, u.full_name, u.email, u.role, u.status, v.id AS vendor_id, v.business_name,
            s.last_seen_at, s.created_at, s.revoked_at,
            s.last_seen_at < NOW() - make_interval(mins => $2) AS idle_out,
            s.created_at < NOW() - make_interval(hours => $3) AS abs_out
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN vendors v ON v.user_id = u.id
      WHERE s.id = $1`,
    [sha256(token), idle, ABSOLUTE_HOURS],
  );
  if (!row || row.revoked_at) return { user: null, expired: !!row };
  if (row.idle_out || row.abs_out || row.status !== "active") {
    await revokeSession(row.id, row.status !== "active" ? `account ${row.status}` : row.idle_out ? "idle timeout" : "absolute timeout");
    return { user: null, expired: true };
  }
  return {
    expired: false,
    user: {
      sessionId: row.id, userId: row.user_id, fullName: row.full_name, email: row.email, role: row.role,
      vendorId: row.vendor_id, businessName: row.business_name, lastSeenAt: row.last_seen_at, createdAt: row.created_at,
    },
  };
});

/** Marks activity. Page views and API calls both count. */
export async function touch(sessionId: string) {
  await pool.query("UPDATE sessions SET last_seen_at = NOW() WHERE id = $1 AND revoked_at IS NULL", [sessionId]);
}

export async function revokeSession(sessionId: string, reason: string) {
  await pool.query(
    "UPDATE sessions SET revoked_at = NOW(), revoked_reason = $2 WHERE id = $1 AND revoked_at IS NULL",
    [sessionId, reason],
  );
}

/** Ends every session of a user at once (ban, password reset, "Log out of all devices"). 08 D12. */
export async function revokeAllForUser(userId: number, reason: string, exceptSessionId?: string) {
  const r = await pool.query(
    `UPDATE sessions SET revoked_at = NOW(), revoked_reason = $2
      WHERE user_id = $1 AND revoked_at IS NULL AND ($3::text IS NULL OR id <> $3)`,
    [userId, reason, exceptSessionId ?? null],
  );
  return r.rowCount ?? 0;
}

export async function clearCookie() {
  (await cookies()).set(COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
}

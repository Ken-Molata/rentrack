import bcrypt from "bcryptjs";
import { q1 } from "./db";
import { setting } from "./settings";

export const BCRYPT_COST = 12;
// Compared against when the email is unknown, so timing does not reveal whether an account exists.
const DUMMY_HASH = "$2b$12$RESHKL3HoURpRsykAt1tGOI8uJ12whkqzBHxadwg3/C01YhZpUaXi";

export async function checkPassword(plain: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(plain, hash ?? DUMMY_HASH);
  return !!hash && ok;
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_COST);

/**
 * Login lockout (03 2.1 step 4, 10.9): failed attempts for this email + IP in the lockout window,
 * counted only after the last successful login from the same pair.
 * Returns the number of failures and, when locked, the seconds left.
 */
export async function lockoutState(email: string, ip: string) {
  const max = await setting("max_login_attempts");
  const minutes = await setting("lockout_minutes");
  const r = await q1<{ n: number; last: string | null; left: number | null }>(
    `WITH ok AS (
       SELECT MAX(created_at) AS t FROM audit_log
        WHERE (action = 'LOGIN' AND entity = $1 AND ip_address = $2)
           -- an office Unlock (03 6.2) clears the lockout from every address
           OR (action = 'USER_UNLOCKED' AND entity = (SELECT 'user:' || id FROM users WHERE lower(email) = lower($1)))
     ), f AS (
       SELECT created_at FROM audit_log
        WHERE action = 'LOGIN_FAILED' AND entity = $1 AND ip_address = $2
          AND after_val->>'reason' = 'wrong_password'
          AND created_at > NOW() - make_interval(mins => $3)
          AND created_at > COALESCE((SELECT t FROM ok), '-infinity')
     )
     SELECT COUNT(*)::int AS n, MAX(created_at) AS last,
            EXTRACT(EPOCH FROM (MAX(created_at) + make_interval(mins => $3) - NOW()))::int AS left
       FROM f`,
    [email, ip, minutes],
  );
  const n = r?.n ?? 0;
  return { failures: n, max, minutes, locked: n >= max, secondsLeft: n >= max ? Math.max(0, r?.left ?? 0) : 0 };
}

import { q1 } from "./db";
import { sha256 } from "./session";

/** A reset token is valid if it exists, is unused and has not expired (03 2.3 step 2). */
export async function findValidToken(token: string) {
  if (!token) return null;
  return q1<{ id: number; user_id: number }>(
    `SELECT t.id, t.user_id FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > NOW() AND u.status = 'active'`,
    [sha256(token)],
  );
}

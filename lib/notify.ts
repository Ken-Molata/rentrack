import type { PoolClient } from "pg";
import { pool } from "./db";

export type Category = "payment" | "permit" | "violation" | "application" | "security" | "lease";

/** In-app notification (always sent). Email is optional and not wired yet (08 D5, open question D2). */
export async function notify(userId: number, category: Category, title: string, body: string, c?: PoolClient) {
  await (c ?? pool).query(
    "INSERT INTO notifications (user_id, category, title, body, is_read, created_at) VALUES ($1, $2, $3, $4, FALSE, NOW())",
    [userId, category, title, body],
  );
}

/** Notify every active user with a role. */
export async function notifyRole(role: string, category: Category, title: string, body: string, c?: PoolClient) {
  await (c ?? pool).query(
    `INSERT INTO notifications (user_id, category, title, body, is_read, created_at)
     SELECT id, $2, $3, $4, FALSE, NOW() FROM users WHERE role = $1 AND status = 'active'`,
    [role, category, title, body],
  );
}

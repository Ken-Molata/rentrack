// Notification reads for screens S and Z and the vendor dashboard. Server only.
import { q, q1 } from "./db";
import { notificationHref, notificationTone, type NotifTab } from "./notif-links";
import type { Role } from "./rbac";
import type { NotifItem } from "@/components/NotificationList";

export async function notificationsFor(userId: number, role: Role, tab: NotifTab | null, limit = 200): Promise<NotifItem[]> {
  const unreadOnly = tab?.k === "unread";
  const cats = tab?.cats ?? null;
  const rows = await q<{ id: number; category: string; title: string; body: string; is_read: boolean; created_at: string }>(
    `SELECT id, category, title, body, is_read, created_at FROM notifications
      WHERE user_id = $1 AND ($2::boolean IS FALSE OR NOT is_read) AND ($3::text[] IS NULL OR category = ANY($3))
      ORDER BY created_at DESC, id DESC LIMIT $4`, [userId, unreadOnly, cats, limit]);
  return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, is_read: r.is_read, created_at: r.created_at,
    href: notificationHref(role, r), ...notificationTone(r) }));
}

export async function unreadCount(userId: number) {
  return (await q1<{ n: number }>("SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT is_read", [userId]))?.n ?? 0;
}

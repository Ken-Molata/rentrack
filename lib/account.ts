import { q } from "./db";
import { ABSOLUTE_HOURS } from "./session";
import { setting } from "./settings";
import { deviceName } from "./devices";
import type { SessionRow } from "@/components/account/Sessions";

export async function activeSessions(userId: number, currentId: string): Promise<SessionRow[]> {
  const rows = await q<{ id: string; user_agent: string | null; ip_address: string | null; last_seen_at: string }>(
    `SELECT id, user_agent, ip_address, last_seen_at FROM sessions
      WHERE user_id = $1 AND revoked_at IS NULL
        AND last_seen_at > NOW() - make_interval(mins => $3)
        AND created_at > NOW() - make_interval(hours => $4)
      ORDER BY (id = $2) DESC, last_seen_at DESC`,
    [userId, currentId, await setting("idle_timeout_minutes"), ABSOLUTE_HOURS],
  );
  return rows.map((r) => ({ ref: r.id.slice(0, 16), device: deviceName(r.user_agent), ip: r.ip_address ?? "—", lastSeen: r.last_seen_at, current: r.id === currentId }));
}

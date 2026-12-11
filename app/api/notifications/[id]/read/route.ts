// POST /api/notifications/[id]/read: opening a notification marks it read. Only the reader's own (403 otherwise).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

const ALL_ROLES = ["system_admin", "property_manager", "leasing_officer", "finance_officer", "compliance_officer", "vendor", "applicant", "owner", "auditor", "facilities", "front_desk"] as const;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: [...ALL_ROLES] });
  if (g.error) return g.error;
  const id = Number((await ctx.params).id);
  const n = Number.isInteger(id) ? (await pool.query<{ user_id: number; is_read: boolean }>("SELECT user_id, is_read FROM notifications WHERE id = $1", [id])).rows[0] : undefined;
  if (!n) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
  if (n.user_id !== g.user.userId) {
    await audit({ actorId: g.user.userId, action: "ACCESS_DENIED", entity: `notification ${id}`, ip: await clientIp(), result: "denied" });
    return NextResponse.json({ error: "You can only open your own notifications." }, { status: 403 });
  }
  if (!n.is_read) {
    await pool.query("UPDATE notifications SET is_read = TRUE WHERE id = $1", [id]);
    await audit({ actorId: g.user.userId, action: "NOTIFICATION_READ", entity: `notification ${id}`, ip: await clientIp() });
  }
  return NextResponse.json({ ok: true });
}

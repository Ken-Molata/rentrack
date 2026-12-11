// POST /api/notifications/read-all: "Mark all read" for the signed-in user's own notifications.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

const ALL_ROLES = ["system_admin", "property_manager", "leasing_officer", "finance_officer", "compliance_officer", "vendor", "applicant", "owner", "auditor", "facilities", "front_desk"] as const;

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: [...ALL_ROLES] });
  if (g.error) return g.error;
  const r = await pool.query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read", [g.user.userId]);
  await audit({ actorId: g.user.userId, action: "NOTIFICATIONS_READ", entity: `user:${g.user.userId}`, ip: await clientIp(), after: { count: r.rowCount } });
  return NextResponse.json({ ok: true });
}

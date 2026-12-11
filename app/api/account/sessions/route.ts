// POST /api/account/sessions: log out one other session, or all other sessions (screen U, 03 2.4 step 3).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp, revokeAllForUser } from "@/lib/session";

const ROLES = ["system_admin", "property_manager", "leasing_officer", "finance_officer", "compliance_officer", "vendor", "owner", "auditor", "facilities", "front_desk"] as const;

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: [...ROLES] });
  if (g.error) return g.error;
  const body = (await req.json().catch(() => ({}))) as { ref?: string; allOthers?: boolean };
  let n = 0;
  if (body.allOthers) n = await revokeAllForUser(g.user.userId, "logout other sessions", g.user.sessionId);
  else if (body.ref) {
    // ref is the first 16 characters of the session id hash; only the user's own sessions match.
    const r = await pool.query(
      `UPDATE sessions SET revoked_at = NOW(), revoked_reason = 'logged out from profile'
        WHERE user_id = $1 AND left(id, 16) = $2 AND id <> $3 AND revoked_at IS NULL`,
      [g.user.userId, body.ref, g.user.sessionId],
    );
    n = r.rowCount ?? 0;
  }
  await audit({ actorId: g.user.userId, action: "SESSIONS_REVOKED", entity: g.user.email, ip: await clientIp(), after: { count: n } });
  return NextResponse.json({ ok: true, count: n });
}

// POST /api/auth/logout (03 2.6, 2.5 step 3).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { checkOrigin } from "@/lib/guard";
import { clearCookie, clientIp, readSession, revokeAllForUser, revokeSession } from "@/lib/session";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const body = (await req.json().catch(() => ({}))) as { all?: boolean; reason?: string };
  const { user } = await readSession();
  if (user) {
    const idle = body.reason === "idle";
    await revokeSession(user.sessionId, idle ? "idle timeout" : "logout");
    const others = body.all ? await revokeAllForUser(user.userId, "logout all devices") : 0;
    await audit({
      actorId: user.userId, action: idle ? "SESSION_EXPIRED" : "LOGOUT", entity: user.email, ip: await clientIp(),
      after: body.all ? { all_devices: true, other_sessions: others } : undefined,
    });
  }
  await clearCookie();
  return NextResponse.json({ ok: true });
}

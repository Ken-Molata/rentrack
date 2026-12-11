import { forbidden, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { audit } from "./audit";
import { bump } from "./counters";
import { q1 } from "./db";
import { notifyRole } from "./notify";
import { canOpen, ROLE_LABEL, type Role } from "./rbac";
import { clientIp, readSession, touch, type SessionUser } from "./session";
import { mustAcknowledge } from "./violations";

/** API paths a vendor can use before acknowledging a final warning. */
const ACK_FREE = ["/api/standing", "/api/auth", "/portal/standing"];

const ACCESS_DENIED_ALERT_AT = 5; // per user per day (03 10.9)

/** Logs a 403: audit ACCESS_DENIED, access_denied counter, and a security alert at 5 in one day. */
export async function logAccessDenied(user: SessionUser, path: string) {
  const subject = user.vendorId ?? user.email;
  await audit({ actorId: user.userId, action: "ACCESS_DENIED", entity: path, ip: await clientIp(), result: "denied" });
  await bump("access_denied", subject, path);
  const today = await q1<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM system_counters
      WHERE counter = 'access_denied' AND subject = $1 AND created_at >= date_trunc('day', NOW())`,
    [subject],
  );
  if (today?.n === ACCESS_DENIED_ALERT_AT) {
    await notifyRole("system_admin", "security", "Repeated access denied",
      `${subject} was refused access ${ACCESS_DENIED_ALERT_AT} times today. Last page: ${path}.`);
  }
}

/** Server-side RBAC for a page. Sends anonymous users to /login (keeping the page), refuses other roles with 403. */
export async function requirePage(path: string, roles?: Role[]): Promise<SessionUser> {
  const { user, expired } = await readSession();
  if (!user) {
    const h = await headers();
    const full = h.get("x-full-path") || path;
    redirect(`/login?next=${encodeURIComponent(full)}${expired ? "&expired=1" : ""}`);
  }
  const ok = roles ? roles.includes(user.role) : canOpen(user.role, path);
  if (!ok) {
    await logAccessDenied(user, path);
    forbidden();
  }
  // 10.4 step 3: a vendor with an unacknowledged final warning can only open My Standing until they acknowledge.
  if (user.role === "vendor" && user.vendorId && path !== "/portal/standing" && await mustAcknowledge(user.vendorId)) {
    redirect("/portal/standing");
  }
  await touch(user.sessionId);
  return user;
}

export type ApiResult = { user: SessionUser; error?: undefined } | { user?: undefined; error: NextResponse };

/** Server-side RBAC and CSRF check for an API route. */
export async function requireApi(req: Request, opts: { roles?: Role[]; path?: string } = {}): Promise<ApiResult> {
  const csrf = checkOrigin(req);
  if (csrf) return { error: csrf };
  const { user } = await readSession();
  if (!user) return { error: NextResponse.json({ error: "Session expired. Log in again to continue." }, { status: 401 }) };
  const path = opts.path ?? new URL(req.url).pathname;
  const ok = opts.roles ? opts.roles.includes(user.role) : canOpen(user.role, path);
  if (!ok) {
    await logAccessDenied(user, path);
    return { error: deniedJson(user.role, path) };
  }
  if (user.role === "vendor" && user.vendorId && !ACK_FREE.some((p) => path.startsWith(p)) && await mustAcknowledge(user.vendorId)) {
    return { error: NextResponse.json({ title: "Acknowledge first", error: "Press I acknowledge on your final warning first." }, { status: 403 }) };
  }
  await touch(user.sessionId);
  return { user };
}

export function deniedJson(role: Role, page: string) {
  return NextResponse.json(
    { error: `You don't have access. Your role (${ROLE_LABEL[role]}) can't open ${page}. The attempt was logged.` },
    { status: 403 },
  );
}

/** CSRF: state-changing requests must come from our own origin (decision recorded in docs/DECISIONS.md). */
export function checkOrigin(req: Request): NextResponse | null {
  if (req.method === "GET" || req.method === "HEAD") return null;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json({ error: "Your session couldn't be confirmed. Reload the page and try again." }, { status: 403 });
  }
  return null;
}

// Server errors (500): counted and logged with the reference ID shown to the user (03 9.5, 10.9).
import { audit } from "./audit";
import { bump } from "./counters";
import { q1 } from "./db";
import { notifyRole } from "./notify";
import { refId } from "./ref-id";

const ALERT_ABOVE_PER_HOUR = 10;

export async function logServerError(err: unknown, path: string) {
  try {
    const ref = refId((err as { digest?: string })?.digest);
    await bump("server_error", path, ref);
    await audit({ actorId: null, action: "SERVER_ERROR", entity: path, result: "failed", after: { ref } });
    const r = await q1<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM system_counters WHERE counter = 'server_error' AND created_at > NOW() - INTERVAL '1 hour'",
    );
    if (r?.n === ALERT_ABOVE_PER_HOUR + 1) {
      await notifyRole("system_admin", "security", "Server errors", `More than ${ALERT_ABOVE_PER_HOUR} server errors in the last hour.`);
    }
  } catch {
    // never let error logging throw
  }
}

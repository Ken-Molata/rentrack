// Session cleanup (03 2.5, 9.2): ends sessions idle past the timeout or older than 8 hours.
import { audit } from "../lib/audit";
import { pool } from "../lib/db";
import { ABSOLUTE_HOURS_JOB } from "./constants";
import { setting } from "../lib/settings";

export async function runSessionCleanup() {
  const idle = await setting("idle_timeout_minutes");
  const r = await pool.query(
    `UPDATE sessions SET revoked_at = NOW(),
            revoked_reason = CASE WHEN created_at < NOW() - make_interval(hours => $2) THEN 'absolute timeout' ELSE 'idle timeout' END
      WHERE revoked_at IS NULL
        AND (last_seen_at < NOW() - make_interval(mins => $1) OR created_at < NOW() - make_interval(hours => $2))`,
    [idle, ABSOLUTE_HOURS_JOB],
  );
  const n = r.rowCount ?? 0;
  // Logged only when something changed, so the every-minute run does not flood the audit log.
  // Files uploaded on the public form but never submitted are removed after a day (they belong to no one).
  const f = await pool.query("DELETE FROM stored_files WHERE NOT claimed AND created_at < NOW() - interval '1 day'");
  const files = f.rowCount ?? 0;
  if (n > 0 || files > 0) await audit({ actorId: null, action: "JOB_SESSION_CLEANUP", entity: "sessions", after: { ended: n, unclaimed_files: files } });
  return n;
}

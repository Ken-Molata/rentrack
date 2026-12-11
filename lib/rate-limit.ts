// Per-IP limit for public endpoints that have no session (apply form checks and uploads). In memory, per process.
const buckets = new Map<string, { start: number; n: number }>();

/** True when this IP may make another request of this kind. */
export function allow(kind: string, ip: string, limit: number, windowMs: number): boolean {
  const k = `${kind}:${ip}`, now = Date.now(), b = buckets.get(k);
  if (!b || now - b.start > windowMs) { buckets.set(k, { start: now, n: 1 }); return true; }
  b.n++;
  if (buckets.size > 10_000) for (const [key, v] of buckets) if (now - v.start > windowMs) buckets.delete(key);
  return b.n <= limit;
}

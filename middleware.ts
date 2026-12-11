import { NextResponse, type NextRequest } from "next/server";

// 03 2.7 step 2: more than 100 requests per minute per user -> HTTP 429. In-memory window per session.
// Anonymous pages are covered by the login lockout and the reset-request limit instead.
// Link prefetches and in-app page fetches (Next.js RSC requests, `_rsc`) are not user actions and are not counted;
// full page loads and every /api call are.
const LIMIT = 100;
const WINDOW_MS = 60_000;
const hits = new Map<string, { start: number; n: number }>();

export function middleware(req: NextRequest) {
  const key = req.cookies.get("rt_session")?.value;
  const prefetch = req.headers.get("next-router-prefetch") || req.headers.get("purpose") === "prefetch"
    || req.headers.get("rsc") === "1" || req.nextUrl.searchParams.has("_rsc");
  const now = Date.now();
  const h = key && !prefetch ? hits.get(key) : undefined;
  if (!key || prefetch) { /* not counted */ }
  else if (!h || now - h.start > WINDOW_MS) hits.set(key, { start: now, n: 1 });
  else if (++h.n > LIMIT) {
    const retry = Math.ceil((h.start + WINDOW_MS - now) / 1000);
    if (req.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Slow down a little. Too many requests. Try again in 30 seconds.", retryAfter: retry },
        { status: 429, headers: { "Retry-After": String(retry) } },
      );
    }
    const url = req.nextUrl.clone();
    url.pathname = "/too-many-requests";
    url.search = `?retry=${retry}`;
    return NextResponse.rewrite(url, { status: 429 });
  }
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);

  const reqHeaders = new Headers(req.headers);
  reqHeaders.set("x-pathname", req.nextUrl.pathname);
  reqHeaders.set("x-full-path", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers: reqHeaders } });
}

export const config = { matcher: ["/((?!_next/|favicon.ico).*)"] };

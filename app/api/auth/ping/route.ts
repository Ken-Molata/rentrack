// POST /api/auth/ping: the browser reports activity ("Stay signed in", 03 2.5 step 2).
import { NextResponse } from "next/server";
import { checkOrigin } from "@/lib/guard";
import { readSession, touch } from "@/lib/session";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const { user } = await readSession();
  if (!user) return NextResponse.json({ error: "Session expired. Log in again to continue." }, { status: 401 });
  await touch(user.sessionId);
  return NextResponse.json({ ok: true });
}

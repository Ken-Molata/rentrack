// POST /api/apply/check: live registry check for the public application form (03 10.11 steps 1 to 5).
// Answers only "registered" or "can't continue" per field; never vendor IDs and never the word banned.
import { NextResponse } from "next/server";
import { checkOrigin } from "@/lib/guard";
import { allow } from "@/lib/rate-limit";
import { registryHits } from "@/lib/registry";
import { clientIp } from "@/lib/session";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  if (!allow("apply-check", await clientIp(), 300, 10 * 60_000)) {
    return NextResponse.json({ error: "Slow down a little. Too many requests. Try again in 30 seconds." }, { status: 429 });
  }
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (k: string) => (typeof b[k] === "string" ? (b[k] as string).slice(0, 120) : "");
  return NextResponse.json(await registryHits({ email: s("email"), tin: s("tin"), idno: s("idno"), regno: s("regno"), biz: s("biz") }));
}

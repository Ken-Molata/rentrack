// POST /api/account/profile: staff edit their own name and phone (screen U). Email and role are not editable here.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool, q1 } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { profileSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/account" });
  if (g.error) return g.error;
  const parsed = profileSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return NextResponse.json({ error: i.message, field: String(i.path[0] ?? "") }, { status: 400 });
  }
  const before = await q1("SELECT full_name, mobile FROM users WHERE id = $1", [g.user.userId]);
  const mobile = parsed.data.mobile?.trim() || null;
  await pool.query("UPDATE users SET full_name = $2, mobile = $3 WHERE id = $1", [g.user.userId, parsed.data.fullName.trim(), mobile]);
  await audit({ actorId: g.user.userId, action: "PROFILE_UPDATED", entity: g.user.email, ip: await clientIp(), before, after: { full_name: parsed.data.fullName.trim(), mobile } });
  return NextResponse.json({ ok: true });
}

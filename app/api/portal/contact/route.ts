// POST /api/portal/contact: a vendor edits their own contact details (screen AA, 03 7.5).
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { pool, q1 } from "@/lib/db";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { contactSchema, normalizeMobile } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { roles: ["vendor"] });
  if (g.error) return g.error;
  // 10.5 step 4: a suspended vendor can view the ledger, pay and upload a permit; everything else is disabled.
  const st = g.user.vendorId ? await q1<{ standing: string }>("SELECT standing FROM vendors WHERE id = $1", [g.user.vendorId]) : null;
  if (st?.standing === "suspended") {
    await audit({ actorId: g.user.userId, action: "CONTACT_UPDATE_REFUSED", entity: g.user.vendorId!, ip: await clientIp(), result: "blocked", after: { reason: "suspended" } });
    return NextResponse.json({ title: "Not available", error: "Your account is suspended. Contact the property office." }, { status: 403 });
  }
  const parsed = contactSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return NextResponse.json({ error: i.message, field: String(i.path[0] ?? "") }, { status: 400 });
  }
  const before = await q1("SELECT full_name, mobile, email_reminders FROM users WHERE id = $1", [g.user.userId]);
  const after = { full_name: parsed.data.contactPerson.trim(), mobile: normalizeMobile(parsed.data.mobile), email_reminders: parsed.data.emailReminders };
  await pool.query("UPDATE users SET full_name = $2, mobile = $3, email_reminders = $4 WHERE id = $1",
    [g.user.userId, after.full_name, after.mobile, after.email_reminders]);
  await audit({ actorId: g.user.userId, action: "CONTACT_UPDATED", entity: g.user.vendorId ?? g.user.email, ip: await clientIp(), before, after });
  return NextResponse.json({ ok: true });
}

// POST /api/settings: save the Violations & Verification tab (screen AN, 03 10 intro). System Administrator.
// Saving asks for the password again; every change is audited with the old and new values.
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { checkPassword } from "@/lib/auth";
import { q1, tx } from "@/lib/db";
import { parseBody } from "@/lib/api";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { ALL_SETTING_FIELDS, settingsErrors, TAB_FIELDS, VIOLATION_KEYS } from "@/lib/settings-rules";

const Body = z.object({ values: z.record(z.string(), z.string().max(10)), password: z.string().max(200).default("") });

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/settings" });
  if (g.error) return g.error;
  const b = await parseBody(req, Body);
  if (b.error) return b.error;
  const ip = await clientIp();
  // The tab being saved: Violations & Verification (screen AN) or a screen T tab with stored numbers.
  const list = Object.values(TAB_FIELDS).find((l) => l.some((f) => f.key in b.data.values)) ?? VIOLATION_KEYS;
  void ALL_SETTING_FIELDS;
  const fields = settingsErrors(b.data.values, list);
  if (Object.keys(fields).length) {
    const n = Object.keys(fields).length;
    return NextResponse.json({ title: `Please fix ${n} ${n === 1 ? "field" : "fields"}`, error: "Your changes weren't saved.", fields }, { status: 422 });
  }
  const row = await q1<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [g.user.userId]);
  if (!(await checkPassword(b.data.password, row?.password_hash ?? null))) {
    await audit({ actorId: g.user.userId, action: "SETTINGS_UPDATED", entity: "settings", ip, result: "denied", after: { reason: "wrong password" } });
    return NextResponse.json({ title: "Not saved", error: "Password is incorrect.", fields: { password: "Password is incorrect." } }, { status: 422 });
  }
  const changed = await tx(async (c) => {
    const before: Record<string, string> = {}, after: Record<string, string> = {};
    for (const f of list) {
      const next = String(Number(b.data.values[f.key]));
      const cur = (await c.query<{ value: string }>("SELECT value FROM settings WHERE key = $1 FOR UPDATE", [f.key])).rows[0]?.value;
      if (cur === next) continue;
      await c.query("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [f.key, next]);
      before[f.key] = cur; after[f.key] = next;
    }
    if (Object.keys(after).length) await audit({ actorId: g.user.userId, action: "SETTINGS_UPDATED", entity: "settings", ip, before, after }, c);
    return Object.keys(after).length;
  });
  return NextResponse.json({ changed });
}

// POST /api/apply: submit an application (03 5.6 step 11). Every rule runs again here (5.13 step 5, 10.11 step 6).
// Anyone may apply. A logged-in applicant applies again with the same login (5.15 step 8); staff may enter a
// walk-in applicant, who gets their own login.
import { NextResponse } from "next/server";
import { actionErrorJson } from "@/lib/api";
import { submitApplication, latestApplicationOf } from "@/lib/applications";
import type { ApplyForm } from "@/lib/apply-rules";
import { checkOrigin } from "@/lib/guard";
import { allow } from "@/lib/rate-limit";
import { clientIp, createSession, readSession } from "@/lib/session";

const STR = ["email", "email2", "mobile", "pw", "pw2", "name", "bday", "addr", "idtype", "idno", "biz", "btype", "reg", "regno", "tin", "unit", "ptype", "pno", "pexp"] as const;

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  const ip = await clientIp();
  if (!allow("apply-submit", ip, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "Slow down a little. Too many requests. Try again in 30 seconds." }, { status: 429 });
  }
  const b = (await req.json().catch(() => ({}))) as { form?: Record<string, unknown>; files?: Record<string, unknown> };
  const raw = b.form ?? {};
  const form = Object.fromEntries(STR.map((k) => [k, typeof raw[k] === "string" ? (raw[k] as string).slice(0, 200) : ""])) as unknown as ApplyForm;
  form.rep = raw.rep === true;
  form.consent = raw.consent === true;
  if (!["food", "retail", "services"].includes(form.btype)) form.btype = "food";
  if (!["DTI", "SEC", "CDA"].includes(form.reg)) form.reg = "DTI";
  if (!["new", "renewal", "special", "amended", "later"].includes(form.ptype)) form.ptype = "new";
  if (!["PhilSys National ID", "Passport", "Driver's license", "UMID", "PRC ID"].includes(form.idtype)) form.idtype = "PhilSys National ID";
  const files = Object.fromEntries(Object.entries(b.files ?? {}).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, (v as string).slice(0, 80)]));

  const { user } = await readSession();
  let existing: number | null = null;
  if (user?.role === "applicant") {
    const last = await latestApplicationOf(user.userId);
    if (last && ["pending_verification", "more_info_needed", "blocked"].includes(last.status)) {
      return NextResponse.json({ error: "You already have an application in review." }, { status: 409 });
    }
    existing = user.userId;
  } else if (user && user.role === "vendor") {
    return NextResponse.json({ error: "You're already a registered vendor." }, { status: 409 });
  }
  try {
    const r = await submitApplication({ form, files }, { userId: user?.userId ?? null, ip }, existing);
    // A new applicant is logged in so "Track my application" works. Staff entering a walk-in stay logged in as staff.
    if (!user) await createSession(r.userId, false);
    return NextResponse.json({ id: r.id });
  } catch (e) {
    return actionErrorJson(e);
  }
}

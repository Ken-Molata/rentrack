// Small helpers shared by the JSON API routes.
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { LeaseError } from "./leases";

export type Parsed<T> = { data: T; error?: undefined } | { data?: undefined; error: NextResponse };

/** Parse a JSON body; on failure return every field error, so the form can say "Please fix N fields". */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<Parsed<T>> {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (parsed.success) return { data: parsed.data };
  const fields: Record<string, string> = {};
  for (const i of parsed.error.issues) {
    const k = String(i.path[0] ?? "form");
    if (!fields[k]) fields[k] = i.message;
  }
  return { error: NextResponse.json({ error: "validation", fields }, { status: 400 }) };
}

export function leaseErrorJson(e: unknown) {
  if (e instanceof LeaseError) {
    return NextResponse.json({ error: e.message, title: e.title, ...(e.field ? { fields: { [e.field]: e.message } } : {}) }, { status: e.status });
  }
  throw e;
}

/** JSON for an action error: the message, and per-field messages when the error carries them. */
export function actionErrorJson(e: unknown) {
  if (e instanceof LeaseError) {
    const fields = (e as LeaseError & { fields?: Record<string, string> }).fields ?? (e.field ? { [e.field]: e.message } : undefined);
    return NextResponse.json({ error: e.message, title: e.title, ...(fields ? { fields } : {}) }, { status: e.status });
  }
  throw e;
}

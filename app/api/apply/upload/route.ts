// POST /api/apply/upload: one document for the application form or a re-upload (03 5.6 step 9, 5.13 step 4).
// Checked at once: PDF, PNG or JPEG by real content, 5 MB or less. Stored privately under a random name.
import { NextResponse } from "next/server";
import { checkOrigin } from "@/lib/guard";
import { storeUpload } from "@/lib/files";
import { allow } from "@/lib/rate-limit";
import { clientIp, readSession } from "@/lib/session";

export async function POST(req: Request) {
  const csrf = checkOrigin(req);
  if (csrf) return csrf;
  if (!allow("apply-upload", await clientIp(), 60, 10 * 60_000)) {
    return NextResponse.json({ error: "Slow down a little. Too many requests. Try again in 30 seconds." }, { status: 429 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  const { user } = await readSession();
  const r = await storeUpload(file, user?.userId ?? null);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
  return NextResponse.json(r);
}

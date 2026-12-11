// POST /api/billing/generate {period, vendorIds}: posts base rent charges (03 4.2 steps 5 to 7). Idempotent.
import { NextResponse } from "next/server";
import { parseBody } from "@/lib/api";
import { generateInvoices } from "@/lib/billing";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";
import { generateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const g = await requireApi(req, { path: "/admin/billing/generate" });
  if (g.error) return g.error;
  const p = await parseBody(req, generateSchema);
  if (p.error) return p.error;
  return NextResponse.json({ ok: true, ...(await generateInvoices({ userId: g.user.userId, ip: await clientIp() }, p.data.period, p.data.vendorIds)) });
}

// GET /api/billing/preview?period=2026-12: review list for Generate Invoices (03 4.2 step 3).
import { NextResponse } from "next/server";
import { invoicePreview } from "@/lib/billing";
import { requireApi } from "@/lib/guard";

export async function GET(req: Request) {
  const g = await requireApi(req, { path: "/admin/billing/generate" });
  if (g.error) return g.error;
  const period = new URL(req.url).searchParams.get("period") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return NextResponse.json({ error: "Choose a billing period." }, { status: 400 });
  return NextResponse.json(await invoicePreview(period));
}

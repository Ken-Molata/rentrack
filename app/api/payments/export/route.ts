// GET /api/payments/export?from=&to=&q=: the Payments list as CSV (screen Q, Export). Admin and Finance.
import { csvResponse } from "@/lib/csv";
import { requireApi } from "@/lib/guard";
import { paymentRows } from "@/lib/payments-list";

export async function GET(req: Request) {
  const g = await requireApi(req, { path: "/admin/payments" });
  if (g.error) return g.error;
  const sp = new URL(req.url).searchParams;
  const rows = await paymentRows({ q: sp.get("q") ?? "", from: sp.get("from"), to: sp.get("to") });
  return csvResponse("payments.csv", ["Date", "Vendor ID", "Vendor", "Reference", "Kind", "Amount", "Recorded by", "Reason"],
    rows.map((r) => [r.paid_on, r.vendor_id, r.business_name, r.reference, r.kind, Number(r.amount).toFixed(2), r.recorded_by_name, r.reason]));
}

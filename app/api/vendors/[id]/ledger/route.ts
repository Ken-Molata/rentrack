// GET /api/vendors/:id/ledger: charges, payments and balance of one vendor.
// Vendors may read only their own ledger (03 1.3 rule 2); staff need a ledger role.
import { NextResponse } from "next/server";
import { q, q1 } from "@/lib/db";
import { deniedJson, logAccessDenied, requireApi } from "@/lib/guard";

const STAFF = ["system_admin", "finance_officer", "property_manager"] as const;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const path = `/api/vendors/${id}/ledger`;
  const g = await requireApi(req, { roles: [...STAFF, "vendor"], path });
  if (g.error) return g.error;
  if (g.user.role === "vendor" && g.user.vendorId !== id) {
    await logAccessDenied(g.user, path);
    return deniedJson(g.user.role, "another vendor's ledger");
  }
  const vendor = await q1("SELECT id, business_name FROM vendors WHERE id = $1", [id]);
  if (!vendor) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  const charges = await q("SELECT * FROM charges WHERE vendor_id = $1 ORDER BY due_date, id", [id]);
  const payments = await q("SELECT * FROM payments WHERE vendor_id = $1 ORDER BY paid_on, id", [id]);
  const bal = await q1<{ balance: string }>(
    `SELECT (COALESCE((SELECT SUM(amount) FROM charges WHERE vendor_id = $1), 0)
           - COALESCE((SELECT SUM(amount) FROM payments WHERE vendor_id = $1), 0))::numeric(12,2) AS balance`, [id]);
  return NextResponse.json({ vendor, charges, payments, balance: bal?.balance });
}

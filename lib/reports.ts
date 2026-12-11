// Reports (screen R, lean): five tabular reports, each exportable as CSV (10 exports per hour, logged).
import { q, q1 } from "./db";
import { vendorList } from "./vendors-admin";

export const REPORT_TABS = [
  { key: "occupancy", label: "Occupancy" },
  { key: "compliance", label: "Compliance" },
  { key: "balances", label: "Outstanding balances" },
  { key: "transactions", label: "Transactions" },
  { key: "expiries", label: "Lease expiries" },
] as const;
export type ReportKey = (typeof REPORT_TABS)[number]["key"];
export const isReport = (k: string): k is ReportKey => REPORT_TABS.some((t) => t.key === k);
export const EXPORTS_PER_HOUR = 10;

type Cell = string | number | null;
export async function report(key: ReportKey): Promise<{ header: string[]; rows: Cell[][] }> {
  switch (key) {
    case "occupancy": {
      const r = await q<{ code: string; floor: string; unit_type: string; status: string; vendor: string | null; base_rent: string }>(
        `SELECT u.code, u.floor::text, u.unit_type, u.status, l.vendor_id AS vendor, u.base_rent::text FROM units u
         LEFT JOIN leases l ON l.unit_code = u.code AND l.status = 'active' ORDER BY u.code`);
      return { header: ["Unit", "Floor", "Type", "Status", "Vendor", "Base rent"], rows: r.map((x) => [x.code, x.floor, x.unit_type, x.status, x.vendor, x.base_rent]) };
    }
    case "compliance": {
      const r = await q<{ vendor_id: string; name: string; permit_type: string; permit_no: string | null; status: string; expires_on: string | null }>(
        `SELECT p.vendor_id, v.business_name AS name, p.permit_type, p.permit_no, p.status, p.expires_on::text FROM permits p
         JOIN vendors v ON v.id = p.vendor_id ORDER BY p.vendor_id, p.permit_type`);
      return { header: ["Vendor", "Business", "Permit", "Permit no.", "Status", "Expires"], rows: r.map((x) => [x.vendor_id, x.name, x.permit_type, x.permit_no, x.status, x.expires_on]) };
    }
    case "balances": {
      const v = (await vendorList()).filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance);
      return { header: ["Vendor", "Business", "Unit", "Balance", "Account"], rows: v.map((x) => [x.id, x.name, x.unit, x.balance.toFixed(2), x.account]) };
    }
    case "transactions": {
      const r = await q<{ d: string; vendor_id: string; kind: string; ref: string; amount: string }>(
        `SELECT * FROM (
           SELECT posted_at::date::text AS d, vendor_id, 'Charge: ' || charge_type AS kind, period AS ref, amount::text FROM charges
           UNION ALL
           SELECT paid_on::text, vendor_id, 'Payment: ' || kind, reference, (-amount)::text FROM payments) t
         ORDER BY d DESC LIMIT 500`);
      return { header: ["Date", "Vendor", "Type", "Reference", "Amount"], rows: r.map((x) => [x.d, x.vendor_id, x.kind, x.ref, x.amount]) };
    }
    case "expiries": {
      const r = await q<{ vendor_id: string; unit_code: string; start_date: string; end_date: string; status: string }>(
        `SELECT vendor_id, unit_code, start_date::text, end_date::text, status FROM leases WHERE status = 'active' ORDER BY end_date`);
      return { header: ["Vendor", "Unit", "Start", "End", "Status"], rows: r.map((x) => [x.vendor_id, x.unit_code, x.start_date, x.end_date, x.status]) };
    }
  }
}

export async function exportsLastHour(userId: number) {
  return Number((await q1<{ n: string }>(
    `SELECT COUNT(*) AS n FROM audit_log WHERE actor_id = $1 AND action = 'REPORT_EXPORTED' AND created_at > NOW() - INTERVAL '1 hour'`, [userId]))!.n);
}

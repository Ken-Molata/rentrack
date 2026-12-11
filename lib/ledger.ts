// Ledger reads (06: balance = sum of charges minus sum of payments; reversals are negative payments).
import type { PoolClient } from "pg";
import { pool } from "./db";

export async function vendorBalance(vendorId: string, c?: PoolClient): Promise<{ balance: string; overdue: string; oldestDue: string | null }> {
  const r = await (c ?? pool).query<{ balance: string; overdue: string; oldest: string | null }>(
    `SELECT ((SELECT COALESCE(SUM(amount), 0) FROM charges WHERE vendor_id = $1)
           - (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE vendor_id = $1))::numeric(12,2) AS balance,
            (SELECT COALESCE(SUM(unpaid), 0) FROM v_overdue WHERE vendor_id = $1)::numeric(12,2) AS overdue,
            (SELECT MIN(due_date) FROM v_overdue WHERE vendor_id = $1) AS oldest`, [vendorId]);
  return { balance: r.rows[0].balance, overdue: r.rows[0].overdue, oldestDue: r.rows[0].oldest };
}

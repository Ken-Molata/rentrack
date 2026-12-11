// Units and their live state (03 3.3, 5.16). Nothing here stores a count of days: states are computed
// from lease end dates and reservation hold times at read time, in Asia/Manila.
import { q, q1 } from "./db";
import { todayISO } from "./time";

/** Lease statuses that hold a unit. */
export const LIVE_LEASE = "('active','conditional','ending')";
/** Reservation statuses that hold a unit. */
export const LIVE_RESERVATION = "('holding','proof_in_review','confirmed')";

export type UnitRow = {
  code: string; floor: number; size_m2: string; base_rent: string; unit_type: string; location: string | null;
  status: "available" | "occupied" | "reserved" | "archived"; utilities: string[];
  lease_id: number | null; lease_start: string | null; lease_end: string | null; lease_status: string | null; lease_rent: string | null;
  vendor_id: string | null; business_name: string | null; permit_expired: boolean;
  res_status: string | null; hold_until: string | null; res_vendor: string | null; end_reason: string | null;
};

const UNIT_SELECT = `
  SELECT u.code, u.floor, u.size_m2, u.base_rent, u.unit_type, u.location, u.status, u.utilities,
         l.id AS lease_id, l.start_date AS lease_start, l.end_date AS lease_end, l.status AS lease_status, l.monthly_rent AS lease_rent, l.end_reason,
         v.id AS vendor_id, v.business_name,
         COALESCE(v.id IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM v_permit_status p WHERE p.vendor_id = v.id AND p.live_status IN ('approved','expiring'))
           AND EXISTS (SELECT 1 FROM v_permit_status p WHERE p.vendor_id = v.id AND p.live_status = 'expired'), FALSE) AS permit_expired,
         r.status AS res_status, r.hold_until, r.vendor_id AS res_vendor
    FROM units u
    LEFT JOIN LATERAL (SELECT * FROM leases WHERE unit_code = u.code AND status IN ${LIVE_LEASE}
                       ORDER BY start_date LIMIT 1) l ON TRUE
    LEFT JOIN vendors v ON v.id = l.vendor_id
    LEFT JOIN LATERAL (SELECT * FROM reservations WHERE unit_code = u.code AND status IN ${LIVE_RESERVATION} AND closed_at IS NULL
                       ORDER BY created_at DESC LIMIT 1) r ON TRUE`;

export async function allUnits(includeArchived = false): Promise<UnitRow[]> {
  return q<UnitRow>(`${UNIT_SELECT} ${includeArchived ? "" : "WHERE u.status <> 'archived'"} ORDER BY u.floor, u.code`);
}

export async function oneUnit(code: string): Promise<UnitRow | null> {
  return q1<UnitRow>(`${UNIT_SELECT} WHERE u.code = $1`, [code]);
}

export const TYPE_LABEL: Record<string, string> = { stall: "Stall", kiosk: "Kiosk", shop: "Shop", office: "Office" };
export const UTIL_LABEL: Record<string, string> = { water: "Water", power: "Power", gas: "Gas line" };

export function floorsOf(units: UnitRow[]): number[] {
  return [...new Set(units.map((u) => u.floor))].sort((a, b) => a - b);
}

export { todayISO };

/** Public view of every unit (03 5.16): unit fields only, never the tenant. */
export async function publicUnits() {
  const { publicState } = await import("./public-units");
  const rows = await allUnits(); // archived units are hidden
  return rows.map((u) => {
    const p = {
      code: u.code, floor: u.floor, size: Number(u.size_m2), rent: Number(u.base_rent), type: TYPE_LABEL[u.unit_type] ?? u.unit_type,
      loc: u.location ?? "", utilities: u.utilities, ends: u.lease_end, endsEarly: !!u.end_reason,
      hold: u.res_status ? u.hold_until : null, holdFixed: u.res_status === "proof_in_review" || u.res_status === "confirmed",
      manualOccupied: !u.lease_id && (u.status === "occupied" || u.status === "reserved"),
    };
    return { ...p, state: publicState(p, Date.now()).st };
  });
}

/** Units an applicant can choose (screen AH, 07 M4-7): Available now, not on hold, not rented. */
export async function openUnitCodes(): Promise<string[]> {
  return (await publicUnits()).filter((u) => u.state === "open").map((u) => u.code);
}

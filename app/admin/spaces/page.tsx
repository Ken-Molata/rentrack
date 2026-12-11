// Screen C, Space Allocation (03 3.3, 3.4). Admin, Property Manager, Leasing Officer.
import { AppShell } from "@/components/AppShell";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { canOpen } from "@/lib/rbac";
import { allUnits, floorsOf } from "@/lib/units";
import { SpacesClient, type CardUnit, type VendorOption } from "./SpacesClient";

export const metadata = { title: "RentTrack — Space Allocation" };

export default async function Page({ searchParams }: { searchParams: Promise<{ floor?: string; assign?: string }> }) {
  const user = await requirePage("/admin/spaces");
  const sp = await searchParams;
  const units = await allUnits();
  const resNames = await q<{ id: string; business_name: string }>(
    "SELECT id, business_name FROM vendors WHERE id = ANY($1)", [units.map((u) => u.res_vendor).filter(Boolean)]);
  // Only Verified vendors appear; Banned vendors are excluded (03 3.4 step 3). The server checks again on save.
  const vendors = await q<VendorOption>(
    `SELECT id, business_name AS name FROM vendors
      WHERE identity_status = 'verified' AND standing <> 'banned' ORDER BY business_name`);
  const cards: CardUnit[] = units.map((u) => ({
    code: u.code, floor: u.floor, size: Number(u.size_m2), rent: Number(u.base_rent),
    state: u.status === "available" && !u.lease_id && !u.res_status ? "available" : u.res_status ? "reserved" : "occupied",
    vendorId: u.vendor_id ?? u.res_vendor, vendorName: u.business_name ?? resNames.find((r) => r.id === u.res_vendor)?.business_name ?? null,
    permitExpired: u.permit_expired, confirmedFor: u.res_status === "confirmed" && !u.lease_id,
  }));
  const floors = floorsOf(units);
  const floor = floors.includes(Number(sp.floor)) ? Number(sp.floor) : floors[0] ?? 1;
  return (
    <AppShell user={user} active="/admin/spaces">
      <SpacesClient units={cards} vendors={vendors} floors={floors} initialFloor={floor}
        canAdd={canOpen(user.role, "/admin/spaces/new")} initialAssign={sp.assign ?? null} />
    </AppShell>
  );
}

// Screen L in edit mode (03 3.2 step 2). Admin and Property Manager.
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { UnitForm } from "../../UnitForm";

export const metadata = { title: "RentTrack — Edit Unit" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const code = decodeURIComponent((await params).id);
  const user = await requirePage(`/admin/spaces/${code}/edit`);
  const u = await q1<{ code: string; floor: number; size_m2: string; base_rent: string; unit_type: string; location: string | null; utilities: string[]; status: string }>(
    "SELECT code, floor, size_m2, base_rent, unit_type, location, utilities, status FROM units WHERE code = $1", [code]);
  if (!u || u.status === "archived") notFound();
  const floors = (await q<{ floor: number }>("SELECT DISTINCT floor FROM units ORDER BY floor")).map((r) => r.floor);
  const label = { available: "Available", occupied: "Occupied", reserved: "Reserved" }[u.status] ?? u.status;
  return (
    <AppShell user={user} active="/admin/spaces">
      <UnitForm mode="edit" floors={floors} status={label}
        initial={{ code: u.code, floor: String(u.floor), size: String(Number(u.size_m2)), rent: Number(u.base_rent).toFixed(2), type: u.unit_type, location: u.location ?? "", utilities: u.utilities }} />
    </AppShell>
  );
}

// Screen L, Add Unit (03 3.1). Admin and Property Manager.
import { AppShell } from "@/components/AppShell";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { UnitForm } from "../UnitForm";

export const metadata = { title: "RentTrack — Add Unit" };

export default async function Page() {
  const user = await requirePage("/admin/spaces/new");
  const floors = (await q<{ floor: number }>("SELECT DISTINCT floor FROM units ORDER BY floor")).map((r) => r.floor);
  return (
    <AppShell user={user} active="/admin/spaces">
      <UnitForm mode="new" floors={floors} status="Available"
        initial={{ code: "", floor: String(floors[0] ?? 1), size: "", rent: "", type: "stall", location: "", utilities: ["water", "power"] }} />
    </AppShell>
  );
}

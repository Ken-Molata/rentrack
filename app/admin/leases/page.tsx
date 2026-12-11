// STUB: replaced in milestone M2. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Leases" };

export default async function Page() {
  const user = await requirePage("/admin/leases");
  return (
    <AppShell user={user} active="/admin/leases">
      <Placeholder title="Leases" milestone="M2" />
    </AppShell>
  );
}

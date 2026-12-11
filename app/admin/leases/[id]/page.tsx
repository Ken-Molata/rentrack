// STUB: replaced in milestone M2. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Lease Detail" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/leases/${id}`);
  return (
    <AppShell user={user} active="/admin/leases">
      <Placeholder title="Lease Detail" milestone="M2" />
    </AppShell>
  );
}

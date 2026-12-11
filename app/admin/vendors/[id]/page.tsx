// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Vendor Profile" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/vendors/${id}`);
  return (
    <AppShell user={user} active="/admin/vendors">
      <Placeholder title="Vendor Profile" milestone="M9" />
    </AppShell>
  );
}

// STUB: replaced in milestone M2. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Unit Detail" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/admin/spaces/${id}`);
  return (
    <AppShell user={user} active="/admin/spaces">
      <Placeholder title="Unit Detail" milestone="M2" />
    </AppShell>
  );
}

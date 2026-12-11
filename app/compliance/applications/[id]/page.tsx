// STUB: replaced in milestone M4. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Application Review" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/compliance/applications/${id}`);
  return (
    <AppShell user={user} active="/compliance/applications">
      <Placeholder title="Application Review" milestone="M4" />
    </AppShell>
  );
}

// STUB: replaced in milestone M2. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Add Unit" };

export default async function Page() {
  const user = await requirePage("/admin/spaces/new");
  return (
    <AppShell user={user} active="/admin/spaces">
      <Placeholder title="Add Unit" milestone="M2" />
    </AppShell>
  );
}

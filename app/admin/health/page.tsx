// STUB: replaced in milestone M7. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — System Health" };

export default async function Page() {
  const user = await requirePage("/admin/health");
  return (
    <AppShell user={user} active="/admin/health">
      <Placeholder title="System Health" milestone="M7" />
    </AppShell>
  );
}

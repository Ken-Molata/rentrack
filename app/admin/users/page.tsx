// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Users & Audit" };

export default async function Page() {
  const user = await requirePage("/admin/users");
  return (
    <AppShell user={user} active="/admin/users">
      <Placeholder title="Users & Audit" milestone="M9" />
    </AppShell>
  );
}

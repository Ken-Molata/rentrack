// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Settings" };

export default async function Page() {
  const user = await requirePage("/admin/settings");
  return (
    <AppShell user={user} active="/admin/settings">
      <Placeholder title="Settings" milestone="M9" />
    </AppShell>
  );
}

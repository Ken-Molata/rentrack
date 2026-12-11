// STUB: replaced in milestone M8. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Notifications" };

export default async function Page() {
  const user = await requirePage("/admin/notifications");
  return (
    <AppShell user={user} active="/admin/notifications">
      <Placeholder title="Notifications" milestone="M8" />
    </AppShell>
  );
}

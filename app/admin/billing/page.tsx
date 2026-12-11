// STUB: replaced in milestone M3. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Rent & Dues" };

export default async function Page() {
  const user = await requirePage("/admin/billing");
  return (
    <AppShell user={user} active="/admin/billing">
      <Placeholder title="Rent & Dues" milestone="M3" />
    </AppShell>
  );
}

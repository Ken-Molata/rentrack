// STUB: replaced in milestone M5. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Compliance Review" };

export default async function Page() {
  const user = await requirePage("/admin/compliance");
  return (
    <AppShell user={user} active="/admin/compliance">
      <Placeholder title="Compliance Review" milestone="M5" />
    </AppShell>
  );
}

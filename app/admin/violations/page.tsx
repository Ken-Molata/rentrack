// STUB: replaced in milestone M7. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Violations" };

export default async function Page() {
  const user = await requirePage("/admin/violations");
  return (
    <AppShell user={user} active="/admin/violations">
      <Placeholder title="Violations" milestone="M7" />
    </AppShell>
  );
}

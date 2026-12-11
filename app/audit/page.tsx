// STUB: replaced in milestone M10. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Audit Trail" };

export default async function Page() {
  const user = await requirePage("/audit");
  return (
    <AppShell user={user} active="/audit">
      <Placeholder title="Audit Trail" milestone="M10" />
    </AppShell>
  );
}

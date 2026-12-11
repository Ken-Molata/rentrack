// STUB: replaced in milestone M4. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Application Status" };

export default async function Page() {
  const user = await requirePage("/apply/status");
  return (
    <AppShell user={user} active="/apply/status">
      <Placeholder title="Application Status" milestone="M4" />
    </AppShell>
  );
}

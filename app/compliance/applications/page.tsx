// STUB: replaced in milestone M4. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Applications" };

export default async function Page() {
  const user = await requirePage("/compliance/applications");
  return (
    <AppShell user={user} active="/compliance/applications">
      <Placeholder title="Applications" milestone="M4" />
    </AppShell>
  );
}

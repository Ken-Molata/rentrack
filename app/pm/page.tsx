// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Property Overview" };

export default async function Page() {
  const user = await requirePage("/pm");
  return (
    <AppShell user={user} active="/pm">
      <Placeholder title="Property Overview" milestone="M9" />
    </AppShell>
  );
}

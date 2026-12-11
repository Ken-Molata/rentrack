// STUB: replaced in milestone M3. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — My Ledger" };

export default async function Page() {
  const user = await requirePage("/portal/ledger");
  return (
    <AppShell user={user} active="/portal/ledger">
      <Placeholder title="My Ledger" milestone="M3" />
    </AppShell>
  );
}

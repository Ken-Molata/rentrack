// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Leasing Dashboard" };

export default async function Page() {
  const user = await requirePage("/leasing");
  return (
    <AppShell user={user} active="/leasing">
      <Placeholder title="Leasing Dashboard" milestone="M9" />
    </AppShell>
  );
}

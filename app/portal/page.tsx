// STUB: replaced in milestone M8. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Vendor Portal" };

export default async function Page() {
  const user = await requirePage("/portal");
  return (
    <AppShell user={user} active="/portal">
      <Placeholder title="Vendor Portal" milestone="M8" />
    </AppShell>
  );
}

// STUB: replaced in milestone M7. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — My Standing" };

export default async function Page() {
  const user = await requirePage("/portal/standing");
  return (
    <AppShell user={user} active="/portal/standing">
      <Placeholder title="My Standing" milestone="M7" />
    </AppShell>
  );
}

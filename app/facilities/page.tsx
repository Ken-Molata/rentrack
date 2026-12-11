// STUB: replaced in milestone M10. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Assigned Spaces" };

export default async function Page() {
  const user = await requirePage("/facilities");
  return (
    <AppShell user={user} active="/facilities">
      <Placeholder title="Assigned Spaces" milestone="M10" />
    </AppShell>
  );
}

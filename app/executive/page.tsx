// STUB: replaced in milestone M10. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Executive Summary" };

export default async function Page() {
  const user = await requirePage("/executive");
  return (
    <AppShell user={user} active="/executive">
      <Placeholder title="Executive Summary" milestone="M10" />
    </AppShell>
  );
}

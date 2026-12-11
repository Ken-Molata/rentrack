// STUB: replaced in milestone M5. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Permit Compliance" };

export default async function Page() {
  const user = await requirePage("/portal/compliance");
  return (
    <AppShell user={user} active="/portal/compliance">
      <Placeholder title="Permit Compliance" milestone="M5" />
    </AppShell>
  );
}

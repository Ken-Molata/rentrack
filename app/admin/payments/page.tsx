// STUB: replaced in milestone M3. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Payments" };

export default async function Page() {
  const user = await requirePage("/admin/payments");
  return (
    <AppShell user={user} active="/admin/payments">
      <Placeholder title="Payments" milestone="M3" />
    </AppShell>
  );
}

// STUB: replaced in milestone M3. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Generate Invoices" };

export default async function Page() {
  const user = await requirePage("/admin/billing/generate");
  return (
    <AppShell user={user} active="/admin/billing">
      <Placeholder title="Generate Invoices" milestone="M3" />
    </AppShell>
  );
}

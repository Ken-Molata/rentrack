// STUB: replaced in milestone M9. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Tenants & Vendors" };

export default async function Page() {
  const user = await requirePage("/admin/vendors");
  return (
    <AppShell user={user} active="/admin/vendors">
      <Placeholder title="Tenants & Vendors" milestone="M9" />
    </AppShell>
  );
}

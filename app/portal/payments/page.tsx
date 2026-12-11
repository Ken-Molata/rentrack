// STUB: replaced in milestone M6. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Payments & Proofs" };

export default async function Page() {
  const user = await requirePage("/portal/payments");
  return (
    <AppShell user={user} active="/portal/payments">
      <Placeholder title="Payments & Proofs" milestone="M6" />
    </AppShell>
  );
}

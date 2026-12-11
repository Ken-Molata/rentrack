// STUB: replaced in milestone M6. Route and server-side RBAC are final.
import { AppShell } from "@/components/AppShell";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Proofs & Reservations" };

export default async function Page() {
  const user = await requirePage("/finance/proofs");
  return (
    <AppShell user={user} active="/finance/proofs">
      <Placeholder title="Proofs & Reservations" milestone="M6" />
    </AppShell>
  );
}

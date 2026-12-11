// STUB: replaced in milestone M3. Route, server-side RBAC and the read-only banner (07 M1-9) are final.
import { AppShell } from "@/components/AppShell";
import { ReadOnlyLedgerBanner } from "@/components/ReadOnlyLedgerBanner";
import { Placeholder } from "@/components/Placeholder";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Ledger & Billing" };

export default async function Page() {
  const user = await requirePage("/admin/ledger");
  return (
    <AppShell user={user} active="/admin/ledger">
      {user.role === "property_manager" && <ReadOnlyLedgerBanner />}
      <Placeholder title="Ledger & Billing" milestone="M3" />
    </AppShell>
  );
}

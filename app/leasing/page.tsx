import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { requirePage } from "@/lib/guard";
import { dashboard } from "@/lib/dashboards";

export const metadata = { title: "RentTrack — Leasing Dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePage("/leasing");
  const d = await dashboard("leasing");
  return (
    <AppShell user={user} active="/leasing">
      <Dashboard title="Leasing Dashboard" tiles={d.tiles} lists={d.lists} />
    </AppShell>
  );
}

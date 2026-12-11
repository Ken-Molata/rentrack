import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { requirePage } from "@/lib/guard";
import { dashboard } from "@/lib/dashboards";

export const metadata = { title: "RentTrack — Finance Dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePage("/finance");
  const d = await dashboard("finance");
  return (
    <AppShell user={user} active="/finance">
      <Dashboard title="Finance Dashboard" tiles={d.tiles} lists={d.lists} />
    </AppShell>
  );
}

import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { requirePage } from "@/lib/guard";
import { dashboard } from "@/lib/dashboards";

export const metadata = { title: "RentTrack — Property Overview" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePage("/pm");
  const d = await dashboard("pm");
  return (
    <AppShell user={user} active="/pm">
      <Dashboard title="Property Overview" tiles={d.tiles} lists={d.lists} />
    </AppShell>
  );
}

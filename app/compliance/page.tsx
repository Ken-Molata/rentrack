import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { requirePage } from "@/lib/guard";
import { dashboard } from "@/lib/dashboards";

export const metadata = { title: "RentTrack — Compliance Dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePage("/compliance");
  const d = await dashboard("compliance");
  return (
    <AppShell user={user} active="/compliance">
      <Dashboard title="Compliance Dashboard" tiles={d.tiles} lists={d.lists} />
    </AppShell>
  );
}

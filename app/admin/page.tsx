import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { requirePage } from "@/lib/guard";
import { dashboard } from "@/lib/dashboards";

export const metadata = { title: "RentTrack — Admin Dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePage("/admin");
  const d = await dashboard("admin");
  return (
    <AppShell user={user} active="/admin">
      <Dashboard title="Admin Dashboard" tiles={d.tiles} lists={d.lists} actions={[{ label: "Add Unit", href: "/admin/spaces/new" }, { label: "Generate Invoices", href: "/admin/billing" }]} />
    </AppShell>
  );
}

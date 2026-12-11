// HF-Notifications.dc.html, screen S (03 9.1). The reader's own notifications only.
import { AppShell } from "@/components/AppShell";
import { NotificationsPage } from "@/components/NotificationsPage";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Notifications" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("/admin/notifications");
  const { tab } = await searchParams;
  return (
    <AppShell user={user} active="/admin/notifications">
      <NotificationsPage user={user} path="/admin/notifications" tab={tab} />
    </AppShell>
  );
}

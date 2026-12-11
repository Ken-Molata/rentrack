// HF-Vendor-Notifications.dc.html, screen Z (03 7.4). The reader's own notifications only.
import { AppShell } from "@/components/AppShell";
import { NotificationsPage } from "@/components/NotificationsPage";
import { requirePage } from "@/lib/guard";

export const metadata = { title: "RentTrack — Notifications" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("/portal/notifications");
  const { tab } = await searchParams;
  return (
    <AppShell user={user} active="/portal/notifications">
      <NotificationsPage user={user} path="/portal/notifications" tab={tab} />
    </AppShell>
  );
}

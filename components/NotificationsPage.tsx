// Screens S (/admin/notifications) and Z (/portal/notifications): tabs, unread count, Mark all as read.
import Link from "next/link";
import { MarkAllRead, NotificationFeed } from "./NotificationList";
import { notificationsFor, unreadCount } from "@/lib/notifications";
import { STAFF_TABS, VENDOR_TABS } from "@/lib/notif-links";
import type { SessionUser } from "@/lib/session";

export async function NotificationsPage({ user, path, tab: raw }: { user: SessionUser; path: string; tab?: string }) {
  const vendor = user.role === "vendor";
  const tabs = vendor ? VENDOR_TABS : STAFF_TABS;
  const tab = tabs.find((t) => t.k === raw) ?? tabs[0];
  const [items, unread] = await Promise.all([notificationsFor(user.userId, user.role, tab), unreadCount(user.userId)]);
  const sub = vendor ? "Only notices about your own unit, ledger and permits appear here."
    : unread ? `${unread} unread. Each notification links to the record it's about.` : "All read. Each notification links to the record it's about.";
  const feed = (
    <section className="card" style={vendor ? undefined : { flex: 1, minWidth: "min(480px,100%)" }}>
      <nav className="tabs" aria-label="Notification filter">
        {tabs.map((t) => (
          <Link key={t.k} href={t.k === "all" ? path : `${path}?tab=${t.k}`} className={t.k === tab.k ? "on" : undefined} aria-current={t.k === tab.k ? "page" : undefined}>
            {t.label}{t.k === "unread" && unread > 0 && <span className="n">{unread}</span>}
          </Link>
        ))}
      </nav>
      <div className="card-b" style={{ paddingTop: 0, paddingBottom: 0 }}>
        <NotificationFeed items={items} empty={tab.k === "unread" ? { title: "You're all caught up" } : { title: "No notifications yet", text: "New notices appear here." }} />
      </div>
    </section>
  );
  return (
    <div style={vendor ? { maxWidth: 900, display: "flex", flexDirection: "column", gap: 24 } : { display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="ph"><div><h1>Notifications</h1><p>{sub}</p></div><MarkAllRead disabled={!unread} /></div>
      {vendor ? feed : (
        <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
          {feed}
          <aside className="card card-b" style={{ width: 320, maxWidth: "100%", display: "flex", flexDirection: "column", gap: 14 }} aria-label="Reminder rules"><h3>Reminder rules</h3>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span>Permit expiry reminders</span><span className="toggle" role="img" aria-label="On" /></div><span className="small muted">30, 7 and 1 day before</span>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span>Payment due reminders</span><span className="toggle" role="img" aria-label="On" /></div><span className="small muted">3 days before the due date</span>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span>Overdue notices</span><span className="toggle" role="img" aria-label="On" /></div><span className="small muted">Day 1, 7 and 15 past due</span>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span>Security alerts</span><span className="badge b-gray">Always on</span></div><span className="small muted">Lockouts and access denials can&apos;t be muted.</span>
            {user.role === "system_admin" && <Link className="small" href="/admin/settings">Edit in Settings →</Link>}
          </aside>
        </div>
      )}
    </div>
  );
}

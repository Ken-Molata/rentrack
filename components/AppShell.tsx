// Admin and vendor layout shell: dark sidebar with the role's menu, top bar with date, bell and profile menu.
import Link from "next/link";
import { q, q1 } from "@/lib/db";
import { initials, NAV, ROLE_LABEL, shortName } from "@/lib/rbac";
import type { SessionUser } from "@/lib/session";
import { Icon, NavIcon } from "./Icon";
import { Live } from "./Live";
import { LogoutLink, MobileMenu, MobileTabs, ShellClient, type BellItem } from "./ShellClient";
import { setting } from "@/lib/settings";

async function navCounts(user: SessionUser): Promise<Record<string, number>> {
  const r = await q1<Record<string, number>>(
    `SELECT
       (SELECT COUNT(*)::int FROM permits WHERE status IN ('pending_review','city_verification')) AS permits,
       (SELECT COUNT(*)::int FROM applications WHERE status = 'pending_verification') AS applications,
       (SELECT COUNT(*)::int FROM payment_proofs WHERE status = 'pending') AS proofs,
       (SELECT COUNT(*)::int FROM vendors WHERE standing IN ('suspension_recommended','termination_recommended')) AS violations,
       (SELECT COUNT(*)::int FROM notifications WHERE user_id = $1 AND NOT is_read) AS unread`,
    [user.userId],
  );
  return r ?? {};
}

export async function AppShell({ user, active, children }: { user: SessionUser; active: string; children: React.ReactNode }) {
  const nav = NAV[user.role];
  const counts = await navCounts(user);
  const bell = await q<BellItem>(
    `SELECT id, category, title, body, is_read, created_at FROM notifications
      WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 5`,
    [user.userId],
  );
  const idleMinutes = await setting("idle_timeout_minutes");
  // 10.5 step 4: a suspended vendor sees why most actions are disabled (screen AO, vendor portal banners).
  const st = user.role === "vendor" && user.vendorId
    ? await q1<{ standing: string; suspend_reason: string | null }>("SELECT standing, suspend_reason FROM vendors WHERE id = $1", [user.vendorId]) : null;
  const suspended = st?.standing === "suspended";
  const isVendor = user.role === "vendor";
  const display = isVendor && user.businessName ? user.businessName : shortName(user.fullName);
  const subtitle = isVendor ? `${user.vendorId} · Vendor` : ROLE_LABEL[user.role];
  const notifHref = isVendor ? "/portal/notifications" : "/admin/notifications";
  const profileHref = isVendor ? "/portal/profile" : "/account";
  const activeHref = nav.items
    .filter((i, k) => active === i.href || (k > 0 && active.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className={`app${isVendor ? " vendor" : ""}`}>
      <aside className="side">
        <Link className="brand" href={nav.items[0]?.href ?? "/"} style={{ textDecoration: "none" }}>
          <div className="logo"><Icon name="building" /></div>Rent<span>Track</span>
        </Link>
        <nav className="nav compact" aria-label="Main">
          <div className="nav-label">{nav.title}</div>
          {nav.items.map((i) => {
            const n = i.count ? counts[i.count] : 0;
            return (
              <Link key={i.href} href={i.href} className={i.href === activeHref ? "on" : undefined}
                aria-current={i.href === activeHref ? "page" : undefined}>
                <NavIcon label={i.label} />{i.label}{n ? <span className="cnt">{n}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="side-foot">
          <div className="sess"><Icon name="clock" size="sm" />Session active · idle logout 15 min</div>
          <LogoutLink />
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <div className="d-only" style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <Live kind="header" className="muted" />
          </div>
          {isVendor && <MobileMenu active={activeHref} items={nav.items.map((i) => ({ href: i.href, label: i.label, n: i.count ? counts[i.count] ?? 0 : 0 }))} />}
          {isVendor && <div className="brand m-only" style={{ fontSize: 18, padding: 0, gap: 0 }}>Rent<span>Track</span></div>}
          <ShellClient
            display={display} subtitle={subtitle} email={user.email} roleBadge={ROLE_LABEL[user.role]}
            initials={initials(display)} bell={bell} unread={counts.unread ?? 0}
            notifHref={notifHref} profileHref={profileHref} idleMinutes={idleMinutes}
          />
        </header>
        <main className="content">
          {suspended && <div className="alert a-error" role="status" data-banner="suspended"><Icon name="lock" /><div><b>Your account is suspended</b>You can view your ledger, pay and upload a permit. Contact the property office to resolve the suspension.{st?.suspend_reason ? <> Reason: {st.suspend_reason}</> : null}</div></div>}
          {children}
        </main>
        {isVendor && <MobileTabs active={activeHref} icons={{ Home: <NavIcon label="Dashboard" />, Ledger: <NavIcon label="My Ledger" />, Permits: <NavIcon label="Permit Compliance" />, "Log out": <Icon name="logout" /> }} />}
      </div>
    </div>
  );
}

"use client";
// Client parts of the shell: profile menu, notifications bell, log-out dialog (03 2.6),
// idle warning and timeout (03 2.5), and the offline banner (03 9.4).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "./Icon";
import { Countdown, Live } from "./Live";

export type BellItem = { id: number; category: string; title: string; body: string; is_read: boolean; created_at: string };

const OPEN_LOGOUT = "rt:logout";
const PING_EVERY_MS = 60_000;
const WARN_BEFORE_MS = 2 * 60_000;

export function LogoutLink() {
  return (
    <div className="nav">
      <a href="#" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new Event(OPEN_LOGOUT)); }}>
        <Icon name="logout" />Log out
      </a>
    </div>
  );
}

async function post(url: string, body: unknown = {}) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function ShellClient(props: {
  display: string; subtitle: string; email: string; roleBadge: string; initials: string;
  bell: BellItem[]; unread: number; notifHref: string; profileHref: string; idleMinutes: number;
}) {
  const [menu, setMenu] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [allDevices, setAllDevices] = useState(false);
  const [busy, setBusy] = useState(false);
  const [idleWarnUntil, setIdleWarnUntil] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const lastActivity = useRef(Date.now());
  const lastPing = useRef(Date.now());
  const idleMs = props.idleMinutes * 60_000;

  useEffect(() => {
    const open = () => setLogoutOpen(true);
    window.addEventListener(OPEN_LOGOUT, open);
    return () => window.removeEventListener(OPEN_LOGOUT, open);
  }, []);

  // Offline banner; save buttons check navigator.onLine themselves.
  useEffect(() => {
    const up = () => setOffline(!navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", up); };
  }, []);

  const expire = useCallback(async () => {
    await post("/api/auth/logout", { reason: "idle" }).catch(() => {});
    const here = window.location.pathname + window.location.search;
    window.location.href = `/login?expired=1&next=${encodeURIComponent(here)}`;
  }, []);

  // Activity tracking: any input counts; the server is told at most once a minute.
  useEffect(() => {
    const onActivity = () => {
      if (idleWarnUntil) return; // once warned, only "Stay signed in" keeps the session
      lastActivity.current = Date.now();
      if (Date.now() - lastPing.current > PING_EVERY_MS) {
        lastPing.current = Date.now();
        post("/api/auth/ping").then((r) => { if (r.status === 401) expire(); }).catch(() => {});
      }
    };
    const evs = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const t = setInterval(() => {
      const idle = Date.now() - lastActivity.current;
      if (!idleWarnUntil && idle >= idleMs - WARN_BEFORE_MS) setIdleWarnUntil(lastActivity.current + idleMs);
    }, 1000);
    return () => { evs.forEach((e) => window.removeEventListener(e, onActivity)); clearInterval(t); };
  }, [idleWarnUntil, idleMs, expire]);

  const stay = async () => {
    const r = await post("/api/auth/ping");
    if (r.status === 401) return expire();
    lastActivity.current = Date.now();
    lastPing.current = Date.now();
    setIdleWarnUntil(null);
  };

  const logout = async () => {
    setBusy(true);
    await post("/api/auth/logout", { all: allDevices }).catch(() => {});
    window.location.href = "/login?loggedout=1";
  };

  const markAllRead = async (e: React.MouseEvent) => {
    e.preventDefault();
    await post("/api/notifications/read-all");
    window.location.reload();
  };

  return (
    <>
      {offline && (
        <div className="alert a-warn offline-banner" role="status" style={{ position: "fixed", left: "50%", top: 12, transform: "translateX(-50%)", zIndex: 9 }}>
          <Icon name="wifioff" /><div><b>You&apos;re offline</b>Changes can&apos;t be saved until you reconnect.</div>
        </div>
      )}
      <div className="top-r" style={{ position: "relative" }}>
        <button className="iconbtn" type="button" aria-label={`Notifications, ${props.unread} unread`}
          onClick={() => { setBellOpen(!bellOpen); setMenu(false); }}>
          <Icon name="bell" />{props.unread > 0 && <span className="pip" />}
        </button>
        <button className="who" type="button" aria-haspopup="menu" aria-expanded={menu}
          onClick={() => { setMenu(!menu); setBellOpen(false); }}>
          <span className="avatar">{props.initials}</span>
          <span><b>{props.display}</b><small>{props.subtitle}</small></span>
          <Icon name="chevron" size="sm" />
        </button>
        {menu && (
          <div className="card menu" role="menu" style={{ right: 0, top: 52 }}>
            <div style={{ padding: "8px 10px 10px", borderBottom: "1px solid #F1F5F9", marginBottom: 4 }}>
              <b style={{ color: "#1E293B", display: "block" }}>{props.display}</b>
              <span className="small muted">{props.email}</span>
              <div style={{ marginTop: 6 }}><span className="badge b-blue">{props.roleBadge}</span></div>
            </div>
            <Link href={props.profileHref} role="menuitem"><Icon name="user" />My profile</Link>
            <Link href={`${props.profileHref}#password`} role="menuitem"><Icon name="lock" />Change password</Link>
            <button type="button" role="menuitem" style={{ color: "#B91C1C" }}
              onClick={() => { setMenu(false); setLogoutOpen(true); }}><Icon name="logout" />Log out</button>
          </div>
        )}
        {bellOpen && (
          <div className="card menu" style={{ width: 360, right: 0, top: 52, padding: 0 }} role="dialog" aria-label="Notifications">
            <div className="card-h"><h3>Notifications</h3><a href="#" className="small" onClick={markAllRead}>Mark all read</a></div>
            <div style={{ padding: "4px 16px" }}>
              {props.bell.length === 0 && <p className="small muted" style={{ padding: "12px 0" }}>All caught up.</p>}
              {props.bell.map((n, i) => (
                <div key={n.id} className="feed" style={i === props.bell.length - 1 ? { border: 0 } : undefined}>
                  <span className={`ico ${n.category === "security" || n.category === "violation" ? "ico-red" : n.category === "payment" ? "ico-green" : "ico-yellow"}`} style={{ width: 32, height: 32 }}>
                    <Icon name={n.category === "security" ? "lock" : n.category === "payment" ? "check" : "file"} size="sm" />
                  </span>
                  <div>
                    <b style={{ color: "#1E293B", fontSize: 13 }}>{n.title}</b>
                    <p className="small muted">{n.body} · <Live kind="ago" value={n.created_at} /></p>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ padding: "8px 16px 14px" }}><Link href={props.notifHref} className="small">View all</Link></div>
          </div>
        )}
      </div>

      {logoutOpen && (
        <div className="scrim" style={{ alignItems: "center" }} role="dialog" aria-modal="true" aria-labelledby="logout-h">
          <div className="modal" style={{ maxWidth: 360 }}>
            <div className="modal-h"><span className="ico ico-blue"><Icon name="logout" /></span>
              <div><h2 id="logout-h">Log out of RentTrack?</h2>
                <p className="small muted" style={{ marginTop: 4 }}>Your session token will be revoked on this device. Unsaved form entries will be lost.</p></div></div>
            <div className="modal-b"><label className="check"><input type="checkbox" checked={allDevices} onChange={(e) => setAllDevices(e.target.checked)} />Log out of all devices</label></div>
            <div className="modal-f">
              <button className="btn btn-secondary" type="button" onClick={() => setLogoutOpen(false)}>Cancel</button>
              <button className="btn btn-primary" type="button" onClick={logout} disabled={busy}>{busy && <span className="spin" />}Log out</button>
            </div>
          </div>
        </div>
      )}

      {idleWarnUntil && (
        <div className="scrim" style={{ alignItems: "center" }} role="alertdialog" aria-modal="true" aria-labelledby="idle-h">
          <div className="modal" style={{ maxWidth: 360 }}>
            <div className="modal-h"><span className="ico ico-yellow"><Icon name="clock" /></span>
              <div><h2 id="idle-h">Still there?</h2>
                <p className="small muted" style={{ marginTop: 4 }}>You&apos;ve been inactive for {props.idleMinutes - 2} minutes. For security you&apos;ll be logged out in</p></div></div>
            <div className="modal-b"><div style={{ fontSize: 36, fontWeight: 700, color: "#1E293B", textAlign: "center" }}>
              <Countdown until={idleWarnUntil} onDone={expire} pad /></div></div>
            <div className="modal-f">
              <button className="btn btn-secondary" type="button" onClick={expire}>Log out now</button>
              <button className="btn btn-primary" type="button" onClick={stay}>Stay signed in</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Phone header menu (Vendor-Mobile.dc.html "Open menu"): the full vendor menu in a drawer. */
export function MobileMenu({ items, active }: { items: { href: string; label: string; n: number }[]; active?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="m-iconbtn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
      </button>
      {open && (
        <div className="scrim m-drawer-scrim" role="dialog" aria-modal="true" aria-label="Menu" onClick={() => setOpen(false)}>
          <nav className="m-drawer nav" aria-label="Main" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div className="brand" style={{ fontSize: 18, padding: 0 }}>Rent<span>Track</span></div>
              <button type="button" className="m-iconbtn" aria-label="Close menu" onClick={() => setOpen(false)}><Icon name="x" /></button></div>
            {items.map((i) => (
              <Link key={i.href} href={i.href} className={i.href === active ? "on" : undefined} aria-current={i.href === active ? "page" : undefined} onClick={() => setOpen(false)}>
                {i.label}{i.n ? <span className="cnt">{i.n}</span> : null}</Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}

/** Phone bottom navigation (Vendor-Mobile.dc.html): Home, Ledger, Permits, Log out. */
export function MobileTabs({ active, icons }: { active?: string; icons: Record<string, React.ReactNode> }) {
  const tabs = [{ href: "/portal", label: "Home" }, { href: "/portal/ledger", label: "Ledger" }, { href: "/portal/compliance", label: "Permits" }];
  return (
    <nav className="m-nav" aria-label="Bottom navigation">
      {tabs.map((t) => (
        <Link key={t.href} className={`tab${active === t.href ? " on" : ""}`} href={t.href} aria-current={active === t.href ? "page" : undefined}>{icons[t.label]}{t.label}</Link>
      ))}
      <a className="tab" href="#" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new Event(OPEN_LOGOUT)); }}>{icons["Log out"]}Log out</a>
    </nav>
  );
}

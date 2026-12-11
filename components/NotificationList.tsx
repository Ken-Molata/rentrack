"use client";
// Notification feed (screens S, Z, and the vendor dashboard card). Opening an item marks it read, then goes to
// the record it is about (03 7.4 step 3, 9.1 step 3).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { Live } from "./Live";

export type NotifItem = { id: number; title: string; body: string; is_read: boolean; created_at: string; href: string; ico: string; icon: string };

export function NotificationFeed({ items, compact, empty }: { items: NotifItem[]; compact?: boolean; empty: { title: string; text?: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(0);
  const open = async (n: NotifItem) => {
    setBusy(n.id);
    if (!n.is_read) await fetch(`/api/notifications/${n.id}/read`, { method: "POST" }).catch(() => {});
    router.push(n.href);
  };
  if (!items.length) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center", textAlign: "center", padding: "28px 0" }} data-empty>
        <span className="ico ico-green"><Icon name="check" /></span><b style={{ color: "#1E293B" }}>{empty.title}</b>{empty.text && <span className="small muted">{empty.text}</span>}
      </div>
    );
  }
  return (
    <>
      {items.map((n) => (
        <a key={n.id} href={n.href} className={`feed-i${n.is_read ? "" : " new"}`} data-notification={n.id} data-unread={n.is_read ? undefined : ""}
          style={{ textDecoration: "none", color: "inherit", cursor: "pointer", opacity: busy === n.id ? 0.6 : 1 }}
          onClick={(e) => { e.preventDefault(); open(n); }}>
          {n.is_read ? <span style={{ width: 8, flex: "none" }} /> : <span className="unread-dot" aria-label="Unread" />}
          <span className={`ico ${n.ico}`} style={{ width: compact ? 34 : 36, height: compact ? 34 : 36 }}><Icon name={n.icon as never} /></span>
          <div className="tx"><b>{n.title}</b><p>{n.body}</p></div>
          <Live kind="ago" value={n.created_at} className="small muted" />
        </a>
      ))}
    </>
  );
}

export function MarkAllRead({ asLink, disabled }: { asLink?: boolean; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await fetch("/api/notifications/read-all", { method: "POST" }).catch(() => {});
    setBusy(false);
    router.refresh();
  };
  if (asLink) return <a href="#" className="small" onClick={(e) => { e.preventDefault(); if (!disabled) go(); }}>Mark all read</a>;
  return <button className="btn btn-secondary" type="button" disabled={busy || disabled} onClick={go}>{busy && <span className="spin" />}Mark all as read</button>;
}

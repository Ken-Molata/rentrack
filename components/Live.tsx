"use client";
// Labels computed in the browser from fixed timestamps, refreshed every 30 seconds (03 9.6 step 3).
import { useEffect, useState } from "react";
import {
  auditTime, countdown, dayShort, daysLateLabel, daysPastLabel, deadlineLabel, endsBadge, headerDate, lateBadge, relativePast, waitingLabel,
  type DeadlineKind,
} from "@/lib/time";

/** True after the first client effect. Used as a key so the label node is replaced once after hydration. */
function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function useNow(intervalMs = 30_000): number {
  // null until mounted, so the first effect always re-renders and replaces the server-rendered text
  // with the browser's clock (React keeps mismatched server text on hydration).
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now ?? Date.now();
}

export type LiveKind = "ago" | "audit" | "late" | "header" | "waiting" | "days" | "dayshort" | DeadlineKind;

export function liveText(kind: LiveKind, value: string, now: number): string {
  switch (kind) {
    case "ago": return relativePast(value, now);
    case "audit": return auditTime(value, now);
    case "late": return daysLateLabel(value, now);
    case "header": return headerDate(now);
    case "waiting": return waitingLabel(value, now).text;
    case "days": return daysPastLabel(value, now);
    case "dayshort": return dayShort(now);
    default: return deadlineLabel(value, kind, now);
  }
}

/** <Live kind="ago" value={iso} /> renders e.g. "3 min ago" and keeps it current. */
export function Live({ kind, value = "", className }: { kind: LiveKind; value?: string; className?: string }) {
  const now = useNow();
  const mounted = useMounted();
  // React keeps mismatched server text after hydration and only patches when the value changes,
  // so the key swap makes sure the browser's clock is shown right away.
  return <span key={mounted ? "c" : "s"} className={className} suppressHydrationWarning data-live={kind}>{liveText(kind, value, now)}</span>;
}

/** Days-late badge: orange 1 to 15 days, red after 15. */
export function LateBadge({ due }: { due: string }) {
  const now = useNow();
  const mounted = useMounted();
  const cls = lateBadge(due, now);
  if (!cls) return null;
  return <span key={mounted ? "c" : "s"} className={`badge ${cls}`} suppressHydrationWarning data-live="late">{daysLateLabel(due, now)}</span>;
}

/** Lease end badge: "Ends in 21 days" (yellow), orange within 30 days, gray once ended. */
export function EndsBadge({ end }: { end: string }) {
  const now = useNow();
  const mounted = useMounted();
  return <span key={mounted ? "c" : "s"} className={`badge ${endsBadge(end, now)}`} suppressHydrationWarning data-live="ends"><span className="dot" />{deadlineLabel(end, "ends", now)}</span>;
}

/** Countdown to a deadline, ticking every second ("14:32"). */
export function Countdown({ until, onDone, pad }: { until: number; onDone?: () => void; pad?: boolean }) {
  const now = useNow(1000);
  const left = Math.max(0, (until - now) / 1000);
  useEffect(() => { if (left <= 0 && onDone) onDone(); }, [left, onDone]);
  const text = countdown(left);
  return <span className="num" suppressHydrationWarning>{pad ? text.padStart(5, "0") : text}</span>;
}

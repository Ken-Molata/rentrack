"use client";
// One toast per outcome, bottom right (03 9.3). Success and info close after 5 s; errors stay until dismissed.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

export type ToastKind = "success" | "error" | "info" | "warn";
export type ToastMsg = { kind: ToastKind; title: string; body?: string };
type Item = ToastMsg & { id: number };

const COLORS: Record<ToastKind, string> = { success: "#16A34A", error: "#DC2626", info: "#2563EB", warn: "#CA8A04" };
const ICONS = { success: "check", error: "xcircle", info: "info", warn: "warn" } as const;

const Ctx = createContext<(t: ToastMsg) => void>(() => {});
export const useToast = () => useContext(Ctx);

export const FLASH_COOKIE = "rt_toast";

function readFlash(): ToastMsg | null {
  const m = document.cookie.match(/(?:^|; )rt_toast=([^;]*)/);
  if (!m) return null;
  document.cookie = "rt_toast=; Max-Age=0; path=/";
  try { return JSON.parse(decodeURIComponent(m[1])); } catch { return null; }
}

export function Toaster({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const pathname = usePathname();
  const close = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback((t: ToastMsg) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-3), { ...t, id }]);
    if (t.kind !== "error") setTimeout(() => close(id), 5000);
  }, [close]);
  useEffect(() => { const f = readFlash(); if (f) push(f); }, [pathname, push]);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast" role={t.kind === "error" ? "alert" : "status"}>
            <span className="bar" style={{ background: COLORS[t.kind] }} />
            <Icon name={ICONS[t.kind]} style={{ color: COLORS[t.kind] }} />
            <div><b>{t.title}</b>{t.body}</div>
            <button className="x" type="button" aria-label="Dismiss" onClick={() => close(t.id)}><Icon name="x" size="sm" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/** Queue a toast for the next page (used before a full navigation). */
export function flashNext(t: ToastMsg) {
  document.cookie = `${FLASH_COOKIE}=${encodeURIComponent(JSON.stringify(t))}; path=/; max-age=60; samesite=lax`;
}

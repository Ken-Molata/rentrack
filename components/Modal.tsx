"use client";
// Dialog in the screens' style (.scrim / .modal). Escape and the scrim close it; focus moves into it on open.
import { useEffect, useRef } from "react";
import { Icon, type IconName } from "./Icon";

export function Modal(props: {
  id: string; title: string; sub?: React.ReactNode; icon: IconName; tone: "blue" | "red" | "yellow";
  maxWidth?: number; onClose: () => void; footer: React.ReactNode; children: React.ReactNode; closeButton?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([aria-label='Close'])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") props.onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-labelledby={props.id} onMouseDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div className="modal" style={{ maxWidth: props.maxWidth ?? 520 }} ref={ref}>
        <div className="modal-h">
          <span className={`ico ico-${props.tone}`}><Icon name={props.icon} /></span>
          <div style={{ flex: 1 }}><h2 id={props.id}>{props.title}</h2>{props.sub && <p className="small muted" style={{ marginTop: 4 }}>{props.sub}</p>}</div>
          {props.closeButton && <button className="trail" type="button" aria-label="Close" onClick={props.onClose} style={{ position: "static", border: 0, background: "none", color: "#64748B", cursor: "pointer" }}><Icon name="x" /></button>}
        </div>
        <div className="modal-b">{props.children}</div>
        <div className="modal-f">{props.footer}</div>
      </div>
    </div>
  );
}

/** "Please fix 2 fields" summary above a form (screens C, L). */
export function FixSummary({ n, what }: { n: number; what: string }) {
  if (!n) return null;
  return <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>Please fix {n} {n === 1 ? "field" : "fields"}</b>{what}</div></div>;
}

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <span className="err"><Icon name="alert" size="sm" />{msg}</span> : null;
}

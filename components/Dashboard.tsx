import Link from "next/link";
import type { Tile, DashList } from "@/lib/dashboards";

export function Dashboard({ title, sub, tiles, lists, actions }: { title: string; sub?: string; tiles: Tile[]; lists: DashList[]; actions?: { label: string; href: string }[] }) {
  return (
    <>
      <div className="ph">
        <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        {actions && <div style={{ display: "flex", gap: 8 }}>{actions.map((a) => <Link key={a.href} className="btn btn-primary" href={a.href}>{a.label}</Link>)}</div>}
      </div>
      <div className="kpis dash-kpis" style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, minmax(0,1fr))`, gap: 12, marginBottom: 16 }}>
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card" data-kpi={t.label} style={{ padding: 16, textDecoration: "none", color: "inherit" }}>
            <div className="muted" style={{ fontSize: 13 }}>{t.label}</div>
            <div style={{ fontSize: 26, fontWeight: 700 }}>{t.value}</div>
          </Link>
        ))}
      </div>
      <div className="dash-lists" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(lists.length, 3)}, minmax(0,1fr))`, gap: 12 }}>
        {lists.map((l) => (
          <section key={l.title} className="card" aria-label={l.title} style={{ padding: 16 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>{l.title}</h2>
            {l.items.length === 0 ? <p className="muted">{l.empty}</p> : (
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {l.items.map((i, k) => (
                  <li key={k} style={{ padding: "6px 0", borderBottom: "1px solid var(--line, #eee)" }}>
                    <Link href={i.href}>{i.text}</Link>{i.sub && <div className="muted" style={{ fontSize: 12 }}>{i.sub}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

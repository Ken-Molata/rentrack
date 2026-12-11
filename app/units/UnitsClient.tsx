"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { pesoWhole } from "@/lib/money";
import { fromLabel, publicState, type PublicState, type PublicUnit } from "@/lib/public-units";
import { calendarDays, clock, mediumDate, todayISO } from "@/lib/time";

const LOOK: Record<PublicState, [string, string, string]> = {
  res: ["Reserved", "#2563EB", "#FFFFFF"], open: ["Available", "#15803D", "#FFFFFF"],
  soon: ["Available soon", "#FBBF24", "#1E293B"], occ: ["Occupied", "#94A3B8", "#0F172A"],
};
const UTIL: Record<string, string> = { water: "water", power: "power", gas: "gas line" };

function stamp(iso: string, now: number) {
  const n = calendarDays(todayISO(now), todayISO(Date.parse(iso)));
  const day = n === 0 ? "Today " : n === 1 ? "Tomorrow " : `${mediumDate(iso)}, `;
  return day + clock(iso);
}
function holdLeft(iso: string, now: number) {
  const s = Math.floor((Date.parse(iso) - now) / 1000);
  if (s <= 0) return "";
  const m = Math.floor(s / 60), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return ` (${d ? `${d}d ` : ""}${d || h ? `${h}h ` : ""}${mm}m left)`;
}
function utilities(list: string[]) {
  if (!list.length) return "None";
  const names = list.map((x) => UTIL[x] ?? x);
  const text = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `${text[0].toUpperCase()}${text.slice(1)}, billed monthly`;
}

export function UnitsClient({ units, property }: { units: PublicUnit[]; property: string }) {
  const now = useNow();
  const floors = [...new Set(units.map((u) => u.floor))].sort((a, b) => a - b);
  const types = [...new Set(units.map((u) => u.type))];
  const all = units.map((u) => ({ ...u, ...publicState(u, now) }));
  const [floor, setFloor] = useState(floors[0] ?? 1);
  const [type, setType] = useState("All types");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sel, setSel] = useState(() => (all.find((u) => u.floor === floors[0] && u.st === "open") ?? all[0])?.code);

  const vis = all.filter((u) => u.floor === floor && (type === "All types" || u.type === type) && (!onlyOpen || u.st === "open" || u.st === "soon"));
  const u = all.find((x) => x.code === sel) ?? all[0];
  const cheapest = [...all].sort((a, b) => a.rent - b.rent || a.size - b.size)[0];
  const n = (s: PublicState) => all.filter((x) => x.st === s).length;
  const until = u ? (u.st === "res" && u.hold ? stamp(u.hold, now) + holdLeft(u.hold, now) : u.from ? fromLabel(u.from, now) : "") : "";
  const locs = [...new Set(all.filter((x) => x.floor === floor).map((x) => x.loc).filter(Boolean))];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div><h1 style={{ fontSize: 30 }}>Commercial spaces for rent</h1>
          <p className="muted" style={{ marginTop: 6, maxWidth: 640 }}>{property}, Naga City, managed by its property office. See which units are open, their size and monthly rent, then apply for the one you want. Tenants&apos; names are never shown.</p></div>
        <div className="legend" style={{ fontSize: 13 }}>{(["open", "soon", "res", "occ"] as PublicState[]).map((s) => <span key={s}><i style={{ background: LOOK[s][1] }} />{LOOK[s][0]}</span>)}</div>
      </div>

      <div className="bento" suppressHydrationWarning>
        <Tile bg="#15803D" fg="#FFFFFF" label="Available now" icon="check" value={String(n("open"))} sub="units you can apply for today" />
        <Tile bg="#FBBF24" fg="#1E293B" dark label="Available soon" icon="clock" value={String(n("soon"))} sub="leases ending within 60 days" />
        <Tile bg="#1E3A8A" fg="#FFFFFF" label="Rent from" icon="building" value={cheapest ? pesoWhole(cheapest.rent) : "—"} sub={cheapest ? `per month · ${cheapest.type.toLowerCase()}s from ${cheapest.size} m²` : ""} />
        <Tile bg="#334155" fg="#FFFFFF" label="Reserved / occupied" icon="lock" value={`${n("res")} / ${n("occ") + n("soon")}`} sub={`of ${all.length} units · holds release if unpaid`} />
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 4, padding: 4, background: "#E2E8F0", borderRadius: 10 }} role="group" aria-label="Floor">
          {floors.map((f) => <button key={f} type="button" aria-pressed={floor === f} onClick={() => setFloor(f)}
            style={{ border: 0, padding: "8px 16px", borderRadius: 8, font: "600 14px Inter,sans-serif", cursor: "pointer", background: floor === f ? "#fff" : "transparent", color: floor === f ? "#1D4ED8" : "#475569" }}>Floor {f}</button>)}</div>
        <select className="input" style={{ width: 160, height: 40 }} aria-label="Unit type" value={type} onChange={(e) => setType(e.target.value)}>
          <option>All types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
        <label className="check"><input type="checkbox" checked={onlyOpen} onChange={() => setOnlyOpen(!onlyOpen)} />Show only units I can apply for</label>
      </div>

      <div className="pub-grid">
        <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2>Floor {floor} plan</h2><span className="small muted">Select a unit</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 10, padding: 14, borderRadius: 14, background: "#F1F5F9", border: "1px solid #E2E8F0" }}>
            {vis.map((x) => {
              const L = LOOK[x.st], on = x.code === u?.code;
              return <button key={x.code} type="button" data-unit={x.code} data-state={x.st} aria-label={`Unit ${x.code}, ${L[0]}`} aria-pressed={on} onClick={() => setSel(x.code)} suppressHydrationWarning
                style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, minHeight: 96, padding: 12, borderRadius: 12, cursor: "pointer", fontFamily: "Inter,sans-serif", textAlign: "left", background: L[1], color: L[2], border: `3px solid ${on ? "#1E3A8A" : "transparent"}`, boxShadow: on ? "0 0 0 3px #fff inset" : "none" }}>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{x.code}</span>
                <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>{L[0]}</span>
                <span style={{ fontSize: 12 }}>{x.size} m²</span></button>;
            })}
          </div>
          {vis.length === 0 && <p className="small muted">No units match your filters on this floor.</p>}
          <div style={{ display: "flex", justifyContent: "space-between" }} className="small muted"><span>{floor === floors[0] ? "Entrance ↓" : ""}</span><span>{locs.join(" · ")}</span></div>
        </section>

        {u && <section className="card" style={{ overflow: "hidden" }} aria-live="polite" data-selected={u.code}>
          <div style={{ background: LOOK[u.st][1], color: LOOK[u.st][2], padding: 22, display: "flex", flexDirection: "column", gap: 6, position: "relative", overflow: "hidden" }} suppressHydrationWarning>
            <span style={{ position: "absolute", width: 200, height: 200, borderRadius: "50%", right: -60, top: -80, background: "rgba(255,255,255,.1)" }} />
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase" }}>{LOOK[u.st][0]}</span>
            <span style={{ fontSize: 36, fontWeight: 700, lineHeight: 1 }}>Unit {u.code}</span>
            <span style={{ fontSize: 14 }}>{u.type} · Floor {u.floor}{u.loc ? ` · ${u.loc}` : ""}</span></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <dl className="kv"><dt>Size</dt><dd>{u.size} m²</dd><dt>Monthly rent</dt><dd>{pesoWhole(u.rent)} / month</dd><dt>Deposit</dt><dd>{pesoWhole(u.rent * 2)} (2 months)</dd>
              <dt>Utilities</dt><dd>{utilities(u.utilities)}</dd>
              <dt>Availability</dt><dd suppressHydrationWarning>{u.st === "open" ? "Now" : u.st === "res" ? `Held until ${until}` : until ? `From ${until}` : "Not yet known"}</dd></dl>
            {(u.st === "open" || u.st === "soon") && <Link className="btn btn-primary btn-block" href={`/apply?unit=${encodeURIComponent(u.code)}`}>Apply for Unit {u.code}</Link>}
            {u.st === "res" && <div className="alert a-info"><Icon name="info" /><div><b>On hold for another applicant</b>If they don&apos;t pay the reservation fee by {until}, this unit opens again. Check back then, or apply now for another unit.</div></div>}
            {u.st === "occ" && <div className="alert a-info"><Icon name="info" /><div>{until ? `This unit is rented. You can still apply and choose another unit, or check back after ${until}.` : "This unit is rented. You can still apply and choose another unit."}</div></div>}
            <span className="small muted">Rents are set by the property office and may change. Applying does not reserve a unit until you are verified and the lease is signed.</span>
          </div></section>}
      </div>
    </>
  );
}

function Tile(p: { bg: string; fg: string; dark?: boolean; label: string; icon: "check" | "clock" | "building" | "lock"; value: string; sub: string }) {
  const orb = p.dark ? "rgba(15,23,42,.06)" : "rgba(255,255,255,.09)";
  return (
    <div className="bt" style={{ background: p.bg, color: p.fg }}>
      <span className="orb" style={{ width: 200, height: 200, right: -70, top: -80, background: orb }} />
      <span className="orb" style={{ width: 90, height: 90, right: 40, bottom: -50, background: orb }} />
      <div className="row"><span className="lb">{p.label}</span><span className="ico-w" style={{ background: p.dark ? "rgba(15,23,42,.08)" : "rgba(255,255,255,.16)" }}><Icon name={p.icon} /></span></div>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}><div className="mid" suppressHydrationWarning>{p.value}</div><span className="sub">{p.sub}</span></div>
    </div>
  );
}

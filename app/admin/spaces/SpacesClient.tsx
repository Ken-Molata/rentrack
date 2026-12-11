"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useNow } from "@/components/Live";
import { FieldError, FixSummary, Modal } from "@/components/Modal";
import { useToast } from "@/components/Toaster";
import { peso, pesoWhole } from "@/lib/money";
import { addDays, todayISO } from "@/lib/time";
import { assignSchema, fieldErrors } from "@/lib/validation";

export type CardUnit = {
  code: string; floor: number; size: number; rent: number; state: "available" | "occupied" | "reserved";
  vendorId: string | null; vendorName: string | null; permitExpired: boolean;
  /** Reserved with a confirmed reservation: the lease can now be signed with that vendor only (03 4.8 step 6). */
  confirmedFor: boolean;
};
export type VendorOption = { id: string; name: string };

const m2 = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} m²`;

export function SpacesClient(p: { units: CardUnit[]; vendors: VendorOption[]; floors: number[]; initialFloor: number; canAdd: boolean; initialAssign: string | null }) {
  const [search, setSearch] = useState("");
  const [floor, setFloor] = useState(p.initialFloor);
  const [status, setStatus] = useState("All statuses");
  const [assign, setAssign] = useState<CardUnit | null>(p.units.find((u) => u.code === p.initialAssign && (u.state === "available" || u.confirmedFor)) ?? null);

  const onFloor = p.units.filter((u) => u.floor === floor);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return onFloor.filter((u) =>
      (status === "All statuses" || (status === "Available") === (u.state === "available")) &&
      (!s || u.code.toLowerCase().includes(s) || (u.vendorName ?? "").toLowerCase().includes(s) || (u.vendorId ?? "").toLowerCase().includes(s)));
  }, [onFloor, search, status]);
  const nAvail = onFloor.filter((u) => u.state === "available").length;

  return (
    <>
      <div className="ph"><div><h1>Space Allocation</h1><p>Select an available unit to assign a vendor. Occupied units can&apos;t be double-booked.</p></div>
        {p.canAdd && <Link className="btn btn-secondary" href="/admin/spaces/new"><Icon name="plus" />Add Unit</Link>}</div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div className="inwrap search"><span className="lead"><Icon name="search" /></span><input className="input has-lead" placeholder="Search unit or vendor" aria-label="Search units" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className="input" style={{ width: 150 }} aria-label="Floor" value={floor} onChange={(e) => setFloor(Number(e.target.value))}>
          {p.floors.map((f) => <option key={f} value={f}>Floor {f}</option>)}</select>
        <select className="input" style={{ width: 170 }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option>All statuses</option><option>Available</option><option>Occupied</option></select>
        <div style={{ marginLeft: "auto", display: "flex", gap: 16 }} className="small muted">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: "#16A34A" }} />Available ({nAvail})</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: "#DC2626" }} />Occupied ({onFloor.length - nAvail})</span></div>
      </div>

      <section className="card"><div className="card-h"><h2>Commercial Space Allocation · Floor {floor}</h2><span className="badge b-blue">{onFloor.length} units</span></div>
        <div className="card-b" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 16 }}>
          {shown.length === 0 && <p className="small muted">No units match your search on this floor.</p>}
          {shown.map((u) => (
            <div key={u.code} className={`u ${assign?.code === u.code ? "u-sel" : u.state === "available" ? "u-a" : "u-o"}`} data-unit={u.code}>
              <Link href={`/admin/spaces/${encodeURIComponent(u.code)}`} style={{ color: "inherit" }}><b>Unit {u.code}</b></Link>
              {u.state === "available" && <span className="badge b-green"><span className="dot" />Available</span>}
              {u.state === "occupied" && <span className="badge b-red"><span className="dot" />Occupied</span>}
              {u.state === "reserved" && <span className="badge b-blue"><span className="dot" />Reserved</span>}
              {u.vendorName && <span className="small muted">{u.vendorName} · {u.vendorId}</span>}
              {u.permitExpired ? <span className="badge b-red" style={{ height: 20 }}>Permit expired</span>
                : <span className="small muted">{m2(u.size)} · {pesoWhole(u.rent)}/mo</span>}
              {u.state === "available" && (assign?.code === u.code
                ? <span className="small" style={{ color: "#1D4ED8", fontWeight: 600 }}>Selected</span>
                : <button className="btn btn-secondary btn-sm" type="button" onClick={() => setAssign(u)}>Assign Vendor</button>)}
              {u.confirmedFor && assign?.code !== u.code && <button className="btn btn-secondary btn-sm" type="button" onClick={() => setAssign(u)}>Assign Vendor</button>}
            </div>))}
        </div></section>

      {assign && <AssignModal unit={assign} vendors={assign.confirmedFor ? [{ id: assign.vendorId!, name: assign.vendorName ?? assign.vendorId! }] : p.vendors} onClose={() => setAssign(null)} />}
    </>
  );
}

function AssignModal({ unit, vendors, onClose }: { unit: CardUnit; vendors: VendorOption[]; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const now = useNow();
  const [today] = useState(() => todayISO(now));
  const [f, setF] = useState({
    vendorId: unit.confirmedFor ? unit.vendorId ?? "" : "", start: today, end: addDays(addYear(today), -1),
    rent: peso(unit.rent).slice(1), deposit: peso(unit.rent * 2).slice(1), conditional: false,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [server, setServer] = useState<{ title: string; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  async function submit() {
    setServer(null);
    const body = { unit: unit.code, ...f };
    const fe = fieldErrors(assignSchema, body);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const res = await fetch("/api/leases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      toast({ kind: "success", title: "Vendor assigned", body: `${d.vendorName} → Unit ${unit.code}. Status set to Occupied.` });
      onClose(); router.refresh(); return;
    }
    if (d.fields) setErrs(d.fields);
    if (res.status === 409) { setServer({ title: d.title, error: d.error }); router.refresh(); }
    else if (!d.fields) toast({ kind: "error", title: "Assignment not saved", body: d.error ?? "Try again in a moment." });
  }

  const nErr = Object.keys(errs).length;
  return (
    <Modal id="as-t" title={`Assign vendor to Unit ${unit.code}`} sub={`${m2(unit.size)} · Floor ${unit.floor} · base rent ${peso(unit.rent)}/month`}
      icon="building" tone="blue" maxWidth={540} onClose={onClose} closeButton
      footer={<><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" type="button" onClick={submit} disabled={busy}>{busy && <span className="spin" />}Assign Vendor</button></>}>
      <FixSummary n={nErr} what="The assignment wasn't saved." />
      {server && <div className="alert a-error" role="alert"><Icon name="alert" /><div><b>{server.title}</b>{server.error}</div></div>}
      <div className="field"><label htmlFor="v">Vendor<span className="req" aria-hidden="true">*</span></label>
        <select id="v" className={`input ${errs.vendorId ? "is-err" : ""}`} aria-invalid={!!errs.vendorId} value={f.vendorId} onChange={(e) => set("vendorId", e.target.value)}>
          <option value="">Select a registered vendor…</option>
          {vendors.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.id}</option>)}
        </select><FieldError msg={errs.vendorId} /></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div className="field"><label htmlFor="s">Lease start<span className="req" aria-hidden="true">*</span></label>
          <input id="s" className={`input ${errs.start ? "is-err" : ""}`} type="date" value={f.start} onChange={(e) => set("start", e.target.value)} /><FieldError msg={errs.start} /></div>
        <div className="field"><label htmlFor="e">Lease end<span className="req" aria-hidden="true">*</span></label>
          <input id="e" className={`input ${errs.end ? "is-err" : ""}`} aria-invalid={!!errs.end} type="date" value={f.end} onChange={(e) => set("end", e.target.value)} /><FieldError msg={errs.end} /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div className="field"><label htmlFor="r">Monthly rent (₱)</label>
          <input id="r" className={`input ${errs.rent ? "is-err" : ""}`} value={f.rent} onChange={(e) => set("rent", e.target.value)} /><FieldError msg={errs.rent} /></div>
        <div className="field"><label htmlFor="d">Deposit (₱)</label>
          <input id="d" className={`input ${errs.deposit ? "is-err" : ""}`} value={f.deposit} onChange={(e) => set("deposit", e.target.value)} /><FieldError msg={errs.deposit} /></div>
      </div>
      <span className="help" style={{ marginTop: -8 }}>Linked automatically from the unit&apos;s base rate.</span>
      <label className="check"><input type="checkbox" checked={f.conditional} onChange={(e) => set("conditional", e.target.checked)} />Conditional, permit to follow</label>
      <div className="alert a-warn"><Icon name="warn" /><div>Vendors with a missing or expired permit can be assigned, but will be flagged on the compliance dashboard.</div></div>
    </Modal>
  );
}

function addYear(ymd: string) { return `${Number(ymd.slice(0, 4)) + 1}${ymd.slice(4)}`; }

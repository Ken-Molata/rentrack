"use client";
// Screen L, Add Unit / Edit Unit (03 3.1, 3.2 step 2).
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FieldError, FixSummary } from "@/components/Modal";
import { flashNext } from "@/components/Toaster";
import { peso } from "@/lib/money";
import { fieldErrors, moneyValue, unitSchema } from "@/lib/validation";

export type UnitFormValues = { code: string; floor: string; size: string; rent: string; type: string; location: string; utilities: string[] };

export function UnitForm({ mode, initial, floors, status }: { mode: "new" | "edit"; initial: UnitFormValues; floors: number[]; status: string }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof UnitFormValues, v: string | string[]) => setF((x) => ({ ...x, [k]: v }));
  const toggleUtil = (u: string) => set("utilities", f.utilities.includes(u) ? f.utilities.filter((x) => x !== u) : [...f.utilities, u]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(unitSchema, f);
    setErrs(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const url = mode === "new" ? "/api/units" : `/api/units/${encodeURIComponent(initial.code)}`;
    const res = await fetch(url, { method: mode === "new" ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      if (mode === "new") {
        flashNext({ kind: "success", title: `Unit ${d.unit.code} created`, body: `Added to Floor ${d.unit.floor} as Available. ${peso(moneyValue(f.rent))}/month.` });
        router.push(`/admin/spaces?floor=${d.unit.floor}`);
      } else {
        flashNext({ kind: "success", title: `Unit ${initial.code} saved`, body: "Changes were logged." });
        router.push(`/admin/spaces/${encodeURIComponent(initial.code)}`);
      }
      router.refresh();
      return;
    }
    setErrs(d.fields ?? { form: d.error ?? "Try again in a moment." });
  }

  const nErr = Object.keys(errs).filter((k) => k !== "form").length;
  const floorOpts = [...new Set([...floors, (floors.at(-1) ?? 0) + 1, Number(f.floor) || 1])].sort((a, b) => a - b);
  return (
    <div className="content" style={{ maxWidth: 820, padding: 0 }}>
      <div className="ph"><div><h1>{mode === "new" ? "Add Unit" : `Edit Unit ${initial.code}`}</h1>
        <p>{mode === "new" ? <>New units start as Available. </> : null}Fields marked <span className="req">*</span> are required.</p></div></div>
      <FixSummary n={nErr} what={mode === "new" ? "The unit wasn't saved." : "The changes weren't saved."} />
      {errs.form && <div className="alert a-error" role="alert"><div><b>Not saved</b>{errs.form}</div></div>}
      <form className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 18 }} noValidate onSubmit={submit}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="field"><label htmlFor="uc">Unit code<span className="req" aria-hidden="true">*</span></label>
            <input id="uc" className={`input ${errs.code ? "is-err" : ""}`} aria-invalid={!!errs.code} value={f.code} disabled={mode === "edit"} onChange={(e) => set("code", e.target.value)} />
            <FieldError msg={errs.code} /></div>
          <div className="field"><label htmlFor="fl">Floor<span className="req" aria-hidden="true">*</span></label>
            <select id="fl" className={`input ${errs.floor ? "is-err" : ""}`} value={f.floor} onChange={(e) => set("floor", e.target.value)}>
              {floorOpts.map((n) => <option key={n} value={String(n)}>Floor {n}</option>)}</select><FieldError msg={errs.floor} /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="field"><label htmlFor="sz">Size (m²)<span className="req" aria-hidden="true">*</span></label>
            <input id="sz" className={`input ${errs.size ? "is-err" : ""}`} aria-invalid={!!errs.size} inputMode="decimal" value={f.size} onChange={(e) => set("size", e.target.value)} /><FieldError msg={errs.size} /></div>
          <div className="field"><label htmlFor="rn">Base rent (₱ / month)<span className="req" aria-hidden="true">*</span></label>
            <input id="rn" className={`input ${errs.rent ? "is-err" : ""}`} aria-invalid={!!errs.rent} inputMode="decimal" value={f.rent} onChange={(e) => set("rent", e.target.value)} /><FieldError msg={errs.rent} /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="field"><label htmlFor="ty">Unit type<span className="req" aria-hidden="true">*</span></label>
            <select id="ty" className={`input ${errs.type ? "is-err" : ""}`} value={f.type} onChange={(e) => set("type", e.target.value)}>
              <option value="stall">Stall</option><option value="kiosk">Kiosk</option><option value="shop">Shop</option><option value="office">Office</option></select><FieldError msg={errs.type} /></div>
          <div className="field"><label htmlFor="st">{mode === "new" ? "Initial status" : "Status"}</label>
            <select id="st" className="input" disabled><option>{status}</option></select>
            <span className="help">{mode === "new" ? "Becomes Occupied when a vendor is assigned." : "Changes when a vendor is assigned or the lease ends."}</span></div>
        </div>
        <div className="field"><label htmlFor="ds">Location / description</label>
          <textarea id="ds" className={`input ${errs.location ? "is-err" : ""}`} placeholder="e.g. East wing, near main entrance" maxLength={300} value={f.location} onChange={(e) => set("location", e.target.value)} />
          <FieldError msg={errs.location} /><span className="help" style={{ textAlign: "right" }}>{f.location.length} / 300</span></div>
        <div className="field"><span className="flabel">Utilities</span><div style={{ display: "flex", gap: 20 }}>
          <label className="check"><input type="checkbox" checked={f.utilities.includes("water")} onChange={() => toggleUtil("water")} />Water</label>
          <label className="check"><input type="checkbox" checked={f.utilities.includes("power")} onChange={() => toggleUtil("power")} />Power</label>
          <label className="check"><input type="checkbox" checked={f.utilities.includes("gas")} onChange={() => toggleUtil("gas")} />Gas line</label></div></div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, borderTop: "1px solid #F1F5F9", paddingTop: 16 }}>
          <Link className="btn btn-secondary" href={mode === "new" ? "/admin/spaces" : `/admin/spaces/${encodeURIComponent(initial.code)}`}>Cancel</Link>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy && <span className="spin" />}Save Unit</button></div>
      </form>
    </div>
  );
}

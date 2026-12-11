"use client";
// Screen AQ documents list: result per document, re-upload for each Needs fix item, Resubmit (03 5.15 steps 5 to 7).
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toaster";
import { fileProblem } from "@/lib/apply-rules";
import { CameraCapture, type CameraKind } from "../CameraCapture";

// Identity photos are retaken with the camera only.
const CAM: Record<string, CameraKind> = { selfie_with_id: "selfie", government_id: "id-front", government_id_back: "id-back" };

type D = { type: string; label: string; fixId: number | null; status: string; reasons: string[]; note: string | null; newFile: string | null; reviewedLabel: string | null };

export function StatusDocs({ docs, maxMb, fixMode }: { docs: D[]; maxMb: number; fixMode: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [tries, setTries] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState("");
  const [cam, setCam] = useState<D | null>(null);

  async function upload(d: D, file: File) {
    setTries((t) => ({ ...t, [d.type]: (t[d.type] ?? 0) + 1 }));
    const pre = fileProblem(file.name, file.size, maxMb);
    if (pre) { setErr((e) => ({ ...e, [d.type]: pre })); return; }
    setBusy(d.type);
    const fd = new FormData(); fd.set("file", file);
    const r = await fetch("/api/apply/upload", { method: "POST", body: fd }).catch(() => null);
    const u = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setBusy(""); setErr((e) => ({ ...e, [d.type]: u.error ?? "The upload didn't finish. Check your connection and try again." })); return; }
    const a = await fetch(`/api/applications/mine/documents/${d.fixId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: u.key }) }).catch(() => null);
    const ad = a ? await a.json().catch(() => ({})) : {};
    setBusy("");
    if (!a?.ok) { setErr((e) => ({ ...e, [d.type]: ad.error ?? "The upload didn't finish. Try again." })); return; }
    setErr((e) => ({ ...e, [d.type]: "" }));
    router.refresh();
  }

  const accepted = docs.filter((d) => d.status === "accepted").length;
  const left = docs.filter((d) => d.status === "fix").length;
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      {cam && <CameraCapture kind={CAM[cam.type]} onClose={() => setCam(null)} onPhoto={(f) => void upload(cam, f)} />}
      <div className="card-h"><h2>Documents</h2><span className={`badge ${accepted === docs.length ? "b-green" : "b-yellow"}`}>{accepted} of {docs.length} accepted</span></div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {docs.map((d) => {
          const needs = fixMode && d.status === "fix";
          const [st, badge, ico] = d.status === "accepted" ? ["Accepted", "b-green", "ico-green"] : needs ? ["Needs fix", "b-red", "ico-red"]
            : d.status === "ready" && fixMode ? ["Ready to resubmit", "b-blue", "ico-blue"] : d.status === "missing" ? ["Not uploaded", "b-gray", "ico-slate"] : ["In review", "b-yellow", "ico-yellow"];
          return (
            <div key={d.type} data-doc={d.type} style={{ padding: "16px 20px", borderBottom: "1px solid #F1F5F9", display: "flex", flexDirection: "column", gap: 10, background: needs ? "#FFFBFB" : "#fff" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <span className={`ico ${ico}`} style={{ width: 34, height: 34 }}><Icon name="file" size="sm" /></span>
                <b style={{ flex: 1, minWidth: 200, color: "#1E293B" }}>{d.label}</b><span className={`badge ${badge}`}><span className="dot" />{st}</span></div>
              {d.status === "accepted" && <span className="okmsg">Accepted{d.reviewedLabel ? ` ${d.reviewedLabel}` : ""} · matched your details</span>}
              {d.status === "ready" && fixMode && d.newFile && <span className="okmsg">{d.newFile} · PDF, PNG or JPEG under {maxMb} MB · checks passed</span>}
              {needs && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "12px 14px", borderRadius: 10, background: "#FEF2F2", border: "1px solid #FECACA" }}>
                  <b style={{ color: "#991B1B", fontSize: 13 }}>Why it was sent back</b>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{d.reasons.map((r) => <span key={r} className="badge b-red" style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>{r}</span>)}</div>
                  {d.note && <span className="small" style={{ color: "#7F1D1D" }}>Note from staff: &quot;{d.note}&quot;</span>}
                  <input ref={(el) => { refs.current[d.type] = el; }} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" aria-label={`New file for ${d.label}`}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(d, f); }} />
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    {CAM[d.type]
                      ? <><button className="btn btn-primary btn-sm" type="button" disabled={busy === d.type} onClick={() => setCam(d)}><Icon name="camera" size="sm" />{tries[d.type] ? "Try again" : d.type === "selfie_with_id" ? "Take a new selfie" : "Take a new photo"}</button>
                          <span className="small muted">Taken with your camera</span></>
                      : <><button className="btn btn-primary btn-sm" type="button" disabled={busy === d.type} onClick={() => refs.current[d.type]?.click()}>{tries[d.type] ? "Try again" : "Upload a new file"}</button>
                          <span className="small muted">PDF, PNG or JPEG · {maxMb} MB max · we check readability right away</span></>}</div>
                  {err[d.type] && <span className="err">{err[d.type]}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {fixMode && (
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12, padding: "16px 20px", flexWrap: "wrap" }}>
          <span className="small" style={{ color: "#854D0E" }}>{left ? "Upload a new file for every item marked Needs fix to resubmit." : "Everything is ready."}</span>
          <button className="btn btn-primary" type="button" disabled={left > 0 || busy !== ""} onClick={async () => {
            setBusy("resubmit");
            const r = await fetch("/api/applications/mine/resubmit", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
            const d = r ? await r.json().catch(() => ({})) : {};
            setBusy("");
            if (!r?.ok) { toast({ kind: "error", title: "Not resubmitted", body: d.error }); return; }
            router.refresh();
          }}>Resubmit for review</button>
        </div>
      )}
    </section>
  );
}

// Screen AJ, Application review (03 5.7, 5.12, 5.14, 5.15). Compliance Officer and Admin.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Live } from "@/components/Live";
import { getApplication, registryLabel, reviewDocs } from "@/lib/applications";
import { DOC_LABEL, DOC_PREVIEW, docChecks, docFields } from "@/lib/application-docs";
import { BUSINESS_TYPES } from "@/lib/apply-rules";
import { q } from "@/lib/db";
import { signedFileUrl } from "@/lib/files";
import { requirePage } from "@/lib/guard";
import { EditDetails } from "@/components/EditDetails";
import { shortName } from "@/lib/rbac";
import { banMatch, compareWithRecord, duplicateMatch, registrySize } from "@/lib/registry";
import { clock, mediumDate } from "@/lib/time";
import { ReviewClient, type ClientDoc } from "./ReviewClient";

export const metadata = { title: "RentTrack — Application Review" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(`/compliance/applications/${id}`);
  const a = await getApplication(id);
  if (!a) notFound();
  const docs = await reviewDocs(a);
  // The footer shows the duplicate and ban result itself, whatever the decision was.
  const [label] = await registryLabel({ ...a, status: "pending_verification" });
  const size = await registrySize();
  // Submitted vs on record, for the vendor the duplicate or ban check matched.
  const hit = a.check_result === "matches_banned" || a.status === "blocked" ? await banMatch(a)
    : a.check_result === "possible_duplicate" ? await duplicateMatch({ owner_name: a.owner_name, owner_birthdate: a.owner_birthdate, email: a.email, mobile: a.mobile }) : null;
  const compare = hit?.vendorId ? { vendorId: hit.vendorId, banned: !("why" in hit), rows: await compareWithRecord(a, hit.vendorId) } : null;
  const reasons = await q<{ code: string; scope: string; label: string; needs_note: boolean }>(
    "SELECT code, scope, label, needs_note FROM rejection_reasons WHERE scope IN ('document','application') ORDER BY scope, ctid");
  const ocr = process.env.OCR_ENABLED === "true";

  const client: ClientDoc[] = docs.map((d) => ({
    ref: d.id ? { docId: d.id } : { missing: d.docType },
    key: d.id ? String(d.id) : `missing-${d.docType}`,
    type: d.docType, label: DOC_LABEL[d.docType], preview: DOC_PREVIEW[d.docType], fileName: d.fileName,
    url: d.id && d.fileKey ? signedFileUrl(d.id) : null, hasFile: !!d.fileKey,
    status: d.status === "accepted" ? "accepted" : d.status === "more_info_needed" ? "fix" : d.checklist?.city ? "city" : d.status === "missing" ? "missing" : "pending",
    fixReasons: d.fixReasons, note: d.staffNote,
    checks: docChecks(d.docType, a.mobile),
    checked: d.status === "accepted" ? (d.checklist?.checks ?? []) : [],
    fields: d.matches.length
      ? d.matches.map((m) => ({ f: m.field, typed: m.typed ?? "n/a", read: m.read, result: m.result, score: m.score }))
      : (d.fileKey ? docFields(d.docType, a).map(([f, typed]) => ({ f, typed, read: null, result: "unread", score: 0 })) : []),
  }));

  // The other side of the selfie check: the ID photo.
  const idDoc = client.find((d) => d.type === "government_id");
  const typeLabel = BUSINESS_TYPES.find((b) => b.value === a.business_type)?.label ?? a.business_type;
  const sub = new Date(a.submitted_at);
  const statusText = a.status === "verified" ? `Verified · vendor ${a.vendor_id}` : a.status === "more_info_needed" ? "More Info Needed · sent back"
    : a.status === "rejected" ? "Rejected" : a.status === "blocked" ? "Blocked" : "Pending Verification";
  const statusBadge = ({ verified: "b-green", more_info_needed: "b-orange", rejected: "b-gray", blocked: "b-red" } as Record<string, string>)[a.status] ?? "b-yellow";

  return (
    <AppShell user={user} active="/compliance/applications">
      <div className="ph"><div>
        <span className="small muted"><Link href="/compliance/applications">Applications</Link> / {a.id}</span>
        <h1 style={{ marginTop: 4 }}>{a.business_name}</h1>
        <p>{a.owner_name} · {typeLabel} · {a.registration}{a.preferred_unit ? ` · wants Unit ${a.preferred_unit}` : ""} · submitted {mediumDate(sub)}, {clock(sub)}
          {["pending_verification", "more_info_needed", "blocked"].includes(a.status) && <> · <Live kind="waiting" value={a.resubmitted_at ?? a.submitted_at} className="lower" /></>}</p>
      </div><div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {["compliance_officer", "system_admin"].includes(user.role) && ["pending_verification", "more_info_needed"].includes(a.status) &&
          <EditDetails endpoint={`/api/applications/${encodeURIComponent(a.id)}/details`} who="the applicant" hasLogin={a.user_id != null}
            initial={{ business_name: a.business_name, owner_name: a.owner_name, owner_birthdate: a.owner_birthdate ?? "", id_type: a.id_type ?? "PhilSys National ID",
              id_number: a.id_number ?? "", registration_no: a.registration_no ?? "", tin: a.tin ?? "", email: a.email ?? "", mobile: a.mobile ?? "" }} />}
        <span className={`badge ${statusBadge}`}><span className="dot" />{statusText}</span></div></div>
      <ReviewClient
        app={{ id: a.id, status: a.status, vendorId: a.vendor_id, checkResult: a.check_result, ownerFirst: a.owner_name.split(/\s+/)[0], reason: a.decision_reason }}
        docs={client} idUrl={idDoc?.url ?? null} viewer={shortName(user.fullName)} ocr={ocr}
        registry={{ label, vendors: size.vendors, bans: size.bans, clean: a.check_result === "no_match" && a.status !== "blocked" }} compare={compare}
        docReasons={reasons.filter((r) => r.scope === "document").map((r) => ({ code: r.code, label: r.code === "other_doc" ? "Other (explain in the note)" : r.label, needsNote: r.needs_note }))}
        appReasons={reasons.filter((r) => r.scope === "application").map((r) => ({ code: r.code, label: r.label, needsNote: r.needs_note }))}
      />
    </AppShell>
  );
}

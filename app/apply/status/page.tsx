// Screen AQ, Track my application (03 5.15 steps 5 to 8, 08 D9). The applicant sees only their own application.
// A blocked application shows only the generic message; the word "banned" is never shown (CLAUDE.md).
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PublicHeader } from "@/components/PublicHeader";
import { applicantDocs, latestApplicationOf } from "@/lib/applications";
import { DOC_LABEL } from "@/lib/application-docs";
import { maxUploadMb } from "@/lib/files";
import { requirePage } from "@/lib/guard";
import { setting } from "@/lib/settings";
import { mediumDate, shortDate } from "@/lib/time";
import { StatusDocs } from "./StatusDocs";

export const metadata = { title: "RentTrack — Your application" };
export const dynamic = "force-dynamic";

function Tile({ bg, label, children }: { bg: string; label: string; children: React.ReactNode }) {
  return (
    <div className="bt" style={{ background: bg, color: "#FFFFFF", borderRadius: 18 }}>
      <span className="orb" style={{ width: 220, height: 220, right: -70, top: -90, background: "rgba(255,255,255,.09)" }} />
      <div className="row"><span className="lb">{label}</span></div>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 6 }}>{children}</div>
    </div>
  );
}

export default async function Page() {
  const user = await requirePage("/apply/status");
  const a = await latestApplicationOf(user.userId);
  const page = (body: React.ReactNode) => (
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <PublicHeader />
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px 20px 64px", display: "flex", flexDirection: "column", gap: 20 }}>{body}</main>
    </div>
  );
  if (!a) {
    return page(<><h1 style={{ fontSize: 28 }}>Your application</h1>
      <div className="card card-b"><p className="muted">You have no application yet. <Link href="/apply">Apply as a vendor</Link></p></div></>);
  }
  const docs = await applicantDocs(a);
  const fixLeft = docs.filter((d) => d.status === "fix").length;
  const reviewed = docs.map((d) => d.reviewedAt).filter(Boolean).sort().pop() ?? null;
  const retention = await setting("rejected_application_retention_days");
  const [reasonLabel, ...noteParts] = (a.decision_reason ?? "").split(". ");
  const staffNote = noteParts.join(". ");

  return page(
    <>
      <div><span className="small muted">Application {a.id} · {a.business_name}</span><h1 style={{ fontSize: 28, marginTop: 4 }}>Your application</h1></div>

      {a.status === "more_info_needed" && (
        <Tile bg="#B91C1C" label="Action needed">
          <div className="mid">{fixLeft ? `${fixLeft} ${fixLeft === 1 ? "document" : "documents"} to fix` : "All fixes uploaded"}</div>
          <span className="sub">Staff reviewed your documents{reviewed ? ` on ${shortDate(reviewed)}` : ""}. Fix the items below, then resubmit. Accepted documents stay accepted, so you only redo what&apos;s listed.</span>
        </Tile>
      )}
      {a.status === "pending_verification" && (a.resubmitted_at
        ? <div className="alert a-success" role="status"><Icon name="check" /><div><b>Resubmitted</b>Your fixed documents are back in the review queue. We&apos;ll post the result on this page and in your notifications, usually within 1 to 2 working days.</div></div>
        : <div className="alert a-info"><Icon name="info" /><div><b>In review</b>Submitted {shortDate(a.submitted_at)}. Staff usually finish within 1 to 3 working days. No action needed from you.</div></div>)}
      {a.status === "blocked" && (
        <div className="alert a-warn" role="alert"><Icon name="info" /><div><b>We can&apos;t continue this application online</b>Please visit the property office with your valid ID. Staff will help you complete your application in person.</div></div>
      )}

      {(a.status === "more_info_needed" || a.status === "pending_verification") && (
        <StatusDocs maxMb={maxUploadMb()} fixMode={a.status === "more_info_needed"}
          docs={docs.map((d) => ({ ...d, label: DOC_LABEL[d.type], reviewedLabel: d.reviewedAt ? shortDate(d.reviewedAt) : null }))} />
      )}

      {a.status === "rejected" && (
        <>
          <Tile bg="#0F172A" label="Application not approved">
            <div className="mid" style={{ fontSize: 26 }}>{reasonLabel}</div>
            {staffNote && <span className="sub">Note from staff: &quot;{staffNote}&quot;</span>}
          </Tile>
          <section className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 12 }}><h3>You can apply again</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>Your login, email and mobile number are kept, so you skip step 1.</li><li>Fix the reason above before you upload again.</li>
              <li>Documents from this application are deleted after {retention} days.</li></ul>
            <Link className="btn btn-primary" href="/apply" style={{ alignSelf: "flex-start" }}>Start a new application</Link></section>
        </>
      )}

      {a.status === "verified" && (
        <>
          <Tile bg="#15803D" label="Verified">
            <div className="big">{a.vendor_id}</div>
            <span className="sub">Your vendor ID. Your login is now a vendor account. The leasing office will contact you about {a.preferred_unit ? `Unit ${a.preferred_unit}` : "a unit"} and the lease signing.</span>
          </Tile>
          <Link className="btn btn-primary" href="/portal" style={{ alignSelf: "flex-start" }}>Go to the vendor portal</Link>
          <span className="small muted">Verified {a.decided_at ? mediumDate(a.decided_at) : ""}</span>
        </>
      )}
    </>,
  );
}

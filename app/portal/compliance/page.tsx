// Permit-Upload.dc.html, Permit Compliance (03 5.1, 5.11, 7.3, 10.9, 10.12). The vendor uploads a permit for their own
// record only; the status card and the document history come from their permits.
import { AppShell } from "@/components/AppShell";
import { q, q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { VENDOR_PERMIT_STATUS } from "@/lib/permit-rules";
import { quotaMessage, uploadQuota, vendorOfUser, vendorPermits, type PermitRow } from "@/lib/permits";
import { mediumDate, todayISO } from "@/lib/time";
import { PermitUploadClient, type HistoryItem, type StatusCard } from "./PermitUploadClient";

export const metadata = { title: "RentTrack — Permit Compliance" };

function statusCard(list: PermitRow[], due: string | null): StatusCard {
  const newest = list[0];
  if (newest && ["pending_review", "city_verification"].includes(newest.live_status)) {
    return { cls: "a-warn", title: "Pending Review", text: "Your submitted permit is awaiting administration approval. You will be notified once reviewed." };
  }
  const valid = list.filter((p) => ["approved", "expiring"].includes(p.live_status)).sort((a, b) => b.expires_on.localeCompare(a.expires_on))[0];
  if (valid?.live_status === "expiring") {
    return { cls: "a-warn", title: "Permit expiring soon", text: `Permit ${valid.permit_no} expires on ${mediumDate(valid.expires_on)}. Upload your renewal before then.`, expires: valid.expires_on };
  }
  if (valid) return { cls: "a-success", title: "Permit approved", text: `Permit ${valid.permit_no} is valid until ${mediumDate(valid.expires_on)}.` };
  const title = "Action needed — no valid permit";
  if (!newest) {
    return { cls: "a-error", title, text: due ? `Your unit was assigned on condition that your permit follows. Upload it by ${mediumDate(due)}.` : "There is no permit on file. Upload a current permit to stay compliant." };
  }
  if (newest.live_status === "rejected") {
    return { cls: "a-error", title, text: list.some((p) => p.live_status === "expired")
      ? "Your last permit was rejected and the previous one expired. Upload a current permit to stay compliant."
      : "Your last permit was rejected. Upload a current permit to stay compliant." };
  }
  return { cls: "a-error", title, text: `Your permit expired on ${mediumDate(newest.expires_on)}. Upload a current permit to stay compliant.` };
}

export default async function Page() {
  const user = await requirePage("/portal/compliance");
  const v = await vendorOfUser(user.userId);
  const list = v ? await vendorPermits(v.id) : [];
  const reasons = Object.fromEntries((await q<{ code: string; label: string }>("SELECT code, label FROM rejection_reasons")).map((r) => [r.code, r.label]));
  const due = v ? (await q1<{ d: string | null }>("SELECT MIN(permit_due)::text AS d FROM leases WHERE vendor_id = $1 AND status = 'conditional'", [v.id]))?.d ?? null : null;
  const quota = v ? await uploadQuota(v.id) : { left: 0, nextAt: null };
  const history: HistoryItem[] = list.map((p) => {
    const [status, cls] = VENDOR_PERMIT_STATUS[p.live_status] ?? [p.live_status, "b-gray"];
    const why = p.live_status === "rejected" && (p.reject_reason || p.review_note)
      ? [reasons[p.reject_reason ?? ""] ?? p.reject_reason, p.review_note].filter(Boolean).join(". ") : null;
    return { id: p.id, name: p.file_name ?? `Permit ${p.permit_no}`, date: mediumDate(p.uploaded_at), status, cls, why };
  });
  return (
    <AppShell user={user} active="/portal/compliance">
      <PermitUploadClient
        vendor={v ? { business: v.business_name, owner: v.owner_name } : null}
        today={todayISO()} status={statusCard(list, due)} history={history}
        quota={{ left: quota.left, blocked: quota.left <= 0 ? quotaMessage(quota.nextAt) : null }}
      />
    </AppShell>
  );
}

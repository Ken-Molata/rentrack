// Screen AL, My Standing (03 10.4, 10.8; 08 D13, D18). The vendor's own violations only.
import { AppShell } from "@/components/AppShell";
import { q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { vendorBalance } from "@/lib/ledger";
import { setting } from "@/lib/settings";
import { VSTATUS, VTYPE_LABEL } from "@/lib/standing-rules";
import { thresholds, vendorLevel, vendorViolations } from "@/lib/violations";
import { StandingClient, type StandingItem } from "./StandingClient";

export const metadata = { title: "RentTrack — My Standing" };

export default async function Page() {
  const user = await requirePage("/portal/standing");
  const vid = user.vendorId!;
  const v = await q1<{ business_name: string; standing: string; final_warning_ack: string | null }>(
    "SELECT business_name, standing, final_warning_ack FROM vendors WHERE id = $1", [vid]);
  const lv = await vendorLevel(vid);
  const t = await thresholds();
  const windowDays = await setting("dispute_window_days");
  const bal = await vendorBalance(vid);
  const pen = await q1<{ n: string }>(
    `SELECT COALESCE(SUM(unpaid), 0) AS n FROM v_overdue WHERE vendor_id = $1 AND charge_type = 'late_penalty'`, [vid]);
  const rows = await vendorViolations(vid);
  // Staff notes and who recorded it stay on the staff side (03 10.13 step 4).
  const items: StandingItem[] = rows.filter((r) => r.status !== "expired").map((r) => ({
    id: r.id, type: VTYPE_LABEL[r.vtype] ?? r.vtype, detail: r.description, status: VSTATUS[r.status][0], badge: VSTATUS[r.status][1],
    at: r.recorded_at,
    dispute: r.dispute_id ? { text: r.explanation ?? "", filedAt: r.filed_at!, decision: r.decision as "upheld" | "removed" | null, reason: r.decision_reason, decidedAt: r.decided_at, proof: r.dispute_file } : null,
  }));
  const level = v?.standing === "suspended" ? "suspended" : lv.level;
  const mustAck = v?.standing !== "suspended" && lv.level === "final_warning" && !v?.final_warning_ack;
  return (
    <AppShell user={user} active="/portal/standing">
      <StandingClient
        name={v?.business_name ?? ""} count={lv.count} limit={t.termination} level={level} ack={v?.final_warning_ack ?? null} mustAck={mustAck}
        windowDays={windowDays} items={items} balance={Number(bal.balance)} penalty={Number(pen?.n ?? 0)}
      />
    </AppShell>
  );
}

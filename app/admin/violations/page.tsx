// Screen AK, Violations & Standing (03 10.1 to 10.8). Property Manager, Compliance Officer, System Administrator.
// Recording: PM, Compliance, Admin. Suspend, lift and dispute decisions: PM and Admin. Terminate: Admin only.
import { AppShell } from "@/components/AppShell";
import { q } from "@/lib/db";
import { signedFileUrl } from "@/lib/files";
import { requirePage } from "@/lib/guard";
import { peso } from "@/lib/money";
import { ROLE_LABEL, shortName, type Role } from "@/lib/rbac";
import { setting } from "@/lib/settings";
import { STAFF_STANDING, VSTATUS, VTYPE_LABEL } from "@/lib/standing-rules";
import { allViolations, banFor, recordableVendors, staffVendors, thresholds, vendorLevel, vendorViolations } from "@/lib/violations";
import { ViolationsClient, type SelItem, type VendorLine } from "./ViolationsClient";

export const metadata = { title: "RentTrack — Violations" };

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const user = await requirePage("/admin/violations");
  const sp = await searchParams;
  const t = await thresholds();
  const months = await setting("violation_window_months");
  const vendors = await staffVendors();

  const lines: VendorLine[] = vendors.map((v) => {
    const key = v.standing === "suspended" || v.standing === "banned" ? v.standing : v.level;
    const [label, badge, color] = STAFF_STANDING[key];
    const count = v.standing === "banned" ? t.termination : v.count;
    return { id: v.id, name: v.name, unit: v.unit ? `Unit ${v.unit}` : "No unit", count, label, badge, color, key,
      bal: peso(v.balance), lift: v.lift, unpaid90: v.unpaid90 };
  });
  // Most urgent first: termination, suspension, suspended, final warning, warning, banned last.
  const order = ["termination_recommended", "suspension_recommended", "suspended", "final_warning", "warning", "good", "banned"];
  lines.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key) || b.count - a.count || a.id.localeCompare(b.id));
  const sel = lines.find((l) => l.id === sp.v) ?? lines[0] ?? null;

  let items: SelItem[] = [];
  if (sel) {
    const rows = await vendorViolations(sel.id);
    const now = Date.now();
    items = rows.filter((r) => r.status !== "expired").map((r) => ({
      id: r.id, type: VTYPE_LABEL[r.vtype] ?? r.vtype, detail: r.description, status: VSTATUS[r.status][0], badge: VSTATUS[r.status][1],
      active: r.status === "active",
      by: `Recorded by ${r.source === "system" || !r.recorded_by_name ? "System" : `${shortName(r.recorded_by_name)}, ${ROLE_LABEL[r.recorded_by_role as Role] ?? r.recorded_by_role}`}`,
      at: r.recorded_at, photo: r.has_file ? { name: r.file_name ?? "photo", url: signedFileUrl(r.id, now, "violation") } : null,
      dispute: r.dispute_id ? {
        id: r.dispute_id, text: r.explanation ?? "", filedAt: r.filed_at!, decision: r.decision, reason: r.decision_reason,
        proof: r.dispute_file ? { name: r.dispute_file, url: signedFileUrl(r.dispute_id, now, "dispute") } : null,
      } : null,
    }));
    if (sel.key === "banned") {
      const b = await banFor(sel.id);
      if (b) items.unshift({ id: 0, type: "Terminated", detail: b.reason, status: "Banned", badge: "b-gray", active: false,
        by: `Recorded by ${b.banned_by_name ? `${shortName(b.banned_by_name)}, System Administrator` : "System"}`, at: b.banned_at, photo: null, dispute: null });
    }
  }

  // Bento (screen AK).
  const all = await allViolations();
  const inWindow = all.filter((v) => v.status === "active" && Date.now() - new Date(v.recorded_at).getTime() < months * 30.44 * 86400000);
  const byMonth = await q<{ m: string; n: number }>(
    `SELECT to_char(date_trunc('month', recorded_at), 'YYYY-MM') AS m, COUNT(*)::int AS n FROM violations
      WHERE status = 'active' AND recorded_at > date_trunc('month', NOW()) - interval '6 months' GROUP BY 1`);
  const spark: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    spark.push(byMonth.find((b) => b.m === key)?.n ?? 0);
  }
  const pending = all.filter((v) => v.dispute_id && !v.decision);
  const firstPending = pending.sort((a, b) => a.filed_at!.localeCompare(b.filed_at!))[0];
  const recommend = lines.filter((l) => l.key === "suspension_recommended");

  // Record-a-violation form: vendors with their current count.
  const recordable = await recordableVendors();
  for (const r of recordable) r.count = (await vendorLevel(r.id)).count;

  const can = (roles: Role[]) => roles.includes(user.role);
  return (
    <AppShell user={user} active="/admin/violations">
      <ViolationsClient
        lines={lines} sel={sel} items={items} limit={t.termination}
        bento={{
          active: inWindow.length, vendors: new Set(inWindow.map((v) => v.vendor_id)).size, spark,
          staff: inWindow.filter((v) => v.source === "staff").length, system: inWindow.filter((v) => v.source === "system").length,
          recommend: recommend.map((r) => r.name), disputes: pending.length,
          firstDispute: firstPending ? { vendor: lines.find((l) => l.id === firstPending.vendor_id)?.name ?? firstPending.vendor_id, filedAt: firstPending.filed_at! } : null,
          suspended: lines.filter((l) => l.key === "suspended").length, banned: lines.filter((l) => l.key === "banned").length,
        }}
        recordable={recordable}
        perms={{ record: can(["property_manager", "compliance_officer", "system_admin"]), suspend: can(["property_manager", "system_admin"]),
          decide: can(["property_manager", "system_admin"]), terminate: can(["system_admin"]) }}
      />
    </AppShell>
  );
}

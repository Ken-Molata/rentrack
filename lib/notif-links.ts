// Where a notification opens (03 7.4 step 3, 9.1 step 3). The table stores no link, so it follows from the
// category, the title and the reader's role; a staff link is used only if the role's menu has that page.
// Pure: safe in the browser.
import { NAV, type Role } from "./rbac";

const VENDOR: Record<string, string> = {
  payment: "/portal/ledger", permit: "/portal/compliance", violation: "/portal/standing", lease: "/portal", application: "/portal", security: "/portal/profile",
};
const VENDOR_PROOF = /proof|reserv|unit reserved|released/i;

const STAFF: Record<string, string[]> = {
  permit: ["/admin/compliance"],
  application: ["/compliance/applications"],
  payment: ["/finance/proofs", "/admin/payments"],
  violation: ["/admin/violations"],
  security: ["/admin/health", "/admin/users"],
  lease: ["/admin/leases", "/admin/spaces"],
};

export function notificationHref(role: Role, n: { category: string; title: string }): string {
  if (role === "vendor") return n.category === "payment" && VENDOR_PROOF.test(n.title) ? "/portal/payments" : VENDOR[n.category] ?? "/portal";
  const items = NAV[role]?.items.map((i) => i.href) ?? [];
  let wanted = STAFF[n.category] ?? [];
  if (n.category === "payment" && !/proof/i.test(n.title)) wanted = ["/admin/payments", "/finance/proofs"];
  return wanted.find((h) => items.includes(h)) ?? items[0] ?? "/";
}

export type NotifTab = { k: string; label: string; cats?: string[] };
export const VENDOR_TABS: NotifTab[] = [
  { k: "all", label: "All" }, { k: "unread", label: "Unread" }, { k: "payments", label: "Payments", cats: ["payment"] }, { k: "permits", label: "Permits", cats: ["permit"] },
];
export const STAFF_TABS: NotifTab[] = [
  { k: "all", label: "All" }, { k: "unread", label: "Unread" }, { k: "permits", label: "Permits", cats: ["permit"] },
  { k: "payments", label: "Payments", cats: ["payment"] }, { k: "security", label: "Security", cats: ["security"] },
];

/** Icon tone by category and title (HF-Notifications, HF-Vendor-Notifications). */
export function notificationTone(n: { category: string; title: string }): { ico: string; icon: string } {
  const t = n.title.toLowerCase();
  if (n.category === "security" || /overdue|reject|expired|suspend|locked|termination|final warning|blocked|not approved|released/.test(t)) return { ico: "ico-red", icon: "alert" };
  if (/accepted|approved|verified|removed|lifted|recorded ·|payment recorded/.test(t)) return { ico: "ico-green", icon: "check" };
  if (/posted|invoice|charge|reserved|submitted|sent/.test(t)) return { ico: "ico-blue", icon: "info" };
  return { ico: "ico-yellow", icon: "warn" };
}

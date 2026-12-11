// Roles, landing pages, menus and route rules (03 1.2, 2.1 step 7, 05-SCREEN-MAP).
// Every page and API handler checks these on the server (03 1.3 rule 1).

export type Role =
  | "system_admin" | "property_manager" | "leasing_officer" | "finance_officer" | "compliance_officer"
  | "vendor" | "applicant" | "owner" | "auditor" | "facilities" | "front_desk";

export const ROLE_LABEL: Record<Role, string> = {
  system_admin: "System Administrator",
  property_manager: "Property Manager",
  leasing_officer: "Leasing Officer",
  finance_officer: "Finance Officer",
  compliance_officer: "Compliance Officer",
  vendor: "Vendor",
  applicant: "Applicant",
  owner: "Property Owner",
  auditor: "Internal Auditor",
  facilities: "Facilities Officer",
  front_desk: "Front Desk",
};

export const LANDING: Record<Role, string> = {
  system_admin: "/admin",
  property_manager: "/pm",
  leasing_officer: "/leasing",
  finance_officer: "/finance",
  compliance_officer: "/compliance",
  vendor: "/portal",
  applicant: "/apply/status", // 08 D9
  owner: "/executive",
  auditor: "/audit",
  facilities: "/facilities",
  front_desk: "/frontdesk",
};

const STAFF: Role[] = ["system_admin", "property_manager", "leasing_officer", "finance_officer", "compliance_officer"];
const PHASE2: Role[] = ["owner", "auditor", "facilities", "front_desk"];
const A: Role = "system_admin";

type Rule = { prefix: string; exact?: boolean; match?: RegExp; roles: Role[]; page: string };

// Most specific first. The System Administrator can open every staff page ("Nothing is hidden", 03 1.2).
export const ROUTES: Rule[] = [
  { prefix: "/admin/spaces/new", roles: [A, "property_manager"], page: "Add Unit" },
  { prefix: "/admin/spaces", match: /^\/admin\/spaces\/[^/]+\/edit$/, roles: [A, "property_manager"], page: "Edit Unit" },
  { prefix: "/admin/spaces", roles: [A, "property_manager", "leasing_officer"], page: "Space Allocation" },
  { prefix: "/admin/leases", roles: [A, "property_manager", "leasing_officer"], page: "Leases" },
  { prefix: "/admin/ledger", roles: [A, "finance_officer", "property_manager"], page: "Ledger & Billing" },
  { prefix: "/admin/billing", roles: [A, "finance_officer"], page: "Rent & Dues" },
  { prefix: "/admin/payments", roles: [A, "finance_officer"], page: "Payments" },
  { prefix: "/admin/compliance", roles: [A, "compliance_officer", "property_manager"], page: "Compliance Review" },
  { prefix: "/admin/violations", roles: [A, "property_manager", "compliance_officer"], page: "Violations" },
  { prefix: "/admin/vendors", roles: [A, "property_manager", "compliance_officer", "leasing_officer"], page: "Tenants & Vendors" },
  { prefix: "/admin/users", roles: [A], page: "User Management" },
  { prefix: "/admin/settings", roles: [A], page: "Settings" },
  { prefix: "/admin/health", roles: [A], page: "System Health" },
  { prefix: "/admin/reports", roles: [A, "property_manager", "finance_officer", "compliance_officer", "owner", "auditor"], page: "Reports" },
  { prefix: "/admin/notifications", roles: STAFF, page: "Notifications" },
  { prefix: "/admin", exact: true, roles: [A], page: "Admin Dashboard" },
  { prefix: "/admin", roles: [A], page: "Administration" },
  { prefix: "/finance/proofs", roles: [A, "finance_officer"], page: "Proofs & Reservations" },
  { prefix: "/finance", roles: [A, "finance_officer"], page: "Finance Dashboard" },
  { prefix: "/compliance/applications", roles: [A, "compliance_officer"], page: "Applications" },
  { prefix: "/compliance", roles: [A, "compliance_officer"], page: "Compliance Dashboard" },
  { prefix: "/pm", roles: [A, "property_manager"], page: "Property Overview" },
  { prefix: "/leasing", roles: [A, "leasing_officer"], page: "Leasing Dashboard" },
  { prefix: "/account", roles: [...STAFF, ...PHASE2], page: "My Profile" },
  { prefix: "/portal", roles: ["vendor"], page: "Vendor Portal" },
  { prefix: "/apply/status", roles: ["applicant", "vendor"], page: "Application Status" },
  { prefix: "/executive", roles: [A, "owner"], page: "Executive Summary" },
  { prefix: "/audit", roles: [A, "auditor"], page: "Audit Trail" },
  { prefix: "/facilities", roles: [A, "facilities"], page: "Assigned Spaces" },
  { prefix: "/frontdesk", roles: [A, "front_desk"], page: "Vendor Lookup" },
];

export function ruleFor(path: string): Rule | null {
  for (const r of ROUTES) {
    if (r.match) { if (r.match.test(path)) return r; continue; }
    if (r.exact ? path === r.prefix : path === r.prefix || path.startsWith(r.prefix + "/")) return r;
  }
  return null;
}

export function canOpen(role: Role, path: string): boolean {
  const r = ruleFor(path);
  return !!r && r.roles.includes(role);
}

export function pageName(path: string): string {
  return ruleFor(path)?.page ?? "this page";
}

/** A `next` redirect target is used only if it is a local path the role may open (03 2.1 step 9). */
export function safeNext(role: Role, next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  const path = next.split(/[?#]/)[0];
  return canOpen(role, path) ? next : null;
}

export type NavItem = { label: string; href: string; count?: string };
export type NavConfig = { title: string; items: NavItem[] };

// Menus copied from the newest screens of each role. Items added for pages the role owns but the older
// dashboard screens do not list are recorded in docs/DECISIONS.md.
export const NAV: Record<Role, NavConfig> = {
  system_admin: {
    title: "Main menu",
    items: [
      { label: "Dashboard", href: "/admin" },
      { label: "Space Allocation", href: "/admin/spaces" },
      { label: "Tenants & Vendors", href: "/admin/vendors" },
      { label: "Applications", href: "/compliance/applications", count: "applications" },
      { label: "Leases", href: "/admin/leases" },
      { label: "Rent & Dues", href: "/admin/billing" },
      { label: "Payments", href: "/admin/payments" },
      { label: "Proofs & Reservations", href: "/finance/proofs", count: "proofs" },
      { label: "Ledger", href: "/admin/ledger" },
      { label: "Compliance", href: "/admin/compliance", count: "permits" },
      { label: "Violations", href: "/admin/violations", count: "violations" },
      { label: "Reports", href: "/admin/reports" },
      { label: "Users & Audit", href: "/admin/users" },
      { label: "System Health", href: "/admin/health" },
      { label: "Settings", href: "/admin/settings" },
    ],
  },
  property_manager: {
    title: "Property Manager",
    items: [
      { label: "Dashboard", href: "/pm" },
      { label: "Space Allocation", href: "/admin/spaces" },
      { label: "Tenants & Vendors", href: "/admin/vendors" },
      { label: "Leases", href: "/admin/leases" },
      { label: "Compliance (view)", href: "/admin/compliance" },
      { label: "Violations", href: "/admin/violations", count: "violations" },
      { label: "Reports", href: "/admin/reports" },
    ],
  },
  leasing_officer: {
    title: "Leasing Officer",
    items: [
      { label: "Dashboard", href: "/leasing" },
      { label: "Space Allocation", href: "/admin/spaces" },
      { label: "Leases", href: "/admin/leases" },
      { label: "Tenants & Vendors", href: "/admin/vendors" },
    ],
  },
  finance_officer: {
    title: "Finance Officer",
    items: [
      { label: "Dashboard", href: "/finance" },
      { label: "Rent & Dues", href: "/admin/billing" },
      { label: "Payments", href: "/admin/payments" },
      { label: "Proofs & Reservations", href: "/finance/proofs", count: "proofs" },
      { label: "Ledger", href: "/admin/ledger" },
      { label: "Reports", href: "/admin/reports" },
    ],
  },
  compliance_officer: {
    title: "Compliance Officer",
    items: [
      { label: "Dashboard", href: "/compliance" },
      { label: "Review Queue", href: "/admin/compliance", count: "permits" },
      { label: "Applications", href: "/compliance/applications", count: "applications" },
      { label: "Violations", href: "/admin/violations", count: "violations" },
      { label: "Vendors (view)", href: "/admin/vendors" },
      { label: "Reports", href: "/admin/reports" },
    ],
  },
  vendor: {
    title: "Vendor menu",
    items: [
      { label: "Dashboard", href: "/portal" },
      { label: "My Ledger", href: "/portal/ledger" },
      { label: "Payments & Proofs", href: "/portal/payments" },
      { label: "Permit Compliance", href: "/portal/compliance" },
      { label: "My Standing", href: "/portal/standing" },
      { label: "Notifications", href: "/portal/notifications", count: "unread" },
      { label: "My Profile", href: "/portal/profile" },
    ],
  },
  applicant: { title: "Applicant", items: [{ label: "Dashboard", href: "/apply/status" }] },
  owner: { title: "Owner · read-only", items: [{ label: "Summary", href: "/executive" }, { label: "Reports", href: "/admin/reports" }] },
  auditor: { title: "Auditor · read-only", items: [{ label: "Audit Trail", href: "/audit" }, { label: "Reports", href: "/admin/reports" }] },
  facilities: { title: "Facilities · read-only", items: [{ label: "Assigned Spaces", href: "/facilities" }] },
  front_desk: { title: "Front desk · read-only", items: [{ label: "Vendor Lookup", href: "/frontdesk" }] },
};

/** Display name used in the top bar and the welcome toast: "A. Reyes" for people, business name for vendors. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName;
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

export function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z\s]/g, " ").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? "")).toUpperCase();
}

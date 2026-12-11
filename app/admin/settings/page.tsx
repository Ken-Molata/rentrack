// Screen T / AN, Settings. System Administrator. M7 builds the Violations & Verification tab (screen AN);
// Billing and Security store numbers (SettingsTab); General, Notifications and Backups are information only.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/guard";
import { allSettings } from "@/lib/settings";
import { TAB_FIELDS, VIOLATION_KEYS } from "@/lib/settings-rules";
import { SettingsTab } from "./SettingsTab";
import { SettingsViolations } from "./SettingsViolations";

export const metadata = { title: "RentTrack — Settings" };

const TABS = [["general", "General"], ["billing", "Billing"], ["security", "Security"], ["violations", "Violations & Verification"], ["notifications", "Notifications"], ["backups", "Backups"]] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("/admin/settings");
  const tab = (await searchParams).tab ?? "violations";
  const all = await allSettings();
  const values = Object.fromEntries(VIOLATION_KEYS.map((f) => [f.key, all[f.key] ?? ""]));
  const nav = (
    <nav className="tabs" aria-label="Settings sections">
      {TABS.map(([k, label]) => <Link key={k} href={`/admin/settings?tab=${k}`} className={k === tab ? "on" : undefined} aria-current={k === tab ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
  return (
    <AppShell user={user} active="/admin/settings">
      {tab === "violations" ? <SettingsViolations values={values} nav={nav} /> : TAB_FIELDS[tab] ? (
        <SettingsTab fields={TAB_FIELDS[tab]} values={Object.fromEntries(TAB_FIELDS[tab].map((f) => [f.key, all[f.key] ?? ""]))} nav={nav} title={tab === "billing" ? "Billing" : "Security"} />
      ) : (
        <>
          <div className="ph"><div><h1>Settings</h1><p>Changes apply to the next nightly check, billing run or application. Saving asks for your password again, and every change is audited.</p></div></div>
          <section className="card" style={{ overflow: "hidden" }}>{nav}<div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {tab === "general" && <><h3>General</h3><p className="small">Property: <b>{all.property_name}</b> · time zone Asia/Manila · currency PHP.</p><p className="small muted">The property name is set by the system owner.</p></>}
            {tab === "notifications" && <><h3>Notifications</h3><p className="small">In-app notifications are always on. Permit reminders go out 30, 7 and 1 days before expiry, payment reminders 3 days before the due date, overdue notices on days 1, 7 and 15. Security alerts can&apos;t be muted.</p></>}
            {tab === "backups" && <><h3>Backups</h3><p className="small">The database is backed up by the hosting provider (Neon keeps a restore history). The ledger and audit log are append-only.</p></>}
          </div></section>
        </>
      )}
    </AppShell>
  );
}

// Screen T / AN, Settings. System Administrator. M7 builds the Violations & Verification tab (screen AN);
// the other tabs are built with screen T in milestone M9.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/guard";
import { allSettings } from "@/lib/settings";
import { VIOLATION_KEYS } from "@/lib/settings-rules";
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
      {tab === "violations" ? <SettingsViolations values={values} nav={nav} /> : (
        <>
          <div className="ph"><div><h1>Settings</h1><p>Changes apply to the next nightly check, billing run or application. Saving asks for your password again, and every change is audited.</p></div></div>
          <section className="card" style={{ overflow: "hidden" }}>{nav}<div className="card-b"><p className="muted">This tab is built in milestone M9.</p></div></section>
        </>
      )}
    </AppShell>
  );
}

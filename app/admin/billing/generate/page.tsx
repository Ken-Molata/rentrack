// Screen P, Generate Invoices (03 4.2). Admin and Finance.
import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/guard";
import { todayISO } from "@/lib/time";
import { GenerateWizard } from "./GenerateWizard";

export const metadata = { title: "RentTrack — Generate Invoices" };

export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const user = await requirePage("/admin/billing/generate");
  const sp = await searchParams;
  const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.period ?? "") ? sp.period! : todayISO().slice(0, 7);
  return <AppShell user={user} active="/admin/billing"><GenerateWizard initialPeriod={period} /></AppShell>;
}

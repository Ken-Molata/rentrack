// Screen AH, Apply as a vendor (03 5.6). Public. "Apply for Unit X" on /units links here with ?unit=.
// A logged-in applicant whose last application was rejected applies again with the same login and skips step 1
// (03 5.15 step 8); one with an application still in review is sent to its status page.
import { redirect } from "next/navigation";
import { PublicHeader } from "@/components/PublicHeader";
import { latestApplicationOf } from "@/lib/applications";
import { maxUploadMb } from "@/lib/files";
import { readSession } from "@/lib/session";
import { todayISO } from "@/lib/time";
import { publicUnits } from "@/lib/units";
import { ApplyClient } from "./ApplyClient";

export const metadata = { title: "RentTrack — Apply as a vendor" };
export const dynamic = "force-dynamic";

const peso = (n: number) => `₱${n.toLocaleString("en-PH")}`;

export default async function Page({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const { unit } = await searchParams;
  const { user } = await readSession();
  let skipAccount = false, prefillName = "";
  if (user?.role === "vendor") redirect("/portal");
  if (user?.role === "applicant") {
    const last = await latestApplicationOf(user.userId);
    if (last && last.status !== "rejected") redirect("/apply/status");
    skipAccount = true;
    prefillName = last?.owner_name ?? user.fullName;
  }
  const staff = !!user && user.role !== "applicant";
  const units = (await publicUnits()).filter((u) => u.state === "open")
    .map((u) => ({ code: u.code, label: `Unit ${u.code} · ${u.type} · ${u.size} m² · ${peso(u.rent)}/mo` }));
  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <PublicHeader />
      <main style={{ maxWidth: 880, margin: "0 auto", padding: "32px 20px 64px", display: "flex", flexDirection: "column", gap: 20 }}>
        <ApplyClient today={todayISO()} units={units} maxMb={maxUploadMb()} preUnit={unit ?? ""} skipAccount={skipAccount} prefillName={prefillName} staff={staff} />
      </main>
    </div>
  );
}

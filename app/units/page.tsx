// Screen AP, public unit listing (03 5.16). No login. Never shows tenant names, balances or permit status.
import { PublicHeader } from "@/components/PublicHeader";
import type { PublicUnit } from "@/lib/public-units";
import { settingText } from "@/lib/settings";
import { publicUnits } from "@/lib/units";
import { UnitsClient } from "./UnitsClient";

export const metadata = { title: "RentTrack — Available units" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const units: PublicUnit[] = (await publicUnits()).map(({ state: _s, ...u }) => u);
  const property = await settingText("property_name");
  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <PublicHeader />
      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 20px 64px", display: "flex", flexDirection: "column", gap: 22 }}>
        <UnitsClient units={units} property={property} />
      </main>
    </div>
  );
}

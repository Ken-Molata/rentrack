// Screen AP, public unit listing (03 5.16). No login. Never shows tenant names, balances or permit status.
import { PublicHeader } from "@/components/PublicHeader";
import type { PublicUnit } from "@/lib/public-units";
import { settingText } from "@/lib/settings";
import { allUnits, TYPE_LABEL } from "@/lib/units";
import { UnitsClient } from "./UnitsClient";

export const metadata = { title: "RentTrack — Available units" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const rows = await allUnits(); // archived units are hidden
  const units: PublicUnit[] = rows.map((u) => ({
    code: u.code, floor: u.floor, size: Number(u.size_m2), rent: Number(u.base_rent), type: TYPE_LABEL[u.unit_type] ?? u.unit_type,
    loc: u.location ?? "", utilities: u.utilities, ends: u.lease_end, endsEarly: !!u.end_reason,
    hold: u.res_status ? u.hold_until : null, holdFixed: u.res_status === "proof_in_review" || u.res_status === "confirmed",
    manualOccupied: !u.lease_id && (u.status === "occupied" || u.status === "reserved"),
  }));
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

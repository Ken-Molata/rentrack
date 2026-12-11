// Vendor-Ledger.dc.html, My Ledger (03 7.2). The vendor's own statement, read-only.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { Statement } from "@/components/ledger/Statement";
import { PrintButton } from "@/components/PrintButton";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { statement } from "@/lib/ledger";
import { mediumDate, todayISO } from "@/lib/time";

export const metadata = { title: "RentTrack — My Ledger" };

export default async function Page() {
  const user = await requirePage("/portal/ledger");
  const vid = user.vendorId!;
  const units = (await q<{ unit_code: string }>("SELECT unit_code FROM leases WHERE vendor_id = $1 AND status IN ('active','conditional','ending') ORDER BY unit_code", [vid])).map((r) => r.unit_code).join(", ") || null;
  const st = await statement(vid, units ? `Unit ${units}` : null);
  return (
    <AppShell user={user} active="/portal/ledger">
      <div className="ph"><div><h1>My Ledger</h1><p>Read-only statement. Contact the Finance Office if an entry looks wrong.</p></div><PrintButton label="Download statement (PDF)" /></div>
      <Statement {...st} asOf={mediumDate(todayISO())} unit={units} />
      <div className="no-print" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))", gap: 20 }}>
        <div className="card card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}><div style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="ico ico-blue"><Icon name="info" /></span><h3>How to pay</h3></div>
          <p className="small">RentTrack doesn&apos;t take payments online. Pay the property office directly, then upload a photo of your official receipt under <Link href="/portal/payments">Payments</Link> with the OR or reference number. Finance checks it against the receipt and posts it to your ledger, usually within 1 business day.</p></div>
      </div>
    </AppShell>
  );
}

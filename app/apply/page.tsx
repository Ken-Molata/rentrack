// STUB: replaced in milestone M4 (screen AH, 03 5.6). Public; "Apply for Unit X" on /units links here with ?unit=.
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";

export const metadata = { title: "RentTrack — Apply as a vendor" };

export default async function Page({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const { unit } = await searchParams;
  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <PublicHeader />
      <main style={{ maxWidth: 820, margin: "0 auto", padding: "32px 20px 64px", display: "flex", flexDirection: "column", gap: 22 }}>
        <div className="ph"><div><h1>Apply as a vendor</h1>{unit && <p>Unit {unit} selected.</p>}</div></div>
        <div className="card card-b"><p className="muted">This screen is built in milestone M4. <Link href="/units">Back to available units</Link></p></div>
      </main>
    </div>
  );
}

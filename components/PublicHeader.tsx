// Header of the public pages (HF-Units, HF-Apply, HF-Application-Status).
import Link from "next/link";
import { Icon } from "./Icon";

export function PublicHeader() {
  return (
    <header style={{ background: "#fff", borderBottom: "1px solid #E2E8F0", padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
      <Link href="/units" className="brand" style={{ color: "#0F172A", padding: 0, textDecoration: "none" }}><div className="logo"><Icon name="building" /></div>Rent<span style={{ color: "#2563EB" }}>Track</span></Link>
      <nav style={{ display: "flex", gap: 18, alignItems: "center", fontSize: 14 }}>
        <Link href="/units">Available units</Link><Link href="/apply">Apply</Link><Link href="/apply/status">Track my application</Link><Link href="/login">Log in</Link>
      </nav>
    </header>
  );
}

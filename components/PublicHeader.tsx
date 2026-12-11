// Header of the public pages (HF-Units, HF-Apply, HF-Application-Status).
import Link from "next/link";
import { Icon } from "./Icon";

export function PublicHeader() {
  return (
    <header className="pub-head">
      <Link href="/units" className="brand" style={{ color: "#0F172A", padding: 0, textDecoration: "none" }}><div className="logo"><Icon name="building" /></div>Rent<span style={{ color: "#2563EB" }}>Track</span></Link>
      <nav>
        <Link href="/units">Available units</Link><Link href="/apply">Apply</Link><Link href="/apply/status">Track my application</Link>
      </nav>
      <Link href="/login" className="btn btn-secondary pub-login">Log in</Link>
    </header>
  );
}

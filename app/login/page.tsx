import { redirect } from "next/navigation";
import { AuthAside } from "@/components/auth/AuthAside";
import { LANDING, safeNext } from "@/lib/rbac";
import { readSession } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "RentTrack — Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user } = await readSession();
  if (user) redirect(safeNext(user.role, sp.next) ?? LANDING[user.role]);
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexWrap: "wrap", background: "#F8FAFC" }}>
      <AuthAside />
      <main style={{ flex: "999 1 520px", display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 24px" }}>
        <div style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 24 }}>
          <LoginForm next={sp.next ?? ""} expired={sp.expired === "1"} loggedOut={sp.loggedout === "1"} reset={sp.reset === "1"} />
          <p className="small muted" style={{ textAlign: "center" }}>
            Looking for a stall or shop? <a href="/units">See available units</a> and <a href="/apply">apply online</a>.
          </p>
        </div>
      </main>
    </div>
  );
}

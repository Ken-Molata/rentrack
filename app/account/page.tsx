// Screen U, /account (03 2.4).
import { AppShell } from "@/components/AppShell";
import { ChangePassword } from "@/components/account/ChangePassword";
import { Sessions } from "@/components/account/Sessions";
import { activeSessions } from "@/lib/account";
import { q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { initials, ROLE_LABEL } from "@/lib/rbac";
import { setting } from "@/lib/settings";
import { ProfileForm } from "./ProfileForm";

export const metadata = { title: "RentTrack — My Profile" };

export default async function AccountPage() {
  const user = await requirePage("/account");
  const me = await q1<{ full_name: string; email: string; mobile: string | null }>("SELECT full_name, email, mobile FROM users WHERE id = $1", [user.userId]);
  const sessions = await activeSessions(user.userId, user.sessionId);
  return (
    <AppShell user={user} active="/account">
      <div className="ph"><div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        <span className="avatar" style={{ width: 56, height: 56, fontSize: 18 }}>{initials(me!.full_name)}</span>
        <div><h1>My Profile</h1><p>{me!.email} · {ROLE_LABEL[user.role]}</p></div></div></div>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>Profile</h2></div>
          <ProfileForm fullName={me!.full_name} email={me!.email} mobile={me!.mobile ?? ""} role={ROLE_LABEL[user.role]} /></section>
        <section className="card" id="password"><div className="card-h"><h2>Change password</h2></div>
          <ChangePassword minLength={await setting("password_min_length")} layout="stack" /></section>
      </div>
      <Sessions rows={sessions} />
    </AppShell>
  );
}

import Link from "next/link";
import { AuthCardPage } from "@/components/auth/AuthAside";
import { Icon } from "@/components/Icon";
import { findValidToken } from "@/lib/reset";
import { setting } from "@/lib/settings";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "RentTrack — Set a new password" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = (await searchParams).token ?? "";
  const valid = await findValidToken(token);
  if (!valid) {
    return (
      <AuthCardPage>
        <div className="card" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
          <span className="ico ico-red" style={{ width: 52, height: 52, borderRadius: "50%" }}><Icon name="xcircle" size="lg" /></span>
          <h2>This link is no longer valid</h2>
          <p className="small muted" style={{ fontSize: 13 }}>Reset links expire after 30 minutes or once they&apos;ve been used.</p>
          <Link className="btn btn-primary btn-block" href="/forgot-password">Request a new link</Link>
        </div>
      </AuthCardPage>
    );
  }
  return <ResetForm token={token} minLength={await setting("password_min_length")} />;
}

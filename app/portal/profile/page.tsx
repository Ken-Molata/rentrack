// Screen AA, /portal/profile (03 7.5, 2.4).
import { AppShell } from "@/components/AppShell";
import { ChangePassword } from "@/components/account/ChangePassword";
import { Icon } from "@/components/Icon";
import { q1 } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { setting } from "@/lib/settings";
import { mediumDate } from "@/lib/time";
import { ContactForm } from "./ContactForm";

export const metadata = { title: "RentTrack — My Profile" };

export default async function VendorProfile() {
  const user = await requirePage("/portal/profile");
  const v = await q1<{ business_name: string; id: string; full_name: string; email: string; mobile: string | null; email_reminders: boolean;
    unit_code: string | null; floor: number | null; start_date: string | null; end_date: string | null }>(
    `SELECT v.business_name, v.id, u.full_name, u.email, u.mobile, u.email_reminders,
            l.unit_code, un.floor, l.start_date, l.end_date
       FROM vendors v JOIN users u ON u.id = v.user_id
       LEFT JOIN LATERAL (SELECT * FROM leases WHERE vendor_id = v.id AND status IN ('active','conditional','ending')
                          ORDER BY start_date DESC LIMIT 1) l ON TRUE
       LEFT JOIN units un ON un.code = l.unit_code
      WHERE v.user_id = $1`,
    [user.userId],
  );
  return (
    <AppShell user={user} active="/portal/profile">
      <div className="ph"><div><h1>My Profile</h1><p>Business details are managed by the property office.</p></div></div>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>Business</h2><span className="badge b-gray">Read-only</span></div>
          <div className="card-b" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <dl className="kv">
              <dt>Business name</dt><dd>{v?.business_name}</dd>
              <dt>Vendor ID</dt><dd>{v?.id}</dd>
              <dt>Unit</dt><dd>{v?.unit_code ? `${v.unit_code} · Floor ${v.floor}` : "—"}</dd>
              <dt>Lease</dt><dd>{v?.start_date ? `${mediumDate(v.start_date)} → ${mediumDate(v.end_date!)}` : "—"}</dd>
              <dt>Login email</dt><dd>{v?.email}</dd>
            </dl>
            <div className="alert a-info"><Icon name="info" /><div>Need to change these? Contact the property office. Changes are made by staff and logged.</div></div>
          </div></section>
        <section className="card"><div className="card-h"><h2>Contact</h2></div>
          <ContactForm contactPerson={v?.full_name ?? ""} mobile={v?.mobile ?? ""} emailReminders={v?.email_reminders ?? true} /></section>
      </div>
      <section className="card" id="password"><div className="card-h"><h2>Change password</h2></div>
        <ChangePassword minLength={await setting("password_min_length")} layout="grid" /></section>
    </AppShell>
  );
}

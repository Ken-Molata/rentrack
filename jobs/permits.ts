// Permit expiry check (nightly, 2:00 AM) and permit reminders (03 5.5, 9.2; 01 section 8). Both are idempotent.
import { audit } from "../lib/audit";
import { tx } from "../lib/db";
import { notify, notifyRole } from "../lib/notify";
import { addDays, calendarDays, mediumDate, plural, todayISO } from "../lib/time";

/** 03 5.5: approved permits past their date become Expired and the vendor is flagged; missing permits are counted. */
export async function runPermitExpiry(today = todayISO()) {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:permit-expiry'))");
    // Keep the stored status in step with the date (the screens read the live status from v_permit_status).
    const soon = await c.query(
      "UPDATE permits SET status = 'expiring' WHERE status = 'approved' AND expires_on >= $1::date AND expires_on <= $1::date + 30", [today]);
    const gone = (await c.query<{ id: number; vendor_id: string; permit_no: string; expires_on: string; user_id: number | null; business_name: string }>(
      `UPDATE permits p SET status = 'expired' FROM vendors v
        WHERE v.id = p.vendor_id AND p.status IN ('approved','expiring') AND p.expires_on < $1::date
        RETURNING p.id, p.vendor_id, p.permit_no, p.expires_on, v.user_id, v.business_name`, [today])).rows;
    let flagged = 0;
    for (const p of gone) {
      await audit({ actorId: null, action: "PERMIT_EXPIRED", entity: `permit ${p.id}`, after: { vendor: p.vendor_id, expires_on: p.expires_on } }, c);
      // Flag the vendor only if no other valid permit covers them (for example an approved renewal).
      const covered = (await c.query(
        "SELECT 1 FROM permits WHERE vendor_id = $1 AND status IN ('approved','expiring') AND expires_on >= $2::date", [p.vendor_id, today])).rowCount;
      if (covered) continue;
      flagged++;
      if (p.user_id) await notify(p.user_id, "permit", "Permit expired", `Your business permit ${p.permit_no} expired on ${mediumDate(p.expires_on)}. Upload a current permit.`, c);
      await notifyRole("compliance_officer", "permit", "Permit expired", `${p.vendor_id} · ${p.business_name}: permit ${p.permit_no} expired on ${mediumDate(p.expires_on)}.`, c);
    }
    const missing = (await c.query(
      `SELECT v.id FROM vendors v
        WHERE EXISTS (SELECT 1 FROM leases l WHERE l.vendor_id = v.id AND l.status IN ('active','conditional','ending'))
          AND NOT EXISTS (SELECT 1 FROM permits p WHERE p.vendor_id = v.id AND p.status <> 'rejected')`)).rowCount ?? 0;
    await notifyRole("compliance_officer", "permit", "Nightly check complete",
      `Nightly check complete. ${plural(flagged, "permit")} flagged as expired.`, c);
    const result = { expired: gone.length, flagged, expiring: soon.rowCount ?? 0, missing, date: today };
    await audit({ actorId: null, action: "JOB_PERMIT_EXPIRY", entity: "permits", after: result }, c);
    return result;
  });
}

const STEPS = [30, 7, 1];

/** 03 5.5 step 1.1, 9.2: reminders 30, 7 and 1 days before a vendor's current permit expires, once each. If several
 *  steps were missed, one notice covers them. Each step is remembered in the audit log. */
export async function runPermitReminders(today = todayISO()) {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:permit-reminders'))");
    const rows = (await c.query<{ id: number; vendor_id: string; permit_no: string; expires_on: string; user_id: number | null }>(
      `SELECT p.id, p.vendor_id, p.permit_no, p.expires_on, v.user_id FROM permits p JOIN vendors v ON v.id = p.vendor_id
        WHERE p.status IN ('approved','expiring') AND p.expires_on >= $1::date AND p.expires_on <= $2::date
          AND NOT EXISTS (SELECT 1 FROM permits n WHERE n.vendor_id = p.vendor_id AND n.status IN ('approved','expiring') AND n.expires_on > p.expires_on)
        ORDER BY p.expires_on`, [today, addDays(today, STEPS[0])])).rows;
    let sent = 0;
    for (const p of rows) {
      if (!p.user_id) continue;
      const left = calendarDays(today, p.expires_on);
      const due = STEPS.filter((s) => left <= s);
      const done = new Set((await c.query<{ entity: string }>(
        "SELECT entity FROM audit_log WHERE action = 'PERMIT_REMINDER' AND entity LIKE $1", [`permit ${p.id} day %`])).rows.map((r) => r.entity));
      const fresh = due.filter((s) => !done.has(`permit ${p.id} day ${s}`));
      if (!fresh.length) continue;
      const when = left === 0 ? "today" : `in ${plural(left, "day")}`;
      await notify(p.user_id, "permit", "Permit expiring", `Your business permit ${p.permit_no} expires ${when} (${mediumDate(p.expires_on)}). Upload your renewal.`, c);
      for (const s of fresh) await audit({ actorId: null, action: "PERMIT_REMINDER", entity: `permit ${p.id} day ${s}`, after: { vendor: p.vendor_id, days_left: left } }, c);
      sent++;
    }
    const result = { reminders: sent, date: today };
    await audit({ actorId: null, action: "JOB_PERMIT_REMINDERS", entity: "permits", after: result }, c);
    return result;
  });
}

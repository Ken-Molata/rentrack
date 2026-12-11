// Overdue, penalty and violation check (03 4.6, 10.1 step 1.1, 10.3; 01 section 8). Daily, idempotent.
//  - Base rent still unpaid after the grace days gets a 3% penalty of the unpaid base rent, once per period,
//    and one late-payment violation per vendor per billing month.
//  - Every `penalty_repeat_days` after the first penalty, another 3% on the base rent still unpaid
//    (period "2026-11 #2", "#3", ...; the seed's unique key allows one row per type and period).
//  - Overdue reminders on day 1, 7 and 15 after the due date (in-app). Each step is recorded in the audit log;
//    if several steps were missed, one notice covers them.
//  - Only vendors with an open lease are penalized and reminded. A terminated vendor's balance stays as it is
//    (the seed's V-066 has one penalty per period and none after its lease was terminated).
import { audit } from "../lib/audit";
import { tx } from "../lib/db";
import { basePeriod, chargesWithUnpaid, periodLabel } from "../lib/ledger";
import { peso } from "../lib/money";
import { notify } from "../lib/notify";
import { setting } from "../lib/settings";
import { calendarDays, mediumDate, shortDate, todayISO } from "../lib/time";
import { recordViolation } from "../lib/violations";

const MONTH = (p: string) => periodLabel(p, true).split(" ")[0];
const STEPS = [1, 7, 15];

export async function runOverdue(today = todayISO()) {
  const pct = await setting("late_penalty_pct");
  const grace = await setting("grace_days");
  const every = await setting("penalty_repeat_days");
  return tx(async (c) => {
    // One run at a time, so a second run the same day sees the first run's rows.
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:overdue'))");
    const all = await chargesWithUnpaid(null, c);
    const open = new Set((await c.query<{ vendor_id: string }>(
      "SELECT DISTINCT vendor_id FROM leases WHERE status IN ('active','conditional','ending')")).rows.map((r) => r.vendor_id));
    const vendors = [...new Set(all.map((x) => x.vendor_id))].filter((v) => open.has(v));
    let penalties = 0, violations = 0, reminders = 0;
    for (const vid of vendors) {
      const mine = all.filter((x) => x.vendor_id === vid);
      const user = (await c.query<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = $1", [vid])).rows[0]?.user_id ?? null;
      // Penalties per billing period, from that period's base rent.
      for (const rent of mine.filter((x) => x.charge_type === "base_rent" && Number(x.unpaid) > 0)) {
        const late = calendarDays(rent.due_date, today);
        if (late <= grace) continue;
        const pens = mine.filter((x) => x.charge_type === "late_penalty" && basePeriod(x.period) === rent.period)
          .sort((a, b) => a.posted_at.localeCompare(b.posted_at));
        // The k-th penalty is due `every` days after the first; post every one that is due (a missed day catches up).
        const wanted = pens.length ? 1 + Math.floor(calendarDays(todayISO(pens[0].posted_at), today) / every) : 1;
        for (let k = pens.length + 1; k <= wanted; k++) {
          const amount = Math.round(Number(rent.unpaid) * pct) / 100;
          if (!(amount > 0)) break;
          const period = k === 1 ? rent.period : `${rent.period} #${k}`;
          const ins = await c.query(
            `INSERT INTO charges (vendor_id, charge_type, period, due_date, amount, posted_by, posted_at, description)
             VALUES ($1, 'late_penalty', $2, $3, $4, NULL, NOW(), $5) ON CONFLICT DO NOTHING RETURNING id`,
            [vid, period, today, amount, `${pct}% of unpaid ${MONTH(rent.period)} base rent ${peso(rent.unpaid)}${k > 1 ? `, still unpaid ${late} days after the due date` : ""}`]);
          if (!ins.rowCount) continue;
          penalties++;
          await audit({ actorId: null, action: "PENALTY_POSTED", entity: `${vid} ${period}`, after: { amount, base: Number(rent.unpaid), pct, nth: k } }, c);
          // One late-payment violation per vendor per billing month (10.1 step 1.1). Its notice also tells the
          // vendor about the penalty (HF-Mirror-States 10), so the penalty gets its own notice only otherwise.
          let told = false;
          if (k === 1) {
            const exists = (await c.query(
              `SELECT 1 FROM violations WHERE vendor_id = $1 AND vtype = 'late_payment' AND source = 'system'
                  AND to_char(recorded_at, 'YYYY-MM') = to_char($2::date, 'YYYY-MM')`, [vid, rent.due_date])).rowCount;
            if (!exists) {
              await recordViolation(c, { vendorId: vid, vtype: "late_payment", source: "system", actorId: null,
                description: `${MONTH(rent.period)} rent unpaid after grace days; ${pct}% penalty ${peso(amount)} posted`,
                detail: `${MONTH(rent.period)} rent is past its grace days. A ${peso(amount)} penalty was added.` });
              violations++; told = true;
            }
          }
          if (user && !told) await notify(user, "payment", "Late penalty posted", `${pct}% penalty ${peso(amount)} added for unpaid ${MONTH(rent.period)} rent`, c);
        }
      }
      // Overdue reminders, day 1, 7 and 15 (4.6 step 1.4).
      if (user) {
        for (const ch of mine.filter((x) => Number(x.unpaid) > 0 && x.charge_type !== "late_penalty")) {
          const late = calendarDays(ch.due_date, today);
          const due = STEPS.filter((st) => late >= st);
          if (!due.length) continue;
          const done = new Set((await c.query<{ entity: string }>(
            "SELECT entity FROM audit_log WHERE action = 'OVERDUE_REMINDER' AND entity LIKE $1", [`charge ${ch.id} day %`])).rows.map((r) => r.entity));
          const fresh = due.filter((st) => !done.has(`charge ${ch.id} day ${st}`));
          if (!fresh.length) continue;
          const body = `${MONTH(basePeriod(ch.period))} ${ch.charge_type === "base_rent" ? "base rent" : ch.charge_type.replace("_", " ")} ${peso(ch.unpaid)} was due ${mediumDate(ch.due_date)}. Please pay the property office and upload your receipt.`;
          await notify(user, "payment", "Payment overdue", body, c);
          for (const st of fresh) await audit({ actorId: null, action: "OVERDUE_REMINDER", entity: `charge ${ch.id} day ${st}`, after: { vendor: vid, days_late: late } }, c);
          reminders++;
        }
      }
    }
    const result = { penalties, violations, reminders, date: today };
    await audit({ actorId: null, action: "JOB_OVERDUE", entity: "charges", after: result }, c);
    return result;
  });
}

/** Payment due reminder, 3 days before each due date (4.6 step 1.1). */
export async function runPaymentReminders(today = todayISO()) {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('job:payment-reminders'))");
    const all = await chargesWithUnpaid(null, c);
    let sent = 0;
    for (const ch of all.filter((x) => Number(x.unpaid) > 0 && x.charge_type !== "late_penalty")) {
      const left = calendarDays(today, ch.due_date);
      if (left < 0 || left > 3) continue;
      const user = (await c.query<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = $1", [ch.vendor_id])).rows[0]?.user_id;
      if (!user) continue;
      const body = `${MONTH(basePeriod(ch.period))} ${ch.charge_type === "base_rent" ? "base rent" : ch.charge_type.replace("_", " ")} ${peso(ch.unpaid)} is due ${shortDate(ch.due_date, today)}.`;
      const dup = (await c.query("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Payment due' AND body = $2", [user, body])).rowCount;
      if (dup) continue;
      await notify(user, "payment", "Payment due", body, c);
      sent++;
    }
    const result = { reminders: sent, date: today };
    await audit({ actorId: null, action: "JOB_PAYMENT_REMINDERS", entity: "charges", after: result }, c);
    return result;
  });
}

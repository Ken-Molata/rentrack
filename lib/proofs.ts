// Proof of payment (03 4.9) and its effect on reservation holds (4.8 steps 4 to 6). Vendors pay outside the app and
// upload the receipt; Finance accepts it (posting a payment, append-only) or rejects it with a preset reason.
// Server only.
import type { PoolClient } from "pg";
import { audit } from "./audit";
import { bump } from "./counters";
import { pool, q, q1, tx } from "./db";
import { storeUpload } from "./files";
import { LeaseError } from "./leases";
import { chargesWithUnpaid, periodLabel, vendorBalance } from "./ledger";
import { peso } from "./money";
import { notify, notifyRole } from "./notify";
import { PURPOSE_LABEL, proofErrors, type ProofForm, type ProofOption, type ProofPurpose } from "./proof-rules";
import { stamp } from "./reservations";
import { mediumDate, shortDate, todayISO } from "./time";
import { LIVE_RESERVATION } from "./units";

type Actor = { userId: number; ip: string };

export type ProofRow = {
  id: number; vendor_id: string; purpose: ProofPurpose; reservation_id: number | null; amount: string; paid_on: string; reference: string;
  file_key: string; file_name: string | null; vendor_note: string | null; status: "pending" | "accepted" | "rejected"; reject_reason: string | null;
  staff_note: string | null; reviewed_by: number | null; reviewed_at: string | null; payment_id: number | null; submitted_at: string;
  business_name: string; unit_code: string | null; has_file: boolean; size_bytes: number | null; reason_label: string | null;
};

const SELECT = `SELECT p.*, v.business_name, r.unit_code, (s.key IS NOT NULL) AS has_file, s.size_bytes, rr.label AS reason_label
  FROM payment_proofs p JOIN vendors v ON v.id = p.vendor_id LEFT JOIN reservations r ON r.id = p.reservation_id
  LEFT JOIN stored_files s ON s.key = p.file_key LEFT JOIN rejection_reasons rr ON rr.code = p.reject_reason`;

export async function vendorProofs(vendorId: string): Promise<ProofRow[]> {
  return q<ProofRow>(`${SELECT} WHERE p.vendor_id = $1 ORDER BY p.submitted_at DESC, p.id DESC`, [vendorId]);
}

export async function getProof(id: number): Promise<ProofRow | null> {
  return q1<ProofRow>(`${SELECT} WHERE p.id = $1`, [id]);
}

/** Queue for screen AS: pending first (oldest first), then decided (newest first). */
export async function proofQueue(): Promise<ProofRow[]> {
  return q<ProofRow>(`${SELECT} ORDER BY (p.status = 'pending') DESC,
    CASE WHEN p.status = 'pending' THEN p.submitted_at END ASC, COALESCE(p.reviewed_at::timestamptz, p.submitted_at) DESC LIMIT 200`);
}

export const proofWhat = (p: { purpose: ProofPurpose; unit_code?: string | null }) =>
  p.purpose === "reservation_fee" && p.unit_code ? `Reservation fee · Unit ${p.unit_code}` : PURPOSE_LABEL[p.purpose];

/** "Payment for" choices (screen AR): the live reservation fee, the oldest unpaid rent and penalty, other. */
export async function proofOptions(vendorId: string): Promise<ProofOption[]> {
  const opts: ProofOption[] = [];
  const res = await q1<{ id: number; unit_code: string; fee: string; created_at: string }>(
    `SELECT id, unit_code, fee, created_at FROM reservations WHERE vendor_id = $1 AND status IN ('holding','proof_in_review') ORDER BY created_at DESC LIMIT 1`, [vendorId]);
  if (res) opts.push({ value: `res:${res.id}`, purpose: "reservation_fee", label: `Reservation fee · Unit ${res.unit_code} · ${peso(res.fee)}`, fee: Number(res.fee), notBefore: todayISO(res.created_at), reservationId: res.id });
  const unpaid = (await chargesWithUnpaid(vendorId)).filter((c) => Number(c.unpaid) > 0);
  const rent = unpaid.filter((c) => c.charge_type === "base_rent").sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  opts.push(rent
    ? { value: "rent", purpose: "rent", label: `${periodLabel(rent.period, true).split(" ")[0]} rent · due ${shortDate(rent.due_date)}`, notBefore: todayISO(rent.posted_at) }
    : { value: "rent", purpose: "rent", label: "Rent" });
  const pen = unpaid.filter((c) => c.charge_type === "late_penalty").sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  if (pen) opts.push({ value: "penalty", purpose: "penalty", label: `Late penalty · ${peso(pen.unpaid)}`, notBefore: todayISO(pen.posted_at) });
  opts.push({ value: "other", purpose: "other", label: "Other charge" });
  return opts;
}

/** 03 4.9 steps 1 to 3. */
export async function submitProof(actor: Actor, vendorId: string, form: ProofForm, file: File | null) {
  const v = await q1<{ business_name: string; standing: string }>("SELECT business_name, standing FROM vendors WHERE id = $1", [vendorId]);
  if (!v || v.standing === "banned") throw new LeaseError("Upload refused", "Contact the property office.", 403);
  const opts = await proofOptions(vendorId);
  const opt = opts.find((o) => o.value === form.purpose);
  const used = (await q<{ reference: string }>("SELECT reference FROM payment_proofs WHERE vendor_id = $1", [vendorId])).map((r) => r.reference);
  const errs = proofErrors(form, opt, file ? { name: file.name, size: file.size } : null, todayISO(), used);
  if (Object.keys(errs).length) {
    const n = Object.keys(errs).length;
    const e = new LeaseError(n === 1 ? "1 item left to fix" : `${n} items left to fix`, "Your proof wasn't submitted.", 422);
    (e as LeaseError & { fields?: Record<string, string> }).fields = errs as Record<string, string>;
    throw e;
  }
  return tx(async (c) => {
    const stored = await storeUpload(file!, actor.userId, c);
    if ("error" in stored) {
      const e = new LeaseError("1 item left to fix", "Your proof wasn't submitted.", 422);
      (e as LeaseError & { fields?: Record<string, string> }).fields = { file: stored.error.replace(" is not allowed.", " can't be used.") };
      throw e;
    }
    await c.query("UPDATE stored_files SET claimed = TRUE WHERE key = $1", [stored.key]);
    const ref = form.ref.trim().toUpperCase();
    const amount = Math.round(Number(form.amount.replace(/,/g, "")) * 100) / 100;
    const p = (await c.query<{ id: number }>(
      `INSERT INTO payment_proofs (vendor_id, purpose, reservation_id, amount, paid_on, reference, file_key, file_name, vendor_note, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', NOW()) RETURNING id`,
      [vendorId, opt!.purpose, opt!.reservationId ?? null, amount, form.date, ref, stored.key, stored.name, form.note.trim().slice(0, 200) || null])).rows[0];
    let unit: string | null = null;
    // A proof for the reservation fee pauses the hold (4.8 step 4).
    if (opt!.reservationId) {
      const r = (await c.query<{ unit_code: string }>(
        "UPDATE reservations SET status = 'proof_in_review' WHERE id = $1 AND status IN ('holding','proof_in_review') RETURNING unit_code", [opt!.reservationId])).rows[0];
      unit = r?.unit_code ?? null;
    }
    await audit({ actorId: actor.userId, action: "PROOF_SUBMITTED", entity: `proof ${p.id}`, ip: actor.ip,
      after: { vendor: vendorId, purpose: opt!.purpose, amount, reference: ref, paid_on: form.date, reservation: opt!.reservationId ?? null } }, c);
    await notifyRole("finance_officer", "payment", "New payment proof", `${v.business_name} (${vendorId}) sent ${peso(amount)} for ${proofWhat({ purpose: opt!.purpose, unit_code: unit }).toLowerCase()} · ${ref}.`, c);
    return {
      id: p.id,
      message: unit ? `Staff will review it. Your Unit ${unit} hold is paused until they decide.` : "Staff will review it and post it to your ledger.",
    };
  });
}

export type ProofFlag = { kind: "payment" | "proof"; text: string; detail: string };

/** 03 4.9 step 5: the reference already exists in payments or on another proof. With OCR off, amount and date on the
 *  receipt can't be read, so staff compare them by eye (08 D6). */
export async function proofFlag(p: { id: number; reference: string }, c?: PoolClient): Promise<ProofFlag | null> {
  const db = c ?? pool;
  const pay = (await db.query<{ recorded_at: string; vendor_id: string }>(
    "SELECT recorded_at, vendor_id FROM payments WHERE upper(reference) = upper($1) ORDER BY recorded_at LIMIT 1", [p.reference])).rows[0];
  if (pay) {
    return { kind: "payment", text: `Already recorded on ${shortDate(pay.recorded_at)}`,
      detail: `This receipt number was already posted on ${mediumDate(pay.recorded_at)}. Reject with the reason "Reference already used".` };
  }
  const other = (await db.query<{ vendor_id: string; id: number }>(
    "SELECT vendor_id, id FROM payment_proofs WHERE upper(reference) = upper($1) AND id <> $2 AND status <> 'rejected' ORDER BY id LIMIT 1", [p.reference, p.id])).rows[0];
  if (other) {
    return { kind: "proof", text: `Also on another proof (${other.vendor_id})`,
      detail: `This receipt number is also on another proof from ${other.vendor_id}. Reject with the reason "Reference already used".` };
  }
  return null;
}

async function lockPending(c: PoolClient, id: number) {
  const p = (await c.query<ProofRow>("SELECT * FROM payment_proofs WHERE id = $1 FOR UPDATE", [id])).rows[0];
  if (!p) throw new LeaseError("Proof not found", "Refresh the page.", 404);
  if (p.status !== "pending") throw new LeaseError("Already decided", "Another officer decided this proof. Refresh the page to see its current state.", 409);
  return p;
}

/** 03 4.9 step 6 and 4.8 step 5. */
export async function acceptProof(actor: Actor, id: number) {
  let blocked: LeaseError | null = null;
  const out = await tx(async (c) => {
    const p = await lockPending(c, id);
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [p.reference.toUpperCase()]);
    const flag = await proofFlag(p, c);
    if (flag) {
      if (flag.kind === "payment") {
        await bump("duplicate_payment", p.reference, "Proof reference already recorded", c);
        await audit({ actorId: actor.userId, action: "DUPLICATE_PAYMENT_BLOCKED", entity: p.reference, ip: actor.ip, result: "blocked", after: { vendor: p.vendor_id, proof: id } }, c);
      }
      blocked = new LeaseError("Can't accept", flag.detail, 409);
      return null;
    }
    const v = (await c.query<{ business_name: string; user_id: number | null }>("SELECT business_name, user_id FROM vendors WHERE id = $1", [p.vendor_id])).rows[0];
    let unit: string | null = null;
    let confirmed: { reservation: number; unit: string; from: string; fee: number } | null = null;
    // Reservation fee: post the fee as a charge, then the payment settles it (4.8 step 5).
    if (p.purpose === "reservation_fee" && p.reservation_id) {
      const r = (await c.query<{ id: number; unit_code: string; fee: string; status: string }>(
        "SELECT id, unit_code, fee, status FROM reservations WHERE id = $1 FOR UPDATE", [p.reservation_id])).rows[0];
      if (!r || !["holding", "proof_in_review"].includes(r.status)) {
        blocked = new LeaseError("Can't accept", "This reservation is no longer on hold. Reject the proof, or ask Leasing to reserve the unit again.", 409);
        return null;
      }
      unit = r.unit_code;
      await c.query(
        `INSERT INTO charges (vendor_id, charge_type, period, due_date, amount, posted_by, posted_at, description)
         VALUES ($1, 'other', $2, CURRENT_DATE, $3, $4, NOW(), $5) ON CONFLICT DO NOTHING`,
        [p.vendor_id, `RES-${r.id}`, r.fee, actor.userId, `Reservation fee · Unit ${r.unit_code}`]);
      await c.query("UPDATE reservations SET status = 'confirmed' WHERE id = $1", [r.id]);
      confirmed = { reservation: r.id, unit: r.unit_code, from: r.status, fee: Number(r.fee) };
      await notifyRole("leasing_officer", "lease", "Reservation confirmed",
        `${v.business_name} (${p.vendor_id}) paid the Unit ${r.unit_code} reservation fee. Schedule the lease signing.`, c);
    }
    const before = await vendorBalance(p.vendor_id, c);
    const pay = (await c.query<{ id: number }>(
      `INSERT INTO payments (vendor_id, reference, kind, amount, paid_on, recorded_by, recorded_at, notes)
       VALUES ($1, $2, 'payment', $3, $4, $5, NOW(), $6) RETURNING id`,
      [p.vendor_id, p.reference.toUpperCase(), p.amount, p.paid_on, actor.userId, `Proof of payment #${id}`])).rows[0];
    await c.query("UPDATE payment_proofs SET status = 'accepted', payment_id = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $1", [id, pay.id, actor.userId]);
    const after = Math.round((Number(before.balance) - Number(p.amount)) * 100) / 100;
    // One action, one audit row (M8-3): it names the payment posted and the reservation it confirmed.
    await audit({ actorId: actor.userId, action: "PROOF_ACCEPTED", entity: `proof ${id} · ${p.vendor_id} ${p.reference}`, ip: actor.ip,
      before: { status: "pending", balance: Number(before.balance), reservation: confirmed ? confirmed.from : undefined },
      after: { status: "accepted", payment: pay.id, reference: p.reference, amount: Number(p.amount), paid_on: p.paid_on, balance: after,
        reservation: confirmed ? { id: confirmed.reservation, unit: confirmed.unit, status: "confirmed", fee: confirmed.fee } : undefined } }, c);
    if (v.user_id) {
      await notify(v.user_id, "payment", "Proof accepted", unit
        ? `${peso(p.amount)} (${p.reference}) was posted to your ledger. Your Unit ${unit} reservation is confirmed. The leasing office will contact you to sign the lease.`
        : `${peso(p.amount)} (${p.reference}) was posted to your ledger. New balance ${peso(after)}.`, c);
    }
    return { vendor: v.business_name, vendorId: p.vendor_id, amount: Number(p.amount), reference: p.reference, balance: after, unit };
  });
  if (blocked) throw blocked;
  return out!;
}

/** 03 4.9 step 7 and 4.8 step 6. */
export async function rejectProof(actor: Actor, id: number, code: string, note: string) {
  const reason = await q1<{ label: string; needs_note: boolean }>("SELECT label, needs_note FROM rejection_reasons WHERE code = $1 AND scope = 'payment_proof'", [code]);
  const n = note.trim();
  if (!reason) throw new LeaseError("Choose a reason.", "Choose a reason.", 422, "reason");
  if (reason.needs_note && n.length < 10) throw new LeaseError("Explain in the note (at least 10 characters).", "Explain in the note (at least 10 characters).", 422, "note");
  if (n.length > 500) throw new LeaseError("Note is too long", "Keep the note under 500 characters.", 422, "note");
  return tx(async (c) => {
    const p = await lockPending(c, id);
    await c.query("UPDATE payment_proofs SET status = 'rejected', reject_reason = $2, staff_note = $3, reviewed_by = $4, reviewed_at = NOW() WHERE id = $1",
      [id, code, n || null, actor.userId]);
    let extended: string | null = null;
    if (p.reservation_id) {
      // Back to Holding unless another proof is still in review. The original deadline stands; if it passed while the
      // proof was in review, the vendor gets 24 hours from now.
      const still = (await c.query("SELECT 1 FROM payment_proofs WHERE reservation_id = $1 AND status = 'pending'", [p.reservation_id])).rowCount;
      if (!still) {
        const cur = (await c.query<{ past: boolean }>(
          "SELECT hold_until <= NOW() AS past FROM reservations WHERE id = $1 AND status = 'proof_in_review' FOR UPDATE", [p.reservation_id])).rows[0];
        if (cur) {
          const r = (await c.query<{ hold_until: string; unit_code: string }>(
            `UPDATE reservations SET status = 'holding', hold_until = CASE WHEN $2::boolean THEN NOW() + interval '24 hours' ELSE hold_until END
              WHERE id = $1 RETURNING hold_until, unit_code`, [p.reservation_id, cur.past])).rows[0];
          if (cur.past) extended = r.hold_until;
          await audit({ actorId: actor.userId, action: "RESERVATION_HOLD_RESUMED", entity: `Unit ${r.unit_code} -> ${p.vendor_id}`, ip: actor.ip,
            after: { hold_until: r.hold_until, extended_24h: cur.past, proof: id } }, c);
        }
      }
    }
    await audit({ actorId: actor.userId, action: "PROOF_REJECTED", entity: `proof ${id}`, ip: actor.ip,
      before: { status: "pending" }, after: { status: "rejected", reason: code, note: n || null } }, c);
    const v = (await c.query<{ business_name: string; user_id: number | null }>("SELECT business_name, user_id FROM vendors WHERE id = $1", [p.vendor_id])).rows[0];
    if (v.user_id) {
      await notify(v.user_id, "payment", "Proof rejected",
        `${reason.label}.${n ? ` ${n}` : ""} Submit a new proof.${extended ? ` Your hold now ends ${stamp(extended)}.` : ""}`, c);
    }
    return { vendor: v.business_name, label: reason.label, holdUntil: extended };
  });
}

export async function proofReasons() {
  return q<{ code: string; label: string; needs_note: boolean }>("SELECT code, label, needs_note FROM rejection_reasons WHERE scope = 'payment_proof' ORDER BY CASE code WHEN 'proof_amount' THEN 1 WHEN 'proof_unreadable' THEN 2 WHEN 'proof_ref_used' THEN 3 WHEN 'proof_date' THEN 4 WHEN 'proof_not_ours' THEN 5 ELSE 6 END");
}

export { LIVE_RESERVATION };

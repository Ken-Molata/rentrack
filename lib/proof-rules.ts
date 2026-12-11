// Field rules for the proof of payment form (screen AR, 03 4.9 step 2). Pure: the browser runs them while the vendor
// types and the server runs them again on submit. Messages are copied from screen AR.
import { peso } from "./money";

export type ProofPurpose = "reservation_fee" | "rent" | "penalty" | "other";
/** One choice in "Payment for". `value` is what the form sends. */
export type ProofOption = { value: string; purpose: ProofPurpose; label: string; fee?: number; notBefore?: string; reservationId?: number };
export type ProofForm = { purpose: string; amount: string; date: string; ref: string; note: string };
export type ProofErrors = Partial<Record<"purpose" | "amount" | "date" | "ref" | "file", string>>;

export const PURPOSE_LABEL: Record<ProofPurpose, string> = { reservation_fee: "Reservation fee", rent: "Rent", penalty: "Late penalty", other: "Other charge" };
export const PROOF_MAX_MB = 5;

export function proofFileError(f: { name: string; size: number } | null): string {
  if (!f) return "Attach a photo or scan of your receipt.";
  if (!/\.(pdf|png|jpe?g)$/i.test(f.name)) return `${f.name} can't be used. Upload a PDF, PNG or JPEG.`;
  if (f.size === 0) return "This file is empty. Choose another file.";
  if (f.size > PROOF_MAX_MB * 1024 * 1024) return `${f.name} is ${(f.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`;
  return "";
}

export function proofErrors(f: ProofForm, opt: ProofOption | undefined, file: { name: string; size: number } | null, today: string, usedRefs: string[]): ProofErrors {
  const e: ProofErrors = {};
  if (!f.purpose || !opt) e.purpose = "Choose what this payment is for.";
  const a = String(f.amount).replace(/,/g, "").trim();
  if (!a) e.amount = "Amount is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(a)) e.amount = "Use numbers only, up to 2 decimals.";
  else if (parseFloat(a) <= 0) e.amount = "Amount must be more than ₱0.00.";
  else if (opt?.purpose === "reservation_fee" && opt.fee !== undefined && Math.round(parseFloat(a) * 100) !== Math.round(opt.fee * 100)) {
    e.amount = `The reservation fee is ${peso(opt.fee)}. Check the amount on your receipt.`;
  }
  if (!f.date) e.date = "Date paid is required.";
  else if (f.date > today) e.date = "The payment date can't be in the future.";
  else if (opt?.notBefore && f.date < opt.notBefore) {
    e.date = opt.purpose === "reservation_fee" ? "This is before your reservation was made." : "This is before the charge was posted.";
  }
  const ref = f.ref.trim();
  if (!ref) e.ref = "Reference number is required.";
  else if (!/^[A-Za-z0-9-]{4,30}$/.test(ref)) e.ref = "Use 4 to 30 letters, numbers or dashes.";
  else if (usedRefs.some((r) => r.toUpperCase() === ref.toUpperCase())) e.ref = "You already submitted this reference. Use the number on your new receipt.";
  const fe = proofFileError(file);
  if (fe) e.file = fe;
  return e;
}

export const itemsLeft = (n: number) => (n === 1 ? "1 item left to fix" : `${n} items left to fix`);

// Field rules for the permit upload (screen H, 03 5.1, 5.11, 10.12, 08 D16). Pure: the browser runs them while the
// vendor types and the server runs the same function again on submit. Messages are copied from screen H.
import { addDays } from "./time";

export const PERMIT_TYPE_OPTIONS = [
  { value: "new", label: "New business permit" },
  { value: "renewal", label: "Renewal" },
  { value: "amended", label: "Amended permit (change of name, line or address)" },
  { value: "special", label: "Special or temporary permit (event, bazaar)" },
] as const;
export type PermitKind = (typeof PERMIT_TYPE_OPTIONS)[number]["value"];

export const TYPE_HELP: Record<string, string> = {
  new: "First permit for this business.",
  renewal: "This year's renewal of your current permit.",
  amended: "Upload the amended permit. The office checks that your account was updated first.",
  special: "Temporary permits are accepted only for the event dates printed on them.",
};
export const TYPE_HELP_NONE = "Pick the type printed on your permit.";

export const PERMIT_UPLOADS_PER_HOUR = 10; // 03 10.9
export const PERMIT_MAX_MB = 5; // 03 5.1 step 4.2

/** Lower case with spaces and punctuation removed (08 D16). */
export const normName = (v: string) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export type PermitForm = { type: string; biz: string; owner: string; no: string; exp: string; from: string; agree: boolean };
export type PermitFile = { name: string; size: number; type?: string } | null;
export type PermitErrors = Partial<Record<"type" | "biz" | "owner" | "file" | "no" | "exp" | "from" | "agree", string>>;

export function permitFileError(file: PermitFile): string {
  if (!file) return "Choose your permit file to upload.";
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const okExt = ["pdf", "png", "jpg", "jpeg"].includes(ext);
  const okMime = !file.type || ["application/pdf", "image/png", "image/jpeg"].includes(file.type);
  if (!okExt || !okMime) return `"${file.name}" isn't supported. Upload a PDF, PNG or JPEG.`;
  if (file.size === 0) return "This file is empty. Choose another file.";
  if (file.size > PERMIT_MAX_MB * 1024 * 1024) return `File is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB — compress or scan at a lower resolution.`;
  if (file.name.length > 120) return "File name is too long (max 120 characters).";
  return "";
}

/** Every field error for the form. `today` is the Manila date (YYYY-MM-DD). */
export function permitErrors(f: PermitForm, file: PermitFile, v: { business: string; owner: string }, today: string): PermitErrors {
  const e: PermitErrors = {};
  const fe = permitFileError(file);
  if (fe) e.file = fe;
  if (!f.type) e.type = "Choose the permit type.";
  if (!f.biz.trim()) e.biz = "Business name on the permit is required.";
  else if (normName(f.biz) !== normName(v.business)) e.biz = `This doesn't match your verified business (${v.business}). We only accept a permit issued to your business.`;
  if (!f.owner.trim()) e.owner = "Owner name on the permit is required.";
  else if (normName(f.owner) !== normName(v.owner)) e.owner = `This doesn't match the verified owner (${v.owner}). We only accept a permit issued to the account owner.`;
  if (!f.no.trim()) e.no = "Permit number is required.";
  else if (!/^[A-Za-z0-9-]{5,30}$/.test(f.no.trim())) e.no = "Use 5–30 letters, numbers or dashes.";
  if (!f.exp) e.exp = "Expiration date is required.";
  else if (f.exp <= today) e.exp = "This permit is already expired. Upload a current permit.";
  else if (f.exp > addDays(today, 1826)) e.exp = "Date is more than 5 years away — check the year.";
  // Special or temporary permits carry their start date (03 5.11 step 1.3).
  if (f.type === "special") {
    if (!f.from) e.from = "Start date is required.";
    else if (f.exp && f.from >= f.exp) e.from = "Start date must be before the expiration date.";
  }
  if (!f.agree) e.agree = "Please confirm the document is authentic.";
  return e;
}

/** The 8-item permit validation checklist (03 5.12). */
export const PERMIT_CHECKS: { k: string; t: string; s: string }[] = [
  { k: "type", t: "Type", s: "The selected permit type matches the document" },
  { k: "issuer", t: "Issuer", s: "Issued by the city where the property is located, with official seal and signature" },
  { k: "identity", t: "Business identity", s: "Business name and owner match the DTI, SEC or CDA registration and the verified ID" },
  { k: "location", t: "Location", s: "Business address is the property and the assigned unit. A special permit names the event or location" },
  { k: "line", t: "Line of business", s: "Matches the goods or services the vendor sells in the unit" },
  { k: "validity", t: "Validity", s: "Permit number and expiration date typed as printed match what the vendor entered" },
  { k: "authentic", t: "Authenticity", s: "Image is clear and unedited. QR code or verification number checked with the city if present" },
  { k: "unique", t: "Uniqueness", s: "The permit number is not used by another vendor" },
];

/** Rejection reason categories for permits: the document reasons that fit a permit (rejection_reasons). */
export const PERMIT_REJECT_CODES = ["blurry_dark", "cut_off", "expired", "permit_not_owner", "business_mismatch", "number_mismatch", "wrong_document", "edited", "other_doc"];

export const PERMIT_STATUS: Record<string, [string, string]> = {
  pending_review: ["Pending", "b-yellow"], city_verification: ["City verification", "b-blue"], approved: ["Approved", "b-green"],
  expiring: ["Expiring", "b-orange"], expired: ["Expired", "b-red"], rejected: ["Rejected", "b-red"],
};
/** What the vendor sees: city verification is still Pending to them (03 5.12 step 7). */
export const VENDOR_PERMIT_STATUS: Record<string, [string, string]> = { ...PERMIT_STATUS, city_verification: ["Pending", "b-yellow"] };

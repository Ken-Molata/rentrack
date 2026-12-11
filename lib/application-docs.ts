// Per-document review data for screens AJ and AQ (03 5.7 step 2, 5.12, 5.14, 5.15). Pure.
import { PERMIT_TYPES } from "./apply-rules";

export type DocType =
  | "government_id" | "government_id_back" | "selfie_with_id" | "dti" | "sec" | "cda" | "bir_2303" | "barangay_clearance"
  | "business_permit" | "sanitary_permit" | "fsic" | "authorization_letter";

/** Short labels used in the review list and on the applicant's status page (screens AJ and AQ). */
export const DOC_LABEL: Record<DocType, string> = {
  government_id: "Government ID", government_id_back: "Government ID (back)", selfie_with_id: "Selfie", dti: "DTI certificate", sec: "SEC certificate",
  cda: "CDA certificate", bir_2303: "BIR Form 2303", barangay_clearance: "Barangay clearance", business_permit: "Business permit",
  sanitary_permit: "Sanitary permit", fsic: "Fire safety certificate", authorization_letter: "Authorization letter",
};

/** What the preview shows (screen AJ). */
export const DOC_PREVIEW: Record<DocType, string> = {
  government_id: "Government ID", government_id_back: "Government ID, back", selfie_with_id: "Selfie of the applicant",
  dti: "Certificate of Business Name Registration", sec: "Certificate of Incorporation or Partnership", cda: "Certificate of Registration",
  bir_2303: "Certificate of Registration", barangay_clearance: "Barangay Business Clearance",
  business_permit: "Mayor's Permit with city seal and QR code", sanitary_permit: "Sanitary Permit", fsic: "Fire Safety Inspection Certificate",
  authorization_letter: "Authorization letter and representative's ID",
};

/** Staff checks: things the system can't confirm (screen AJ). */
export function docChecks(t: DocType, mobile: string | null): [string, string][] {
  switch (t) {
    case "government_id": return [["Real and unedited", "No signs of editing, correct ID layout"], ["Photo is clear", "Face on the ID is visible for the selfie check"],
      ["Contact details look right", `Email and mobile were not verified by code. Call ${mobile ?? "the applicant"} if unsure`]];
    case "government_id_back": return [["Same card as the front", "Back belongs to the uploaded front"], ["Readable", "Details and signature can be read"]];
    case "selfie_with_id": return [["Face matches ID photo", "Same person as on the ID"]];
    case "dti": case "sec": case "cda": return [["Real and unedited", "Seal and layout look genuine"]];
    case "bir_2303": return [["Real and unedited", "BIR layout and RDO code look genuine"]];
    case "barangay_clearance": return [["Signed and stamped", "Barangay captain signature and seal visible"]];
    case "business_permit": return [["Right issuer", "City seal and signature present"], ["QR or number checked with the city", "Or mark for city verification"],
      ["Right place", "Address is the property (unit is assigned later)"]];
    case "sanitary_permit": return [["Readable", "Name and date can be read"]];
    case "authorization_letter": return [["Signed by the owner", "Letter names the representative; representative's ID attached"]];
    default: return [["Readable", "Name and date can be read"]];
  }
}

export type AppTyped = {
  owner_name: string; owner_birthdate: string | null; id_number: string | null; business_name: string; registration_no: string | null;
  tin: string | null; home_address: string | null; permit_type: string | null; permit_no: string | null; permit_expires: string | null;
  business_type: string;
};

const LINE: Record<string, string> = { food: "Food and beverage", retail: "Retail", services: "Services" };

/** Fields auto-match compares for each document type (03 5.14 step 1): [field, what the applicant typed]. */
export function docFields(t: DocType, a: AppTyped): [string, string][] {
  const n = (v: string | null | undefined) => v ?? "n/a";
  switch (t) {
    case "government_id": return [["Full name", a.owner_name], ["Birthdate", n(a.owner_birthdate)], ["ID number", n(a.id_number)]];
    case "dti": case "sec": case "cda": return [["Business name", a.business_name], ["Owner", a.owner_name], ["Reg. number", n(a.registration_no)]];
    case "bir_2303": return [["TIN", n(a.tin)], ["Business name", a.business_name], ["Address", n(a.home_address)]];
    case "barangay_clearance": return [["Business name", a.business_name]];
    case "business_permit": return [["Permit type", PERMIT_TYPES.find((p) => p.value === a.permit_type)?.label ?? "n/a"], ["Permit number", n(a.permit_no)],
      ["Business name", a.business_name], ["Expiration", n(a.permit_expires)], ["Line of business", LINE[a.business_type] ?? a.business_type]];
    case "sanitary_permit": return [["Business name", a.business_name], ["Expiration", "n/a"]];
    default: return [];
  }
}

export type MatchResult = "match" | "check" | "mismatch" | "unread" | "expired";
export const RESULT_LABEL: Record<MatchResult, [string, string]> = {
  match: ["Match", "b-green"], check: ["Check", "b-yellow"], mismatch: ["Mismatch", "b-red"], unread: ["Couldn't read", "b-red"], expired: ["Expired", "b-red"],
};

/** Required document types for an application (03 5.6 step 8). */
export function requiredDocTypes(a: { registration: string; business_type: string; permit_type: string | null; id_two_sides?: boolean }): DocType[] {
  const l: DocType[] = ["government_id", ...(a.id_two_sides ? ["government_id_back" as const] : []), "selfie_with_id", a.registration.toLowerCase() as DocType];
  if (a.permit_type !== "later") l.push("business_permit");
  if (a.business_type === "food") l.push("sanitary_permit");
  return l;
}

/** Applicant-facing decision labels (screen AQ) and staff labels (screen AJ). */
export const APP_STATUS: Record<string, [string, string]> = {
  pending_verification: ["Pending Verification", "b-yellow"], more_info_needed: ["More Info Needed", "b-orange"],
  verified: ["Verified", "b-green"], rejected: ["Rejected", "b-gray"], blocked: ["Blocked", "b-red"],
};

// Field rules for the vendor application (screen AH, 03 5.6, 5.13, 10.11). Pure: the browser runs them while the
// applicant types and the server runs the same functions again on submit. Messages are copied from screen AH.

export const ID_TYPES = ["PhilSys National ID", "Passport", "Driver's license", "UMID", "PRC ID"] as const;
export const BUSINESS_TYPES = [
  { value: "food", label: "Food and beverage" },
  { value: "retail", label: "Retail" },
  { value: "services", label: "Services" },
] as const;
export const REGISTRATIONS = [
  { value: "DTI", label: "DTI (sole proprietor)" },
  { value: "SEC", label: "SEC (partnership or corporation)" },
  { value: "CDA", label: "CDA (cooperative)" },
] as const;
export const PERMIT_TYPES = [
  { value: "new", label: "New Business Permit" },
  { value: "renewal", label: "Renewal Business Permit" },
  { value: "special", label: "Special or Temporary Permit" },
  { value: "amended", label: "Amended Permit" },
  { value: "later", label: "Not yet issued, will follow" },
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number]["value"];
export type Registration = (typeof REGISTRATIONS)[number]["value"];
export type PermitType = (typeof PERMIT_TYPES)[number]["value"];

export const BLOCK_MSG = "We can't accept this online. Please visit the property office with your valid ID.";

export const REGISTRY_MSG = {
  tin: "This TIN is already registered to a vendor account. Log in instead, or visit the property office if you think this is a mistake.",
  idno: "This ID number is already linked to a vendor account. Each person can register once. Log in instead.",
  regno: "This registration number is already registered. Each business can register once.",
  biz: "A vendor with this business name is already registered. If it's yours, log in. If not, use the exact name on your registration certificate, including any branch name.",
} as const;

export const OK_MSG: Record<string, string> = {
  email: "Looks good", email2: "Emails match", mobile: "Valid mobile number", pw: "Strong password", pw2: "Passwords match",
  name: "Looks good", bday: "Looks good", addr: "Looks good", idno: "Not registered yet", biz: "Name available",
  regno: "Not registered yet", tin: "Valid TIN · not registered yet", unit: "Unit available", pno: "Looks good", pexp: "Valid date",
};

export type ApplyForm = {
  email: string; email2: string; mobile: string; pw: string; pw2: string;
  name: string; bday: string; addr: string; idtype: string; idno: string;
  biz: string; btype: BusinessType; reg: Registration; regno: string; tin: string; unit: string;
  ptype: PermitType; pno: string; pexp: string; consent: boolean;
};

/** Registry result for the four "one registration per business" fields (10.11). No vendor IDs: the page is public. */
export type RegistryHit = { blocked: boolean; tin: boolean; idno: boolean; regno: boolean; biz: boolean; email: boolean };
export const NO_HIT: RegistryHit = { blocked: false, tin: false, idno: false, regno: false, biz: false, email: false };

/** 10.11 step 1: lower case; spaces, dashes, dots and apostrophes removed. */
export const normalizeKey = (v: string | null | undefined) => String(v ?? "").toLowerCase().replace(/[\s\-.'’]/g, "");
export const normalizeMobile = (v: string) => v.replace(/[\s-]/g, "");

/** The four password rules shown on screen AH (same rules as 03 2.3). */
export function applyPasswordRules(pw: string) {
  return [
    { t: "At least 10 characters", ok: pw.length >= 10 },
    { t: "Upper and lowercase letters", ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { t: "At least one number", ok: /\d/.test(pw) },
    { t: "At least one symbol", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

/** Date 18 years before `today` (YYYY-MM-DD). */
export function adultCutoff(today: string) {
  const [y, m, d] = today.split("-");
  return `${Number(y) - 18}-${m}-${d}`;
}

export type DocKey = "id" | "idback" | "selfie" | "reg" | "bir" | "brgy" | "permit" | "sanitary" | "auth";
export type DocSpec = { k: DocKey; docType: string; label: string; hint: string; req: boolean; isPermit?: boolean; partOf?: DocKey };

/** The documents an application needs (03 5.6 step 8), in the order screen AH lists them. */
export function docList(f: Pick<ApplyForm, "ptype" | "reg" | "btype" | "idtype" | "biz" | "name">): DocSpec[] {
  const later = f.ptype === "later";
  const l: DocSpec[] = [
    { k: "id", docType: "government_id", label: "Front of ID", hint: "Taken with your camera · all four corners visible", req: true },
    { k: "idback", docType: "government_id_back", label: "Back of ID", hint: "Same card, taken with your camera · all four corners visible", req: true, partOf: "id" },
    { k: "selfie", docType: "selfie_with_id", label: "Selfie", hint: "Taken with your camera. Face only, clear and well lit. No hat or sunglasses.", req: true },
    { k: "reg", docType: f.reg.toLowerCase(), label: `${f.reg} registration certificate`, hint: "Business name and owner must match step 2", req: true },
    { k: "bir", docType: "bir_2303", label: "BIR Certificate of Registration (Form 2303)", hint: "Not required. Submit if available.", req: false },
    { k: "brgy", docType: "barangay_clearance", label: "Barangay Business Clearance", hint: "Not required. Submit if available.", req: false },
    {
      k: "permit", docType: "business_permit", label: "Mayor's or Business Permit", isPermit: true, req: !later,
      hint: later
        ? "Optional now, due within 30 days of a conditional assignment"
        : `Accepted only if issued to ${f.biz.trim() || "your business"} and ${f.name.trim() || "you, the owner"}, exactly as entered in step 2`,
    },
  ];
  if (f.btype === "food") l.push({ k: "sanitary", docType: "sanitary_permit", label: "Sanitary Permit", hint: "Required for food businesses", req: true });
  return [...l.filter((d) => d.req), ...l.filter((d) => !d.req)];
}

export const STEP_KEYS: Record<number, string[]> = {
  1: ["email", "email2", "mobile", "pw", "pw2"],
  2: ["name", "bday", "addr", "idno", "biz", "regno", "tin", "unit"],
  3: ["pno", "pexp", "docs"],
  4: ["consent"],
};

/**
 * Every error on the form, keyed by field (03 5.13). `reg` is the registry result, `units` the codes that can be
 * chosen, `uploaded` the document keys with a file. `skipAccount` is for a logged-in applicant applying again.
 */
export function applyErrors(
  f: ApplyForm,
  o: { today: string; reg: RegistryHit; units: string[]; uploaded: Partial<Record<DocKey, boolean>>; skipAccount?: boolean },
): Record<string, string> {
  const e: Record<string, string> = {};
  if (!o.skipAccount) {
    const email = f.email.trim().toLowerCase();
    if (!email) e.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) e.email = "Enter a valid email, e.g. name@business.ph";
    else if (o.reg.email) e.email = "This email already has an account. Log in or use Forgot password.";
    if (!f.email2.trim()) e.email2 = "Type your email again.";
    else if (f.email2.trim().toLowerCase() !== email) e.email2 = "Emails don't match.";
    const mob = normalizeMobile(f.mobile);
    if (!mob) e.mobile = "Mobile number is required.";
    else if (!/^09\d{9}$/.test(mob)) e.mobile = "Use an 11-digit number starting with 09, e.g. 0917 555 0143.";
    if (!f.pw) e.pw = "Password is required.";
    else if (applyPasswordRules(f.pw).some((r) => !r.ok)) e.pw = "Your password doesn't meet all the rules below.";
    if (!f.pw2) e.pw2 = "Type your password again.";
    else if (f.pw2 !== f.pw) e.pw2 = "Passwords don't match.";
  }
  const name = f.name.trim();
  if (!name) e.name = "Full name is required.";
  else if (name.split(/\s+/).length < 2) e.name = "Enter at least your first and last name.";
  else if (/[^A-Za-zÑñ .'-]/.test(name)) e.name = "Use letters only, as printed on your ID.";
  if (!f.bday) e.bday = "Birthdate is required.";
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(f.bday) || f.bday < "1920-01-01") e.bday = "Check the year.";
  else if (f.bday > adultCutoff(o.today)) e.bday = "The business owner must be at least 18 years old.";
  if (!f.addr.trim()) e.addr = "Home address is required.";
  else if (f.addr.trim().length < 12) e.addr = "Include street, barangay and city.";
  if (!f.idno.trim()) e.idno = "ID number is required.";
  else if (f.idno.replace(/[\s-]/g, "").length < 6) e.idno = "That looks too short. Type it exactly as printed.";
  if (!f.biz.trim()) e.biz = "Business name is required.";
  if (!f.regno.trim()) e.regno = "Registration number is required.";
  if (!f.tin.trim()) e.tin = "TIN is required.";
  else if (!/^\d{3}-?\d{3}-?\d{3}(-?\d{3})?$/.test(f.tin.trim())) e.tin = "TIN must be 9 or 12 digits, e.g. 123-456-789-000.";
  if (o.reg.blocked) {
    for (const k of ["tin", "idno", "regno"]) if (!e[k]) e[k] = BLOCK_MSG;
    e.blocked = BLOCK_MSG;
  } else {
    for (const k of ["tin", "idno", "regno", "biz"] as const) if (!e[k] && o.reg[k]) e[k] = REGISTRY_MSG[k];
  }
  if (!f.unit) e.unit = "Choose the unit you want to rent.";
  else if (!o.units.includes(f.unit)) e.unit = "Choose the unit you want to rent.";
  if (f.ptype !== "later") {
    if (!f.pno.trim()) e.pno = "Permit number is required.";
    if (!f.pexp) e.pexp = "Expiration date is required.";
    else if (f.pexp <= o.today) e.pexp = "This permit is expired. Upload a current permit.";
  }
  const miss = docList(f).filter((d) => d.req && !o.uploaded[d.k]);
  if (miss.length) e.docs = `${miss.length} ${miss.length === 1 ? "document" : "documents"} still to upload`;
  if (!f.consent) e.consent = "Tick the box to give consent.";
  return e;
}

/** Client-side file check (03 5.13 step 4). The server checks the real type again. */
export function fileProblem(name: string, size: number, maxMb: number): string | null {
  if (!/\.(pdf|png|jpe?g)$/i.test(name)) return `${name} is not allowed. Upload a PDF, PNG or JPEG.`;
  if (size > maxMb * 1024 * 1024) return `${name} is ${(size / 1024 / 1024).toFixed(1)} MB. The limit is ${maxMb} MB. Compress it or scan at a lower resolution, then upload again.`;
  return null;
}

/** Masked TIN or ID number: only the last 4 characters (03 5.10 step 2). */
export function maskTail(v: string | null | undefined) {
  const s = String(v ?? "");
  if (s.length <= 4) return s;
  return s.slice(0, -4).replace(/[A-Za-z0-9]/g, "•") + s.slice(-4);
}

// Shared validation (03 1.3 rule 6): the same Zod schemas run in the browser forms and in the API handlers.
// Messages are copied from the screens.
import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Login form email (screen A). */
export const loginEmail = z
  .string()
  .trim()
  .min(1, "Email is required.")
  .refine((v) => EMAIL_RE.test(v), "Enter a valid email address, e.g. name@company.com")
  .refine((v) => v.length <= 254, "Email must be 254 characters or fewer.");

/** Login: only "filled" and "looks like an email" are checked (08 D3). */
export const loginSchema = z.object({
  email: loginEmail,
  password: z.string().min(1, "Password is required."),
  remember: z.boolean().optional(),
  next: z.string().optional(),
});

/** Forgot password email (screen AB). */
export const forgotSchema = z.object({
  email: z.string().trim().min(1, "Email is required.").refine((v) => EMAIL_RE.test(v) && v.length <= 254, "Enter a valid email, e.g. name@company.com"),
});

/** Password strength rules (03 2.3 step 4). Labels are from screen AC. */
export function passwordRules(minLength = 10) {
  return [
    { id: "len", label: `${minLength}+ characters`, ok: (p: string) => p.length >= minLength },
    { id: "case", label: "Upper- and lowercase · a number", ok: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) },
    { id: "symbol", label: "At least one symbol (!@#$…)", ok: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
  ];
}

/** 0 to 4 for the strength meter. */
export function passwordScore(p: string, minLength = 10): number {
  if (!p) return 0;
  const parts = [p.length >= minLength, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9\s]/.test(p)];
  return parts.filter(Boolean).length;
}

export function newPasswordSchema(minLength = 10) {
  return z
    .object({ password: z.string(), confirm: z.string() })
    .superRefine((v, ctx) => {
      for (const r of passwordRules(minLength)) {
        if (!r.ok(v.password)) ctx.addIssue({ code: "custom", path: ["password"], message: r.label });
      }
      if (v.password !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "Passwords don't match." });
    });
}

export const resetSchema = (minLength = 10) =>
  z.intersection(z.object({ token: z.string().min(1) }), newPasswordSchema(minLength));

/** Change password while logged in (03 2.4; screens U and AA). */
export function changePasswordSchema(minLength = 10) {
  return z
    .intersection(z.object({ current: z.string().min(1, "Current password is required.") }), newPasswordSchema(minLength))
    .superRefine((v, ctx) => {
      if (v.current && v.password && v.current === v.password) {
        ctx.addIssue({ code: "custom", path: ["password"], message: "Use a password different from your current one." });
      }
    });
}

/** First message per field, for showing errors under each input. */
export function fieldErrors(schema: z.ZodType, data: unknown): Record<string, string> {
  const r = schema.safeParse(data);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? "_");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

/** 11-digit mobile starting with 09; spaces allowed while typing. */
export const MOBILE_RE = /^09\d{9}$/;
export const normalizeMobile = (v: string) => v.replace(/[\s-]/g, "");

/** Staff profile (screen U). */
export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required.").max(120, "Use 120 characters or fewer."),
  mobile: z.string().trim().max(20, "Use 20 characters or fewer.").optional(),
});

/** Vendor contact (screen AA). */
export const contactSchema = z.object({
  contactPerson: z.string().trim().min(1, "Contact person is required.").max(120, "Use 120 characters or fewer."),
  mobile: z.string().refine((v) => MOBILE_RE.test(normalizeMobile(v)), "Enter an 11-digit mobile number, e.g. 0917 123 4567"),
  emailReminders: z.boolean(),
});

// ---------- M2: units and leases (03 3.1 to 3.6; screens L, C, N) ----------

const MONEY_2DP = /^\d+(\.\d{1,2})?$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const cleanMoney = (v: string) => v.replace(/[,\s₱]/g, "");

export const UNIT_TYPES = ["stall", "kiosk", "shop", "office"] as const;
export const UTILITIES = ["water", "power", "gas"] as const;

export const unitSchema = z
  .object({
    code: z.string().trim().min(1, "Unit code is required.").max(10, "Use 10 characters or fewer.")
      .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers or dashes only."),
    floor: z.string().min(1, "Floor is required.").regex(/^\d+$/, "Floor is required."),
    size: z.string().trim().min(1, "Size is required."),
    rent: z.string().trim().min(1, "Base rent is required."),
    type: z.enum(UNIT_TYPES, { message: "Choose a unit type." }),
    location: z.string().max(300, "Use 300 characters or fewer.").optional(),
    utilities: z.array(z.enum(UTILITIES)).optional(),
  })
  .superRefine((v, ctx) => {
    const size = Number(cleanMoney(v.size));
    if (v.size && !(Number.isFinite(size) && size > 0)) ctx.addIssue({ code: "custom", path: ["size"], message: "Size must be greater than 0." });
    const rent = cleanMoney(v.rent);
    if (v.rent) {
      if (!Number.isFinite(Number(rent)) || !/^\d*\.?\d*$/.test(rent)) ctx.addIssue({ code: "custom", path: ["rent"], message: "Base rent must be greater than 0." });
      else if (!MONEY_2DP.test(rent)) ctx.addIssue({ code: "custom", path: ["rent"], message: "Use at most 2 decimal places, e.g. 15000.50" });
      else if (!(Number(rent) > 0)) ctx.addIssue({ code: "custom", path: ["rent"], message: "Base rent must be greater than 0." });
    }
  });
export type UnitInput = z.infer<typeof unitSchema>;
export const moneyValue = (v: string) => Number(cleanMoney(v));

export const assignSchema = z
  .object({
    unit: z.string().min(1),
    vendorId: z.string().min(1, "Choose a vendor to assign."),
    start: z.string().regex(YMD, "Enter the lease start date."),
    end: z.string().regex(YMD, "Enter the lease end date."),
    rent: z.string().trim().min(1, "Rent must be greater than 0."),
    deposit: z.string().trim().min(1, "Enter the deposit, or 0 if none."),
    conditional: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (YMD.test(v.start) && YMD.test(v.end) && v.end <= v.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "End date must be after the start date." });
    }
    const r = cleanMoney(v.rent);
    if (v.rent && (!MONEY_2DP.test(r) || !(Number(r) > 0))) ctx.addIssue({ code: "custom", path: ["rent"], message: "Rent must be greater than 0." });
    const d = cleanMoney(v.deposit);
    if (v.deposit && !MONEY_2DP.test(d)) ctx.addIssue({ code: "custom", path: ["deposit"], message: "Use at most 2 decimal places, e.g. 15000.50" });
  });

export const END_REASONS = ["Lease ended by mutual agreement", "Non-payment", "Vendor request", "Permit violation"] as const;

/** End assignment (N2). `today` is "YYYY-MM-DD" in Manila; the message names it. */
export function endLeaseSchema(today: string, todayShort: string) {
  return z.object({
    effective: z.string().regex(YMD, "Effective date is required.")
      .refine((v) => v >= today, `Effective date can't be before today (${todayShort}).`),
    reason: z.enum(END_REASONS, { message: "Choose a reason." }),
    notes: z.string().max(500, "Use 500 characters or fewer.").optional(),
  });
}

export function renewSchema(currentEnd: string) {
  return z
    .object({
      end: z.string().regex(YMD, "Enter the new end date."),
      rent: z.string().trim().min(1, "Rent must be greater than 0."),
    })
    .superRefine((v, ctx) => {
      if (YMD.test(v.end) && v.end <= currentEnd) ctx.addIssue({ code: "custom", path: ["end"], message: "The new end date must be after the current end date." });
      const r = cleanMoney(v.rent);
      if (!MONEY_2DP.test(r) || !(Number(r) > 0)) ctx.addIssue({ code: "custom", path: ["rent"], message: "Rent must be greater than 0." });
    });
}

// ---------- M3: ledger and billing (03 4.2 to 4.5; screens D, O, P, Q) ----------

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
export const CHARGE_TYPES = ["base_rent", "utilities", "late_penalty", "other"] as const;

const amountRule = (v: string, ctx: z.RefinementCtx, path: string) => {
  const a = cleanMoney(v);
  if (!a) ctx.addIssue({ code: "custom", path: [path], message: "Amount is required." });
  else if (!MONEY_2DP.test(a)) ctx.addIssue({ code: "custom", path: [path], message: "Enter a number with up to 2 decimals." });
  else if (!(Number(a) > 0)) ctx.addIssue({ code: "custom", path: [path], message: "Amount must be greater than ₱0.00." });
  else if (Number(a) > 1_000_000) ctx.addIssue({ code: "custom", path: [path], message: "Amounts over ₱1,000,000 need manager approval." });
};

export const chargeSchema = z
  .object({
    vendorId: z.string().min(1, "Choose the vendor this charge is for."),
    type: z.enum(CHARGE_TYPES, { message: "Choose a charge type." }),
    period: z.string().regex(PERIOD, "Choose a billing period."),
    amount: z.string(),
    dueDate: z.string().regex(YMD, "Due date is required."),
    description: z.string().max(200, "Use 200 characters or fewer.").optional(),
  })
  .superRefine((v, ctx) => amountRule(v.amount, ctx, "amount"));

/** Record Payment (screen D). `today` is "YYYY-MM-DD" in Manila. */
export function paymentSchema(today: string) {
  return z
    .object({
      vendorId: z.string().min(1, "Choose the vendor this payment is from."),
      amount: z.string(),
      date: z.string().min(1, "Payment date is required.").regex(YMD, "Payment date is required.")
        .refine((d) => d <= today, "Payment date can't be in the future."),
      ref: z.string().trim().min(1, "Official receipt or reference number is required.")
        .regex(/^[A-Za-z0-9-]{4,30}$/, "Use 4–30 letters, numbers or dashes."),
      notes: z.string().max(200, "Use 200 characters or fewer.").optional(),
    })
    .superRefine((v, ctx) => amountRule(v.amount, ctx, "amount"));
}

/** Reversal or waiver adjustment (03 4.5, 10.3 step 4). target is "payment:12" or "charge:9". */
export const adjustmentSchema = z
  .object({
    vendorId: z.string().min(1),
    target: z.string().regex(/^(payment|charge):\d+$/, "Choose the entry to adjust."),
    amount: z.string(),
    reason: z.string().trim().min(1, "A reason is required.").max(200, "Use 200 characters or fewer."),
  })
  .superRefine((v, ctx) => amountRule(v.amount, ctx, "amount"));

export const generateSchema = z.object({
  period: z.string().regex(PERIOD, "Choose a billing period."),
  vendorIds: z.array(z.string()).min(1, "Select at least one vendor."),
});

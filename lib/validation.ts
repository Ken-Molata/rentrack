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

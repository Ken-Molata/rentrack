// Email is optional and free only (01 section 2, 08 D5). With SMTP_URL empty, emails are written to the
// server console. With SMTP_URL set (a free SMTP account, e.g. Brevo on port 2525), they are sent for real.
// In-app notifications remain the required channel. Sending never throws: a mail failure is logged only.
import nodemailer, { type Transporter } from "nodemailer";

let transport: Transporter | null = null;

/** Public address of the app, for links in emails. Render sets RENDER_EXTERNAL_URL itself. */
export function appUrl() {
  return (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
}

export async function sendEmail(to: string, subject: string, text: string) {
  if (!process.env.SMTP_URL) {
    console.log(`\n[email] to=${to}\n[email] subject=${subject}\n${text}\n`);
    return;
  }
  try {
    transport ??= nodemailer.createTransport(process.env.SMTP_URL);
    await transport.sendMail({ from: process.env.SMTP_FROM || "RentTrack <no-reply@renttrack.demo>", to, subject, text });
  } catch (e) {
    console.error(`[email] sending failed to=${to} subject=${subject}: ${(e as Error).message}`);
  }
}

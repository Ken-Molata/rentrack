// Email is optional and free only (01 section 2, 08 D5). With SMTP_URL empty, emails are written to the
// server console. In-app notifications remain the required channel.
export async function sendEmail(to: string, subject: string, text: string) {
  if (!process.env.SMTP_URL) {
    console.log(`\n[email] to=${to}\n[email] subject=${subject}\n${text}\n`);
    return;
  }
  // SMTP sending is not wired yet: open question 08 D.2 (send email notices in the demo at all?).
  console.log(`[email] SMTP_URL is set but SMTP sending is not implemented; logged instead. to=${to} subject=${subject}\n${text}`);
}

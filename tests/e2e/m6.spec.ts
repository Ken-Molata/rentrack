// 07 M6. Reservations and proof of payment. Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1e1f1a50000000049454e44ae426082", "hex");
const manilaToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
const tomorrow = () => new Date(Date.now() + 32 * 3600_000).toISOString().slice(0, 10);
const proofId = async (ref: string) => (await db<{ id: number }>("SELECT id FROM payment_proofs WHERE reference = $1 ORDER BY id DESC LIMIT 1", [ref]))[0].id;
const job = (name: string) => execSync(`npm run -s job -- ${name}`, { encoding: "utf8" });

async function openProof(page: Page, ref: string) {
  await page.goto(`/finance/proofs?id=${await proofId(ref)}`);
  await expect(page.getByRole("region", { name: "Selected proof" })).toBeVisible();
}

test("M6-1 mila sees the paused hold and the rejected proof with its reason and note", async ({ page }) => {
  await loginAs(page, "mila@sarisariexpress.demo", "/portal");
  await page.goto("/portal/payments");
  await expect(page.locator("[data-hold-label]")).toHaveText("Proof under review · hold paused");
  const rej = page.locator('[data-proof="OR-RS-1209"]');
  await expect(rej).toContainText("Amount doesn't match the receipt");
  await expect(rej).toContainText("The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00.");
});

test("M6-2 each field shows its own message; Submit disabled with N items left to fix", async ({ page }) => {
  await loginAs(page, "mila@sarisariexpress.demo", "/portal");
  await page.goto("/portal/payments");
  const form = page.getByRole("region", { name: "Upload proof of payment" });
  const submit = form.getByRole("button", { name: "Submit for review" });
  await expect(submit).toBeDisabled();
  await expect(form.locator("[data-left]")).toHaveText("5 items left to fix");
  await page.locator("#pp-for").focus(); await page.locator("#pp-amt").focus();
  await page.locator("#pp-date").fill(tomorrow()); await page.locator("#pp-ref").fill("A!"); await page.locator("#pp-ref").blur();
  await form.getByRole("button", { name: "Choose file" }).focus(); await form.getByRole("button", { name: "Choose file" }).blur();
  for (const m of ["Choose what this payment is for.", "Amount is required.", "The payment date can't be in the future.",
    "Use 4 to 30 letters, numbers or dashes.", "Attach a photo or scan of your receipt."]) await expect(form.getByText(m)).toBeVisible();
  await expect(form.locator("[data-left]")).toHaveText("5 items left to fix");
  await expect(submit).toBeDisabled();
});

test("M6-3 reusing OR-RS-1210 as the same vendor is refused", async ({ page }) => {
  await loginAs(page, "mila@sarisariexpress.demo", "/portal");
  await page.goto("/portal/payments");
  await page.locator("#pp-ref").fill("OR-RS-1210"); await page.locator("#pp-ref").blur();
  await expect(page.getByText("You already submitted this reference. Use the number on your new receipt.")).toBeVisible();
  // The server refuses it too.
  const r = await page.request.post("/api/proofs", { headers: { Origin: BASE }, multipart: {
    purpose: "other", amount: "100", date: manilaToday(), ref: "or-rs-1210", note: "",
    file: { name: "r.png", mimeType: "image/png", buffer: PNG } } });
  expect(r.status()).toBe(422);
  expect((await r.json()).fields.ref).toBe("You already submitted this reference. Use the number on your new receipt.");
});

test("M6-4 Kusina Express's OR-2026-0915 is flagged, Accept disabled, rejected with Reference already used", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await openProof(page, "OR-2026-0915");
  const d = page.getByRole("region", { name: "Selected proof" });
  await expect(d.locator('[data-row="Reference"]')).toContainText("Already recorded on Sep 15");
  await expect(d.getByRole("alert")).toContainText("Can't accept");
  await expect(d.getByRole("button", { name: "Accept and post to ledger" })).toBeDisabled();
  // The server refuses it too.
  const r = await page.request.post(`/api/proofs/${await proofId("OR-2026-0915")}/accept`, { headers: { Origin: BASE } });
  expect(r.status()).toBe(409);
  await d.getByRole("button", { name: "Reject…" }).click();
  const m = page.getByRole("dialog", { name: "Reject this proof?" });
  await expect(m.getByRole("radio", { name: "Reference already used" })).toBeChecked();
  await m.getByRole("button", { name: "Reject proof" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Proof rejected" })).toContainText("Kusina Express was told: Reference already used.");
  const p = (await db<{ status: string; reject_reason: string }>("SELECT status, reject_reason FROM payment_proofs WHERE reference = 'OR-2026-0915'"))[0];
  expect(p).toEqual({ status: "rejected", reject_reason: "proof_ref_used" });
});

test("M6-6 hold release job lapses a past Holding hold; a proof in review is never released", async ({ page }) => {
  // Leasing reserves Unit 106 for Bicol Brew from Unit Detail (08 D10).
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces/106");
  await page.getByRole("button", { name: "Reserve for vendor" }).click();
  const m = page.getByRole("dialog", { name: "Reserve Unit 106" });
  await m.getByLabel("Vendor").selectOption("V-112");
  await m.getByRole("button", { name: "Reserve for vendor" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Unit reserved" })).toBeVisible();
  const res = (await db<{ id: number; status: string }>("SELECT id, status FROM reservations WHERE vendor_id = 'V-112' ORDER BY id DESC LIMIT 1"))[0];
  expect(res.status).toBe("holding");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '106'"))[0].status).toBe("reserved");

  await db("UPDATE reservations SET hold_until = NOW() - interval '1 minute' WHERE id = $1", [res.id]);
  await db("UPDATE reservations SET hold_until = NOW() - interval '1 hour' WHERE id = 1");
  job("holds");
  expect((await db<{ status: string }>("SELECT status FROM reservations WHERE id = $1", [res.id]))[0].status).toBe("lapsed");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '106'"))[0].status).toBe("available");
  expect((await db<{ status: string }>("SELECT status FROM reservations WHERE id = 1"))[0].status).toBe("proof_in_review");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '107'"))[0].status).toBe("reserved");
  const notes = await db<{ email: string }>(
    `SELECT u.email FROM notifications n JOIN users u ON u.id = n.user_id WHERE n.title = 'Reservation released' AND n.body LIKE '%106%'`);
  expect(notes.map((n) => n.email)).toEqual(expect.arrayContaining(["rey@bicolbrew.demo", "leasing@renttrack.demo"]));
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'RESERVATION_LAPSED' AND entity = 'Unit 106 -> V-112'")).length).toBe(1);
  await db("UPDATE reservations SET hold_until = '2026-12-12 10:00:00+00' WHERE id = 1");
});

test("M6-5 finance accepts Sari-Sari Express's ₱10,000.00 proof", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await openProof(page, "OR-RS-1210");
  const d = page.getByRole("region", { name: "Selected proof" });
  await d.getByRole("button", { name: "Accept and post to ledger" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Proof accepted" })).toContainText("Sari-Sari Express: ₱10,000.00 posted to the ledger as OR-RS-1210.");
  await expect(d).toContainText("Reservation confirmed, so Unit 107 will not be released.");
  expect((await db("SELECT 1 FROM payments WHERE reference = 'OR-RS-1210' AND vendor_id = 'V-111' AND amount = 10000")).length).toBe(1);
  expect((await db<{ status: string }>("SELECT status FROM reservations WHERE id = 1"))[0].status).toBe("confirmed");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '107'"))[0].status).toBe("reserved");
  expect((await db(`SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'leasing@renttrack.demo' AND n.title = 'Reservation confirmed'`)).length).toBeGreaterThan(0);
});

test("M6-5b the confirmed reservation becomes a lease with that vendor only", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces");
  await page.locator('[data-unit="107"]').getByRole("button", { name: "Assign Vendor" }).click();
  const m = page.getByRole("dialog", { name: "Assign vendor to Unit 107" });
  await expect(m.getByLabel("Vendor").locator("option")).toHaveCount(2);
  await expect(m.getByLabel("Vendor")).toHaveValue("V-111");
  await m.getByRole("button", { name: "Assign Vendor" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Vendor assigned" })).toBeVisible();
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '107'"))[0].status).toBe("occupied");
  expect((await db<{ closed: boolean }>("SELECT closed_at IS NOT NULL AS closed FROM reservations WHERE id = 1"))[0].closed).toBe(true);
});

test("M6-7 rejecting a proof after the hold deadline gives the vendor 24 hours", async ({ page, browser }) => {
  // A new hold for Bicol Brew on Unit 106 (its last one lapsed in M6-6).
  const staff = await browser.newPage();
  await loginAs(staff, "leasing@renttrack.demo", "/leasing");
  const r = await staff.request.post("/api/reservations", { headers: { Origin: BASE }, data: { unit: "106", vendorId: "V-112" } });
  expect(r.status()).toBe(201);
  await staff.close();

  await loginAs(page, "rey@bicolbrew.demo", "/portal");
  await page.goto("/portal/payments");
  await expect(page.locator("[data-hold-label]")).toHaveText("Pay and upload proof within");
  await page.locator("#pp-for").selectOption({ label: "Reservation fee · Unit 106 · ₱10,000.00" });
  await page.locator("#pp-amt").fill("10000");
  await page.locator("#pp-date").fill(manilaToday());
  await page.locator("#pp-ref").fill("OR-BB-DEMO-01");
  await page.getByLabel("Receipt file").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Proof submitted" })).toContainText("Your Unit 106 hold is paused until they decide.");
  await expect(page.locator("[data-hold-label]")).toHaveText("Proof under review · hold paused");

  const res = (await db<{ id: number }>("SELECT id FROM reservations WHERE vendor_id = 'V-112' AND status = 'proof_in_review'"))[0];
  await db("UPDATE reservations SET hold_until = NOW() - interval '2 hours' WHERE id = $1", [res.id]);
  job("holds"); // still in review: not released
  expect((await db<{ status: string }>("SELECT status FROM reservations WHERE id = $1", [res.id]))[0].status).toBe("proof_in_review");

  const fin = await browser.newPage();
  await loginAs(fin, "finance@renttrack.demo", "/finance");
  await openProof(fin, "OR-BB-DEMO-01");
  await expect(fin.getByRole("region", { name: "Selected proof" }).getByRole("link", { name: /Open receipt.png/ })).toBeVisible();
  await fin.getByRole("button", { name: "Reject…" }).click();
  const m = fin.getByRole("dialog", { name: "Reject this proof?" });
  await m.getByRole("button", { name: "Reject proof" }).click();
  await expect(m.getByText("Choose a reason.")).toBeVisible();
  await m.getByRole("radio", { name: "Receipt is blurry or cut off" }).check();
  await m.getByRole("button", { name: "Reject proof" }).click();
  await expect(fin.getByRole("alert").filter({ hasText: "Proof rejected" })).toBeVisible();
  await fin.close();

  const after = (await db<{ status: string; hours: number }>(
    "SELECT status, EXTRACT(EPOCH FROM (hold_until - NOW())) / 3600 AS hours FROM reservations WHERE id = $1", [res.id]))[0];
  expect(after.status).toBe("holding");
  expect(Number(after.hours)).toBeGreaterThan(23.9);
  expect(Number(after.hours)).toBeLessThanOrEqual(24);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'RESERVATION_HOLD_RESUMED'")).length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator("[data-hold-label]")).toHaveText("Pay and upload proof within");
});

test("M6 RBAC: vendors and other staff can't review proofs", async ({ page }) => {
  await loginAs(page, "mila@sarisariexpress.demo", "/portal");
  expect((await page.request.post(`/api/proofs/${await proofId("DS-880214")}/accept`, { headers: { Origin: BASE } })).status()).toBe(403);
  expect((await page.request.post("/api/reservations", { headers: { Origin: BASE }, data: { unit: "201", vendorId: "V-111" } })).status()).toBe(403);
  const res = await page.goto("/finance/proofs");
  expect(res?.status()).toBe(403);
  await page.context().clearCookies();
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  expect((await page.request.post(`/api/proofs/${await proofId("DS-880214")}/reject`, { headers: { Origin: BASE }, data: { code: "proof_unreadable", note: "" } })).status()).toBe(403);
});

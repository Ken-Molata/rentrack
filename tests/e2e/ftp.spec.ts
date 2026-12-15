// Functional Test Plan (JU, KH, JO): the cases that no other spec covers, run step by step as the plan
// writes them. Each test saves a screenshot to docs/test-evidence/ftp/<ID>.jpg as evidence.
// The other plan cases are covered by the specs named in tools/ftp_map.json.
// Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, login, loginAs, PW } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1e1f1a50000000049454e44ae426082", "hex");
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: PDF });
const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const shot = (page: Page, id: string) => page.screenshot({ path: `docs/test-evidence/ftp/${id}.jpg`, type: "jpeg", quality: 60, fullPage: true });
const uid = async (email: string) => (await db<{ id: number }>("SELECT id FROM users WHERE email = $1", [email]))[0].id;
const notesFor = async (email: string, like: string) =>
  db("SELECT 1 FROM notifications WHERE user_id = $1 AND (title ILIKE $2 OR body ILIKE $2)", [await uid(email), like]);

async function step1(page: Page, email: string) {
  await page.locator("#ap-email").fill(email);
  await page.locator("#ap-email2").fill(email);
  await page.locator("#ap-mob").fill("0917 555 0177");
  await page.locator("#ap-pw").fill("Applicant#2026");
  await page.locator("#ap-pw2").fill("Applicant#2026");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "2. Owner, business and unit" })).toBeVisible();
}
async function step2(page: Page, o: Record<string, string>) {
  await page.locator("#ap-name").fill(o.name);
  await page.locator("#ap-bd").fill("1990-04-12");
  await page.locator("#ap-addr").fill("Purok 4, Barangay Concepcion, Naga City");
  await page.locator("#ap-idn").fill(o.idno);
  await page.locator("#ap-biz").fill(o.biz);
  await page.locator("#ap-regno").fill(o.regno);
  await page.locator("#ap-tin").fill(o.tin);
  if (o.unit) await page.locator("#ap-unit").selectOption(o.unit);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /3\. / })).toBeVisible();
}
async function snap(page: Page, button: string, dialog: string, retake = false) {
  await page.getByRole("button", { name: button }).click();
  const cam = page.getByRole("dialog", { name: dialog });
  await cam.getByRole("button", { name: "Take photo" }).click();
  if (retake) { await cam.getByRole("button", { name: "Retake" }).click(); await cam.getByRole("button", { name: "Take photo" }).click(); }
  await cam.getByRole("button", { name: "Use photo" }).click();
  await expect(cam).toHaveCount(0);
}

// ---------- Part 1 ----------
test("JU-1 public unit listing: floors, type filter, no tenant names", async ({ page }) => {
  await page.goto("/units");
  await page.getByRole("button", { name: "Floor 2" }).click();
  await expect(page.locator("button[data-unit='201']")).toBeVisible();
  await page.getByRole("button", { name: "Floor 1" }).click();
  await expect(page.locator("button[data-unit='104']")).toContainText(/104/);
  const all = await page.locator("button[data-unit]").count();
  const sel = page.getByLabel("Unit type");
  const opts = await sel.locator("option").allTextContents();
  await sel.selectOption({ index: 1 });
  const filtered = await page.locator("button[data-unit]").count();
  expect(filtered).toBeLessThanOrEqual(all);
  await sel.selectOption({ index: 0 });
  await expect(page.locator("button[data-unit]")).toHaveCount(all);
  const body = await page.locator("body").innerText();
  for (const s of ["John's Coffee", "Tech Haven", "Boutique 7", "Kusina", "Juan Dela Cruz"]) expect(body).not.toContain(s);
  expect(opts.length).toBeGreaterThan(1);
  await shot(page, "JU-1");
});

test("JU-2 unit details panel and Apply for this unit opens the form with the unit chosen", async ({ page }) => {
  await page.goto("/units");
  await page.locator("button[data-unit='106']").click();
  const panel = page.locator("[data-selected='106']");
  for (const t of ["Monthly rent", "Deposit", "Utilities", "Availability"]) await expect(panel).toContainText(t);
  await shot(page, "JU-2");
  await page.getByRole("link", { name: "Apply for Unit 106" }).click();
  await expect(page).toHaveURL(/\/apply\?unit=106$/);
  await step1(page, "ftp.unit106@test.demo");
  await expect(page.locator("#ap-unit")).toHaveValue("106");
});

test("JU-4 lockout after 5 wrong passwords, admin Unlock lets the user in", async ({ page, browser }) => {
  for (let i = 0; i < 5; i++) { await login(page, "rey@bicolbrew.demo", "Wrong#Pass1"); await page.waitForLoadState("networkidle"); }
  await login(page, "rey@bicolbrew.demo", PW);
  await expect(page.getByText(/Locked|locked/).first()).toBeVisible();
  expect((await db<{ status: string }>("SELECT status FROM users WHERE email = 'rey@bicolbrew.demo'"))[0].status).toBe("locked");
  const a = await (await browser.newContext()).newPage();
  await loginAs(a, "admin@renttrack.demo", "/admin");
  await a.goto("/admin/users?q=rey%40bicolbrew.demo");
  await a.getByRole("button", { name: "Unlock" }).click();
  await expect(a.getByRole("status").filter({ hasText: "Account unlocked" })).toBeVisible();
  await a.context().close();
  await page.context().clearCookies();
  await loginAs(page, "rey@bicolbrew.demo", "/portal");
  await shot(page, "JU-4");
});

test("JU-10, JU-11, JU-12, JU-13 documents step: owner note, ID front first, selfie retake, optional documents; submit", async ({ page }) => {
  await page.goto("/apply");
  await step1(page, "ftp.owner@test.demo");
  await step2(page, { name: "Teresa M. Abad", idno: "PSN-DEMO-8801", biz: "Abad Native Delicacies", regno: "DTI-DEMO-8801", tin: "388-112-901-000", unit: "106" });
  const main = (await page.locator("main").innerText());
  // JU-10
  expect(main).toContain("business owner. Applications filed by a representative are not accepted.");
  expect(main.toLowerCase()).not.toContain("authorization letter");
  // JU-13
  for (const k of ["bir", "brgy"]) await expect(page.locator(`[data-doc='${k}']`)).toContainText("Not required. Submit if available.");
  // JU-11: back is locked until the front is taken; no file chooser for the ID or selfie
  await expect(page.getByLabel("File for Government-issued ID")).toHaveCount(0);
  await expect(page.getByLabel("File for Selfie")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take photo of the back of the ID" })).toBeDisabled();
  await expect(page.getByText("Take the photo of the front of the ID first")).toBeVisible();
  await shot(page, "JU-11");
  await snap(page, "Take photo of the front of the ID", "Take a photo of the front of your ID");
  await snap(page, "Take photo of the back of the ID", "Take a photo of the back of your ID");
  await expect(page.locator("[data-doc='idcard']")).toContainText("Uploaded");
  // JU-12: selfie with Retake
  await snap(page, "Take selfie", "Take a selfie", true);
  await expect(page.locator("[data-doc='selfie']")).toContainText("checks passed");
  await shot(page, "JU-12");
  // JU-13: only the required items
  await page.getByLabel("File for DTI registration certificate").setInputFiles(pdf("dti.pdf"));
  await page.getByLabel("File for Mayor's or Business Permit").setInputFiles(pdf("permit.pdf"));
  await page.getByLabel("File for Sanitary Permit").setInputFiles(pdf("sanitary.pdf"));
  await page.locator("#ap-pno").fill("NC-BP-DEMO-8801");
  await page.locator("#ap-pexp").fill("2027-12-31");
  await shot(page, "JU-13");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "4. Review and submit" })).toBeVisible();
  await page.getByText("I confirm the information is true").click();
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText("Application submitted")).toBeVisible();
  const a = (await db<{ status: string; n: number }>("SELECT a.status, (SELECT COUNT(*)::int FROM documents d WHERE d.application_id = a.id AND d.doc_type IN ('bir_2303','barangay_clearance')) n FROM applications a JOIN users u ON u.id = a.user_id WHERE u.email = 'ftp.owner@test.demo'"))[0];
  expect(a).toEqual({ status: "pending_verification", n: 0 });
  await shot(page, "JU-10");
});

// ---------- Part 2 ----------
test("KH-2 My Ledger lists entries with a running balance and offers the statement download", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/ledger");
  await expect(page.getByRole("heading", { name: "My Ledger" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Running balance");
  let printed = false;
  await page.exposeFunction("__printed", () => { printed = true; });
  await page.evaluate(() => { window.print = () => (window as unknown as { __printed: () => void }).__printed(); });
  await page.getByRole("button", { name: "Download statement (PDF)" }).click();
  await expect.poll(() => printed).toBe(true);
  await shot(page, "KH-2");
});

test("KH-3 My Profile: contact saves, password change works, business name is read-only", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/profile");
  await expect(page.locator("dl.kv")).toContainText("John's Coffee");
  await expect(page.locator("input[value=\"John's Coffee\"]:not([readonly]):not([disabled])")).toHaveCount(0);
  await page.getByLabel("Mobile number").fill("0917 000 4411");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contact saved" })).toBeVisible();
  await page.goto("/portal/profile");
  await page.getByLabel("Current password").fill(PW);
  await page.getByRole("textbox", { name: "New password", exact: true }).fill("Juan#Coffee2027");
  await page.getByLabel("Confirm new password").fill("Juan#Coffee2027");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();
  await shot(page, "KH-3");
  await page.context().clearCookies();
  await login(page, "juan@johnscoffee.demo", "Juan#Coffee2027");
  await expect(page).toHaveURL(/\/portal/);
  // change it back
  await page.goto("/portal/profile");
  await page.getByLabel("Current password").fill("Juan#Coffee2027");
  await page.getByRole("textbox", { name: "New password", exact: true }).fill(PW);
  await page.getByLabel("Confirm new password").fill(PW);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();
});

test("KH-6 permit upload: a matching name is Pending Review, a different business name is refused", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/compliance");
  const fill = async (biz: string, no: string) => {
    await page.locator("#ptype").selectOption("renewal");
    await page.locator("#pbiz").fill(biz);
    await page.locator("#powner").fill("Juan Dela Cruz");
    await page.getByRole("button", { name: "Valid PDF" }).click();
    await page.locator("#pno").fill(no);
    await page.locator("#pexp").fill("2027-11-30");
    await page.getByLabel(/I confirm this permit is authentic/).check();
    await page.getByRole("button", { name: "Submit Document for Review" }).click();
  };
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM permits WHERE vendor_id = 'V-104'"))[0].n;
  await fill("Johns Cafe", "NC-BP-DEMO-0104Y");
  await expect(page.locator("main")).toContainText(/business name/i);
  expect((await db<{ n: number }>("SELECT COUNT(*)::int n FROM permits WHERE vendor_id = 'V-104'"))[0].n).toBe(before);
  await shot(page, "KH-6-refused");
  await page.goto("/portal/compliance");
  const owner = (await db<{ owner_name: string }>("SELECT owner_name FROM vendors WHERE id = 'V-104'"))[0].owner_name;
  await page.locator("#ptype").selectOption("renewal");
  await page.locator("#pbiz").fill("John's Coffee");
  await page.locator("#powner").fill(owner);
  await page.getByRole("button", { name: "Valid PDF" }).click();
  await page.locator("#pno").fill("NC-BP-DEMO-0104X");
  await page.locator("#pexp").fill("2027-11-30");
  await page.getByLabel(/I confirm this permit is authentic/).check();
  await page.getByRole("button", { name: "Submit Document for Review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Permit submitted for review" })).toBeVisible();
  expect((await db<{ status: string }>("SELECT status FROM permits WHERE vendor_id = 'V-104' ORDER BY id DESC LIMIT 1"))[0].status).toBe("pending_review");
  await shot(page, "KH-6");
});

test("KH-7 vendor uploads a proof: Pending review, balance unchanged, visible to Finance", async ({ page, browser }) => {
  const bal = async () => (await db<{ b: string }>("SELECT ((SELECT COALESCE(SUM(amount),0) FROM charges WHERE vendor_id='V-104') - (SELECT COALESCE(SUM(amount),0) FROM payments WHERE vendor_id='V-104'))::text b"))[0].b;
  const before = await bal();
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/payments");
  const form = page.getByRole("region", { name: "Upload proof of payment" });
  await page.locator("#pp-for").selectOption({ index: 1 });
  await page.locator("#pp-amt").fill("15000");
  await page.locator("#pp-date").fill(today());
  await page.locator("#pp-ref").fill("OR-DEMO-5001");
  await form.locator("input[type=file]").setInputFiles(png("receipt.png"));
  await form.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.locator("main")).toContainText("OR-DEMO-5001");
  expect((await db<{ status: string }>("SELECT status FROM payment_proofs WHERE reference = 'OR-DEMO-5001'"))[0].status).toBe("pending");
  expect(await bal()).toBe(before);
  await shot(page, "KH-7");
  const f = await (await browser.newContext()).newPage();
  await loginAs(f, "finance@renttrack.demo", "/finance");
  await f.goto("/finance/proofs");
  await f.getByText("₱15,000.00 · just now").click();
  await expect(f.getByRole("region", { name: "Selected proof" })).toContainText("OR-DEMO-5001");
  await shot(f, "KH-7-finance");
  await f.context().close();
});

test("KH-16 Add walk-in applicant opens the same application form", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications");
  await page.getByRole("link", { name: "Add walk-in applicant" }).click();
  await expect(page).toHaveURL(/\/apply$/);
  await expect(page.getByRole("heading", { name: "1. Create your account" })).toBeVisible();
  await shot(page, "KH-16");
});

test("KH-18 compliance review tabs each load", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/admin/compliance");
  const tabs = page.getByRole("navigation", { name: "Permit filter" }).getByRole("link");
  const names = await tabs.allTextContents();
  expect(names.length).toBeGreaterThanOrEqual(6);
  for (let i = 0; i < names.length; i++) {
    const r = await page.goto((await tabs.nth(i).getAttribute("href"))!);
    expect(r!.status()).toBe(200);
    await expect(page.getByRole("navigation", { name: "Permit filter" }).getByRole("link").nth(i)).toHaveAttribute("aria-current", "page");
  }
  await shot(page, "KH-18");
});

test("KH-19 compliance records a violation for V-101 and the vendor is notified", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/admin/violations?v=V-101");
  await page.getByRole("button", { name: "Record violation" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Record a violation" });
  await dlg.locator("#vr-v").selectOption("V-101");
  await dlg.locator("#vr-t2").selectOption({ index: 1 });
  await dlg.locator("#vr-d").fill("Boxes left in the walkway in front of the unit at 10 AM.");
  await dlg.getByRole("button", { name: "Record violation" }).click();
  await expect(page.getByText("Violation recorded").first()).toBeVisible();
  expect((await db("SELECT 1 FROM violations WHERE vendor_id = 'V-101' AND description LIKE 'Boxes left%'")).length).toBe(1);
  expect((await notesFor("ramon@techhaven.demo", "%violation%")).length).toBeGreaterThan(0);
  await shot(page, "KH-19");
});

test("KH-21 Space Allocation: floors and status filter", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces");
  await page.getByLabel("Status").selectOption({ label: "Occupied" });
  await expect(page.locator("[data-unit='104']")).toBeVisible();
  await expect(page.locator("[data-unit='106']")).toHaveCount(0);
  await page.getByLabel("Status").selectOption({ label: "Available" });
  await expect(page.locator("[data-unit='106']")).toBeVisible();
  await expect(page.locator("[data-unit='104']")).toHaveCount(0);
  await shot(page, "KH-21");
  await page.getByLabel("Status").selectOption({ label: "All statuses" });
  await page.getByLabel("Floor").selectOption({ label: "Floor 2" });
  await expect(page.locator("[data-unit='201']")).toBeVisible();
});

test("KH-22 add unit 301, edit its rent, the public page shows the new rent", async ({ page }) => {
  // Screen map: Add Unit and Edit Unit belong to Admin and Property Manager; the Leasing Officer is refused.
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces/new");
  await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  await page.context().clearCookies();
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/spaces/new");
  await page.getByLabel("Unit code").fill("301");
  const floor = page.getByLabel("Floor");
  if (await floor.evaluate((e) => e.tagName) === "SELECT") await floor.selectOption({ index: (await floor.locator("option").count()) - 1 }); else await floor.fill("3");
  await page.getByLabel("Size (m²)").fill("20");
  await page.getByLabel("Base rent (₱ / month)").fill("9000");
  await page.getByRole("button", { name: "Save Unit" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Unit 301 created" })).toBeVisible();
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '301'"))[0].status).toBe("available");
  await page.goto("/admin/spaces/301/edit");
  await page.getByLabel("Base rent (₱ / month)").fill("9500");
  await page.getByRole("button", { name: "Save Unit" }).click();
  await expect(page).toHaveURL(/\/admin\/spaces\/301$/);
  await page.goto("/units");
  for (const f of ["Floor 3", "Floor 2", "Floor 1"]) { const b = page.getByRole("button", { name: f }); if (await b.count()) { await b.click(); if (await page.locator("button[data-unit='301']").count()) break; } }
  await page.locator("button[data-unit='301']").click();
  await expect(page.locator("[data-selected='301']")).toContainText("9,500");
  await shot(page, "KH-22");
});

test("KH-23 reserve Unit 202 for V-112: Reserved with countdown, vendor sees it", async ({ page, browser }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces/202");
  await page.getByRole("button", { name: "Reserve for vendor" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("select").selectOption("V-112");
  await dlg.getByRole("button", { name: "Reserve for vendor" }).click();
  await expect(page.locator("main")).toContainText(/Reserved/);
  expect((await db("SELECT 1 FROM reservations WHERE unit_code = '202' AND vendor_id = 'V-112'")).length).toBe(1);
  await shot(page, "KH-23");
  const v = await (await browser.newContext()).newPage();
  await loginAs(v, "rey@bicolbrew.demo", "/portal");
  await v.goto("/portal/payments");
  await expect(v.locator("main")).toContainText("202");
  await shot(v, "KH-23-vendor");
  await v.context().close();
});

test("KH-24 assign the newly verified vendor to Unit 106: lease created, unit Occupied", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces");
  await page.locator('[data-unit="106"]').getByRole("button", { name: "Assign Vendor" }).click();
  const dlg = page.getByRole("dialog", { name: "Assign vendor to Unit 106" });
  await dlg.getByLabel("Vendor").selectOption({ index: 1 });
  await dlg.getByRole("button", { name: "Assign Vendor" }).click();
  await expect(dlg).toHaveCount(0);
  expect((await db<{ n: number }>("SELECT COUNT(*)::int n FROM leases WHERE unit_code = '106' AND status IN ('active','conditional')"))[0].n).toBe(1);
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '106'"))[0].status).toBe("occupied");
  await shot(page, "KH-24");
});

// ---------- Part 3 ----------
test("JO-1 Rent & Dues: month and charge type change the totals", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/billing");
  const text = () => page.locator("main").innerText();
  const first = await text();
  await page.getByLabel("Charge type").selectOption({ label: "Penalty" });
  await expect(page).toHaveURL(/type=late_penalty/);
  const filtered = await text();
  expect(filtered).not.toBe(first);
  await page.getByLabel("Previous period").click();
  await expect(page).toHaveURL(/period=/);
  await expect(page.locator("main")).not.toContainText("December 2026");
  expect(await text()).not.toBe(filtered);
  await shot(page, "JO-1");
});

test("JO-9 Unit holds table lists each hold with vendor, end and status", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/finance/proofs");
  const holds = page.locator("table").filter({ hasText: "Hold ends" });
  await expect(holds).toContainText("202");
  await expect(holds).toContainText(/Bicol Brew|V-112/);
  await shot(page, "JO-9");
});

test("JO-10 Send Notice to V-205 reaches lito's notifications", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger");
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM notifications WHERE user_id = $1", [await uid("lito@kusinaexpress.demo")]))[0].n;
  await page.locator("tr", { hasText: "V-205" }).getByText("Send Notice").click();
  await expect.poll(async () => (await db<{ n: number }>("SELECT COUNT(*)::int n FROM notifications WHERE user_id = $1", [await uid("lito@kusinaexpress.demo")]))[0].n).toBe(before + 1);
  await shot(page, "JO-10");
});

test("JO-12 Tenants & Vendors: search, filters, export and every profile tab", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/vendors?q=Coffee");
  await expect(page.locator("main")).toContainText("John's Coffee");
  await expect(page.locator("main")).not.toContainText("Boutique 7");
  await page.getByLabel("Account status").selectOption({ index: 1 });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Permit status").selectOption({ index: 1 });
  await page.waitForLoadState("networkidle");
  await page.goto("/admin/vendors");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
  await shot(page, "JO-12");
  await page.goto("/admin/vendors/V-104");
  const nav = page.getByRole("navigation", { name: "Vendor sections" });
  for (const t of ["Overview", "Lease", "Permits", "Ledger", "Activity"]) {
    await nav.getByRole("link", { name: new RegExp(`^${t}`) }).click();
    await expect(nav.getByRole("link", { name: new RegExp(`^${t}`) })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.locator("main")).toContainText("Recent activity");
  await shot(page, "JO-12-tabs");
});

test("JO-16 suspend V-104 then Lift suspension restores normal access", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/violations?v=V-104");
  const sel = page.getByRole("region", { name: "Selected vendor" });
  await sel.getByRole("button", { name: "Suspend vendor" }).click();
  const dlg = page.getByRole("dialog", { name: "Suspend John's Coffee?" });
  await dlg.locator("#vs-r").fill("Three violations in twelve months; warned twice.");
  await dlg.getByRole("button", { name: "Suspend vendor" }).click();
  await expect(page.getByText("Vendor suspended")).toBeVisible();
  // Lift suspension is offered once the cause is cleared (balance ₱0.00 or a new permit approved): Finance posts the balance.
  const f = await (await page.context().browser()!.newContext()).newPage();
  await loginAs(f, "finance@renttrack.demo", "/finance");
  const owed = (await db<{ b: string }>("SELECT ((SELECT COALESCE(SUM(amount),0) FROM charges WHERE vendor_id='V-104') - (SELECT COALESCE(SUM(amount),0) FROM payments WHERE vendor_id='V-104'))::numeric(12,2)::text b"))[0].b;
  await f.goto("/admin/ledger");
  await f.getByRole("button", { name: "Record Payment" }).click();
  const d = f.getByRole("dialog", { name: "Record Payment" });
  await d.getByLabel("Vendor").selectOption("V-104");
  await d.getByLabel("Amount (₱)").fill(owed);
  await d.getByLabel("Official receipt / reference no.").fill("OR-DEMO-6104");
  await d.getByRole("button", { name: "Record Payment" }).click();
  await expect(f.getByRole("status").filter({ hasText: "Payment recorded" })).toBeVisible();
  await f.context().close();
  await page.reload();
  await expect(sel.getByText("Ready to lift suspension")).toBeVisible();
  await sel.getByRole("button", { name: "Lift suspension" }).click();
  await expect(page.getByText("Suspension lifted").first()).toBeVisible();
  await expect.poll(async () => (await db<{ standing: string }>("SELECT standing FROM vendors WHERE id = 'V-104'"))[0].standing).not.toBe("suspended");
  await shot(page, "JO-16");
});

test("JO-20 deactivate a staff user, login refused, reactivate, login works", async ({ page, browser }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.goto("/admin/users");
  const add = page.getByRole("region", { name: "Add user" });
  await add.locator("#u-name").fill("QA Staff");
  await add.locator("#u-email").fill("qa.staff@renttrack.demo");
  await add.locator("#u-role").selectOption("front_desk");
  await add.getByRole("button", { name: "Create user" }).click();
  const link = await page.locator("#pw-link-v").inputValue();
  await page.getByRole("button", { name: "Done" }).click();
  const s = await (await browser.newContext()).newPage();
  await s.goto(link);
  await s.getByLabel("New password").fill("QaStaff#2026");
  await s.getByLabel("Confirm password").fill("QaStaff#2026");
  await s.getByRole("button", { name: "Update password" }).click();
  await expect(s).toHaveURL(/\/login/);
  await page.goto("/admin/users?q=qa.staff");
  await page.getByRole("button", { name: "Deactivate" }).click();
  await page.getByLabel("Type DEACTIVATE to confirm").fill("DEACTIVATE");
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByRole("status").filter({ hasText: "User deactivated" })).toBeVisible();
  await login(s, "qa.staff@renttrack.demo", "QaStaff#2026");
  await expect(s).toHaveURL(/\/login/);
  await shot(s, "JO-20-refused");
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByRole("status").filter({ hasText: "User reactivated" })).toBeVisible();
  await login(s, "qa.staff@renttrack.demo", "QaStaff#2026");
  await expect(s).toHaveURL(/\/frontdesk$/);
  await shot(page, "JO-20");
  await s.context().close();
});

test("JO-21 audit log search and date filter show the test actions; no edit controls", async ({ page }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.goto(`/admin/users?aq=USER_DEACTIVATED&date=${today()}`);
  await expect(page.locator("main")).toContainText(/USER_DEACTIVATED|User deactivated/i);
  await expect(page.locator("main")).toContainText("qa.staff");
  await page.goto(`/admin/users?aq=VIOLATION`);
  await expect(page.locator("main")).toContainText(/VIOLATION/i);
  await expect(page.getByRole("button", { name: /Edit|Delete/ })).toHaveCount(0);
  await shot(page, "JO-21");
});

test("JO-28 two-sided: staff payment shows in Ramon's ledger; Ramon's proof shows in Finance queue", async ({ page, browser }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger");
  await page.getByRole("button", { name: "Record Payment" }).click();
  const d = page.getByRole("dialog", { name: "Record Payment" });
  await d.getByLabel("Vendor").selectOption("V-101");
  await d.getByLabel("Amount (₱)").fill("1,000.00");
  await d.getByLabel("Official receipt / reference no.").fill("OR-DEMO-7001");
  await d.getByRole("button", { name: "Record Payment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Payment recorded" })).toBeVisible();
  const r = await (await browser.newContext()).newPage();
  await loginAs(r, "ramon@techhaven.demo", "/portal");
  await r.goto("/portal/ledger");
  await expect(r.locator("main")).toContainText("OR-DEMO-7001");
  await shot(r, "JO-28-vendor-ledger");
  await r.goto("/portal/payments");
  const form = r.getByRole("region", { name: "Upload proof of payment" });
  await r.locator("#pp-for").selectOption({ index: 1 });
  await r.locator("#pp-amt").fill("2000");
  await r.locator("#pp-date").fill(today());
  await r.locator("#pp-ref").fill("OR-DEMO-7002");
  await form.locator("input[type=file]").setInputFiles(png("receipt.png"));
  await form.getByRole("button", { name: "Submit for review" }).click();
  await expect(r.locator("main")).toContainText("OR-DEMO-7002");
  await r.context().close();
  await page.goto("/finance/proofs");
  await page.getByText(/₱2,000\.00 · (just now|1 min ago)/).click();
  await expect(page.getByRole("region", { name: "Selected proof" })).toContainText("OR-DEMO-7002");
  await shot(page, "JO-28");
});

test("JO-14 Property Manager records a violation and the vendor is notified", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/violations?v=V-103");
  await page.getByRole("button", { name: "Record violation" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Record a violation" });
  await dlg.locator("#vr-v").selectOption("V-103");
  await dlg.locator("#vr-t2").selectOption({ index: 1 });
  await dlg.locator("#vr-d").fill("Cooking smoke vented into the hallway during lunch hours.");
  await dlg.getByRole("button", { name: "Record violation" }).click();
  await expect(page.getByText("Violation recorded").first()).toBeVisible();
  expect((await db("SELECT 1 FROM violations WHERE vendor_id = 'V-103' AND description LIKE 'Cooking smoke%'")).length).toBe(1);
  expect((await notesFor("rosa@kusinanirosa.demo", "%violation%")).length).toBeGreaterThan(0);
  await shot(page, "JO-14");
});

test("JO-18 Front Desk lookup: V-104 shows no amounts; V-108 is not authorized", async ({ page }) => {
  await loginAs(page, "frontdesk@renttrack.demo", "/frontdesk");
  await page.goto("/frontdesk?q=V-104");
  await expect(page.locator("main")).toContainText("John's Coffee");
  await expect(page.locator("main")).not.toContainText("₱");
  await shot(page, "JO-18-V-104");
  await page.goto("/frontdesk?q=V-108");
  await expect(page.locator("[data-access=denied]")).toContainText("Not authorized — V-108 Boutique 7");
  await expect(page.locator("main")).toContainText("Ask the vendor to contact the property office.");
  await expect(page.locator("main")).not.toContainText("₱");
  await shot(page, "JO-18");
});

test("JO-29 (run last) admin terminates and bans V-205: lease ends, unit Available, login refused", async ({ page }) => {
  const unit = (await db<{ unit_code: string }>("SELECT unit_code FROM leases WHERE vendor_id = 'V-205' AND status IN ('active','conditional','ending') LIMIT 1"))[0]?.unit_code;
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.goto("/admin/violations?v=V-205");
  // Terminate is offered at the violation limit (or 90 days unpaid): violations are recorded until V-205 has 4.
  const active = async () => (await db<{ n: number }>("SELECT COUNT(*)::int n FROM violations WHERE vendor_id = 'V-205' AND status = 'active'"))[0].n;
  for (let i = 0; (await active()) < 4 && i < 4; i++) {
    await page.getByRole("button", { name: "Record violation" }).first().click();
    const rec = page.getByRole("dialog", { name: "Record a violation" });
    await rec.locator("#vr-v").selectOption("V-205");
    await rec.locator("#vr-t2").selectOption({ index: 1 });
    await rec.locator("#vr-d").fill(`Grease dumped in the shared drain behind the unit (${i + 1}).`);
    await rec.getByRole("button", { name: "Record violation" }).click();
    await expect(rec).toHaveCount(0);
    await page.goto("/admin/violations?v=V-205");
  }
  await page.getByRole("region", { name: "Selected vendor" }).getByRole("button", { name: "Terminate and ban" }).click();
  const dlg = page.getByRole("dialog", { name: /Terminate and ban/ });
  await dlg.locator("#vt-r").fill("Unpaid balance and repeated violations; final notice ignored.");
  await dlg.locator("#vt-c").fill("TERMINATE");
  await dlg.getByRole("button", { name: "Terminate and ban" }).click();
  await expect.poll(async () => (await db<{ status: string }>("SELECT status FROM users WHERE email = 'lito@kusinaexpress.demo'"))[0].status).toBe("banned");
  expect((await db("SELECT 1 FROM leases WHERE vendor_id = 'V-205' AND status IN ('active','conditional','ending')")).length).toBe(0);
  if (unit) expect((await db<{ status: string }>("SELECT status FROM units WHERE code = $1", [unit]))[0].status).toBe("available");
  await shot(page, "JO-29-admin");
  await page.context().clearCookies();
  await login(page, "lito@kusinaexpress.demo");
  await expect(page.getByRole("alert").filter({ hasText: "no longer active" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/banned/i);
  await shot(page, "JO-29");
});

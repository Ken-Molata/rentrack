// 07 M4. Applications and verification. Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, login, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: PDF });
const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

async function step1(page: Page, email = "carmen.rivera@lutong.demo") {
  await page.locator("#ap-email").fill(email);
  await page.locator("#ap-email2").fill(email);
  await page.locator("#ap-mob").fill("0917 555 0188");
  await page.locator("#ap-pw").fill("Lutong#2026");
  await page.locator("#ap-pw2").fill("Lutong#2026");
  await expect(page.getByText("Valid mobile number")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "2. Owner, business and unit" })).toBeVisible();
}

async function step2(page: Page, o: Partial<Record<string, string>> = {}) {
  const v = { name: "Carmen D. Rivera", bday: "1991-08-03", addr: "Purok 2, Barangay Tinago, Naga City", idno: "PSN-DEMO-7720",
    biz: "Tinago Lutong Bahay", regno: "DTI-DEMO-2101", tin: "301-554-118-000", unit: "106", ...o };
  await page.locator("#ap-name").fill(v.name);
  await page.locator("#ap-bd").fill(v.bday);
  await page.locator("#ap-addr").fill(v.addr);
  await page.locator("#ap-idn").fill(v.idno);
  await page.locator("#ap-biz").fill(v.biz);
  await page.locator("#ap-regno").fill(v.regno);
  await page.locator("#ap-tin").fill(v.tin);
  await page.locator("#ap-unit").selectOption(v.unit);
}

async function snap(page: Page, button: string, dialog: string) {
  await page.getByRole("button", { name: button }).click();
  const cam = page.getByRole("dialog", { name: dialog });
  await cam.getByRole("button", { name: "Take photo" }).click();
  await cam.getByRole("button", { name: "Use photo" }).click();
  await expect(cam).toHaveCount(0);
}

test("M4-1 /apply has four steps, a no-codes notice and no code fields", async ({ page }) => {
  await page.goto("/apply");
  await expect(page.getByRole("heading", { name: "1. Create your account" })).toBeVisible();
  const steps = page.getByRole("navigation", { name: "Application steps" });
  for (const s of ["Account", "Owner and business", "Documents", "Review"]) await expect(steps).toContainText(s);
  await expect(page.getByText("No codes to enter")).toBeVisible();
  const body = (await page.locator("main").innerText()).toLowerCase();
  expect(body).not.toMatch(/\botp\b|one-time|verification code|sms code to|enter the code/);
  await expect(page.locator("input[autocomplete='one-time-code']")).toHaveCount(0);
});

test("M4-2 invalid mobile: message, Continue disabled, items left with Show me", async ({ page }) => {
  await page.goto("/apply");
  await page.locator("#ap-mob").fill("0917 55");
  await expect(page.getByText("Use an 11-digit number starting with 09, e.g. 0917 555 0143.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(page.getByText("5 items left to fix")).toBeVisible();
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(page.getByText("Email is required.")).toBeVisible();
  await expect(page.getByText("Password is required.")).toBeVisible();
});

test("M4-3, M4-4, M4-5, M4-6, M4-7 registry check and unit list on step 2", async ({ page }) => {
  await page.goto("/apply");
  await step1(page);
  // M4-7: only units that are Available now.
  const opts = await page.locator("#ap-unit option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  expect(opts).toEqual(["106", "201", "202"]);
  await expect(page.locator("#ap-unit option[value='106']")).toHaveText("Unit 106 · Kiosk · 20 m² · ₱10,000/mo");
  // M4-3
  await step2(page, { tin: "100-200-304-000" });
  await expect(page.getByText("This TIN is already registered to a vendor account. Log in instead, or visit the property office if you think this is a mistake.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  // M4-4
  await page.locator("#ap-tin").fill("301-554-118-000");
  await page.locator("#ap-biz").fill("John's Coffee");
  await expect(page.getByText("A vendor with this business name is already registered. If it's yours, log in. If not, use the exact name on your registration certificate, including any branch name.")).toBeVisible();
  // M4-5
  await page.locator("#ap-biz").fill("Tinago Lutong Bahay");
  await page.locator("#ap-tin").fill("552-552-552-000");
  const msg = "We can't accept this online. Please visit the property office with your valid ID.";
  await expect(page.getByText(msg)).toHaveCount(3);
  await expect(page.getByText("We can't continue this application online")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  expect((await page.content()).toLowerCase()).not.toContain("banned");
  // M4-6
  await page.locator("#ap-tin").fill("301-554-118-000");
  await expect(page.getByText("Valid TIN · not registered yet")).toBeVisible();
  await expect(page.getByText("Name available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
});

test("M4-8 a too-large file and a .heic file fail on their own; others keep their success", async ({ page }) => {
  await page.goto("/apply");
  await step1(page);
  await step2(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "3. Upload your documents" })).toBeVisible();
  // ID photos are taken with the camera only; the back waits for the front.
  await expect(page.getByLabel("File for Front of ID")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take photo of the back of the ID" })).toBeDisabled();
  await snap(page, "Take photo of the front of the ID", "Take a photo of the front of your ID");
  await expect(page.locator("[data-doc='id']")).toContainText(/id_front_\d+\.jpg · PDF, PNG or JPEG under 5 MB · checks passed/);
  await expect(page.getByRole("button", { name: "Take photo of the back of the ID" })).toBeEnabled();
  const big = Buffer.alloc(Math.round(7.2 * 1024 * 1024), 0x20);
  PDF.copy(big);
  await page.getByLabel("File for BIR Certificate of Registration (Form 2303)").setInputFiles({ name: "BIR_2303_scan.pdf", mimeType: "application/pdf", buffer: big });
  await expect(page.getByText("BIR_2303_scan.pdf is 7.2 MB. The limit is 5 MB. Compress it or scan at a lower resolution, then upload again.")).toBeVisible();
  await page.getByLabel("File for Barangay Business Clearance").setInputFiles({ name: "clearance_photo.heic", mimeType: "image/heic", buffer: Buffer.from("not an image") });
  await expect(page.getByText("clearance_photo.heic is not allowed. Upload a PDF, PNG or JPEG.")).toBeVisible();
  await expect(page.locator("[data-doc='bir'] button")).toHaveText(/Try again/);
  await expect(page.locator("[data-doc='id']")).toContainText("checks passed");
  // The server checks the real content too: a .pdf that isn't a PDF is refused.
  const r = await page.evaluate(async () => {
    const fd = new FormData(); fd.set("file", new File(["hello"], "fake.pdf", { type: "application/pdf" }));
    const res = await fetch("/api/apply/upload", { method: "POST", body: fd }); return { s: res.status, b: await res.json() };
  });
  expect(r).toEqual({ s: 422, b: { error: "fake.pdf is not allowed. Upload a PDF, PNG or JPEG." } });
});

test("5.6 full application: submit, reference issued, logged in, In review", async ({ page }) => {
  await page.goto("/apply?unit=106");
  await step1(page);
  await step2(page);
  await page.getByRole("button", { name: "Continue" }).click();
  for (const [label, f] of [
    ["DTI registration certificate", pdf("dti.pdf")], ["BIR Certificate of Registration (Form 2303)", pdf("bir.pdf")],
    ["Barangay Business Clearance", png("brgy.png")], ["Mayor's or Business Permit", pdf("permit.pdf")], ["Sanitary Permit", pdf("sanitary.pdf")]] as const) {
    await page.getByLabel(`File for ${label}`).setInputFiles(f);
  }
  // The ID and the selfie can only be taken with the camera: there is no file picker for them.
  await expect(page.getByLabel("File for Selfie")).toHaveCount(0);
  await snap(page, "Take photo of the front of the ID", "Take a photo of the front of your ID");
  await snap(page, "Take photo of the back of the ID", "Take a photo of the back of your ID");
  await expect(page.locator("[data-doc='idcard']")).toContainText("Uploaded");
  await snap(page, "Take selfie", "Take a selfie");
  await expect(page.locator("[data-doc='selfie']")).toContainText("checks passed");
  await expect(page.getByText("5 of 5 required uploaded")).toBeVisible();
  await page.locator("#ap-pno").fill("NC-BP-DEMO-2101");
  await page.locator("#ap-pexp").fill("2027-12-31");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "4. Review and submit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit application" })).toBeDisabled();
  await page.getByText("I confirm the information is true").click();
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText("Application submitted")).toBeVisible();
  await expect(page.getByText("Reference APP-2026-0148.")).toBeVisible();
  const a = (await db<{ status: string; check_result: string; n: number }>(
    "SELECT status, check_result, (SELECT COUNT(*)::int FROM documents WHERE application_id = 'APP-2026-0148') AS n FROM applications WHERE id = 'APP-2026-0148'"))[0];
  expect(a).toEqual({ status: "pending_verification", check_result: "no_match", n: 8 });
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'compliance_officer' AND n.title = 'New application'")).length).toBeGreaterThan(0);
  await page.locator("main").getByRole("link", { name: "Track my application" }).click();
  await expect(page.getByRole("heading", { name: "Your application" })).toBeVisible();
  await expect(page.getByText("In review", { exact: true }).first()).toBeVisible();
});

test("M4-9 a direct submit with a banned TIN is blocked with the generic message", async ({ page, request }) => {
  await page.goto("/apply");
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM applications"))[0].n;
  const r = await page.evaluate(async () => {
    const form = { email: "x.y@luckynew.demo", email2: "x.y@luckynew.demo", mobile: "09171112222", pw: "Lucky#20261", pw2: "Lucky#20261", name: "Dante R. Velasco",
      bday: "1979-08-22", addr: "Purok 1, Barangay Lerma, Naga City", idtype: "Driver's license", idno: "DL-DEMO-9999", biz: "Lucky New", btype: "retail", reg: "DTI",
      regno: "DTI-DEMO-9999", tin: "552-552-552-000", unit: "201", ptype: "later", pno: "", pexp: "", rep: false, consent: true };
    const res = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form, files: {} }) });
    return { s: res.status, t: await res.text() };
  });
  expect(r.s).toBe(422);
  expect(JSON.parse(r.t).error).toBe("We can't accept this online. Please visit the property office with your valid ID.");
  expect(r.t.toLowerCase()).not.toContain("banned");
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM applications"))[0].n).toBe(before);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'APPLICATION_BLOCKED' AND entity = 'x.y@luckynew.demo'")).length).toBe(1);
  // Check API never says banned either.
  const c = await page.evaluate(async () => (await fetch("/api/apply/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tin: "552-552-552-000" }) })).text());
  expect(c.toLowerCase()).not.toContain("banned");
  void request;
});

test("M4-10 queue registry check column for the seeded applications", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications?tab=all");
  const label = (id: string) => page.locator(`tr[data-app='${id}'] td`).nth(4);
  await expect(label("APP-2026-0144")).toHaveText("New · no match");
  await expect(label("APP-2026-0145")).toHaveText("Banned · matches V-066 (TIN, ID)");
  await expect(label("APP-2026-0142")).toHaveText("Possible duplicate · same name and birthdate as V-097");
  await expect(label("APP-2026-0139")).toHaveText("Registered · now V-110");
  await expect(label("APP-2026-0137")).toHaveText("Not registered · rejected");
  await page.goto("/compliance/applications");
  const ids = await page.locator("tr[data-app]").evaluateAll((rs) => rs.map((r) => r.getAttribute("data-app")));
  expect(ids).toEqual(["APP-2026-0142", "APP-2026-0144", "APP-2026-0145", "APP-2026-0148"]);
  await expect(page.locator("tr[data-app='APP-2026-0142']")).toContainText(/Waiting \d+ days/);
});

test("M4-11 send back with a preset reason; applicant re-uploads and resubmits; back in the queue", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications/APP-2026-0148");
  await expect(page.getByRole("heading", { name: "Tinago Lutong Bahay" })).toBeVisible();
  const btn = (l: string) => new RegExp(`^${l.replace(/[()]/g, "\\$&")}${l === "Government ID" ? "(?! \\()" : ""}`);
  for (const label of ["Government ID", "Government ID (back)", "Selfie", "DTI certificate", "BIR Form 2303", "Barangay clearance", "Business permit"]) {
    await page.getByRole("button", { name: btn(label) }).click();
    await expect(page.getByRole("heading", { name: label, level: 2, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept document" })).toBeDisabled();
    for (const cb of await page.locator(".chk input[type=checkbox]").all()) await cb.check();
    await page.getByRole("button", { name: "Accept document" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Document accepted" }).last()).toBeVisible();
    await expect(page.getByRole("button", { name: btn(label) })).toContainText("Accepted");
  }
  await page.getByRole("button", { name: /^Sanitary permit/ }).click();
  await page.getByRole("button", { name: "Needs fix…" }).click();
  const m = page.getByRole("dialog", { name: "What needs fixing in Sanitary permit?" });
  await m.getByRole("button", { name: "Mark as needs fix" }).click();
  await expect(m.getByText("Choose at least one reason.")).toBeVisible();
  await m.getByText("Other (explain in the note)").click();
  await m.getByRole("button", { name: "Mark as needs fix" }).click();
  await expect(m.getByText('Explain "Other" in the note (at least 10 characters).')).toBeVisible();
  await m.getByText("Other (explain in the note)").click();
  await m.getByText("Part of the document is cut off").click();
  await m.getByLabel("Note to applicant").fill("The expiration date at the bottom is cut off.");
  await m.getByRole("button", { name: "Mark as needs fix" }).click();
  await expect(page.getByText("Will be sent back: Part of the document is cut off")).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify applicant" })).toBeDisabled();
  await page.getByRole("button", { name: "Send back for fixes (1)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent back to the applicant" })).toContainText("Carmen was notified");
  await expect(page.getByText("More Info Needed · sent back")).toBeVisible();
  // Every view of an identity document is logged (5.10 step 3).
  await page.getByRole("button", { name: /^Government ID(?! \()/ }).click();
  const url = await page.locator("img[alt='Government ID']").getAttribute("src");
  expect((await page.request.get(url!)).status()).toBe(200);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'DOCUMENT_VIEWED' AND entity = 'APP-2026-0148 government_id'")).length).toBeGreaterThan(0);
  expect((await page.request.get(url!.replace(/sig=[0-9a-f]+/, "sig=" + "0".repeat(32)))).status()).toBe(403);

  // Applicant side.
  await page.context().clearCookies();
  await login(page, "carmen.rivera@lutong.demo", "Lutong#2026");
  await expect(page).toHaveURL(/\/apply\/status$/);
  await expect(page.getByText("1 document to fix")).toBeVisible();
  const doc = page.locator("[data-doc='sanitary_permit']");
  await expect(doc).toContainText("Needs fix");
  await expect(doc).toContainText("Part of the document is cut off");
  await expect(doc).toContainText('Note from staff: "The expiration date at the bottom is cut off."');
  await expect(page.getByRole("button", { name: "Resubmit for review" })).toBeDisabled();
  await page.getByLabel("New file for Sanitary permit").setInputFiles(pdf("sanitary_permit_scan.pdf"));
  await expect(doc).toContainText("Ready to resubmit");
  await expect(page.getByText("Everything is ready.")).toBeVisible();
  await page.getByRole("button", { name: "Resubmit for review" }).click();
  await expect(page.getByText("Your fixed documents are back in the review queue.")).toBeVisible();

  await page.context().clearCookies();
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications");
  const ids = await page.locator("tr[data-app]").evaluateAll((rs) => rs.map((r) => r.getAttribute("data-app")));
  expect(ids[ids.length - 1]).toBe("APP-2026-0148");
  await expect(page.locator("tr[data-app='APP-2026-0148']")).toContainText("Pending Verification");
  await expect(page.locator("tr[data-app='APP-2026-0148']")).toContainText("Submitted today");
});

test("M4-12 verify: vendor created as Registered; its numbers now count as registered", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications/APP-2026-0148");
  await page.getByRole("button", { name: /^Sanitary permit/ }).click();
  for (const cb of await page.locator(".chk input[type=checkbox]").all()) await cb.check();
  await page.getByRole("button", { name: "Accept document" }).click();
  await expect(page.getByText("All documents accepted.")).toBeVisible();
  await page.getByRole("button", { name: "Verify applicant" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Applicant verified" })).toContainText("Vendor V-1081 created. Carmen was notified and leasing staff can now assign Unit 106.");
  await expect(page.getByText("Verified · vendor V-1081")).toBeVisible();
  const v = (await db<{ identity_status: string; role: string; permit: string }>(
    `SELECT v.identity_status, u.role, (SELECT status FROM permits WHERE vendor_id = v.id) AS permit FROM vendors v JOIN users u ON u.id = v.user_id WHERE v.id = 'V-1081'`))[0];
  expect(v).toEqual({ identity_status: "verified", role: "vendor", permit: "approved" });
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'leasing_officer' AND n.title = 'New verified vendor'")).length).toBeGreaterThan(0);
  await page.goto("/compliance/applications?tab=verified");
  await expect(page.locator("tr[data-app='APP-2026-0148'] td").nth(4)).toHaveText("Registered · now V-1081");
  // A new applicant typing the same TIN, ID and registration number is now told they're registered.
  const hit = await page.evaluate(async () => (await (await fetch("/api/apply/check", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tin: "301554118000", idno: "psn demo 7720", regno: "DTI-DEMO-2101", biz: "tinago lutong bahay" }) })).json()));
  expect(hit).toMatchObject({ blocked: false, tin: true, idno: true, regno: true, biz: true });
  // The vendor can log in to the portal with the same login.
  await page.context().clearCookies();
  await login(page, "carmen.rivera@lutong.demo", "Lutong#2026");
  await expect(page).toHaveURL(/\/portal$/);
});

test("5.15 step 8 reject with a reason; the applicant can apply again with the same login", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications/APP-2026-0142");
  await page.getByRole("button", { name: "Reject application" }).click();
  const m = page.getByRole("dialog", { name: "Reject the whole application?" });
  await m.getByRole("button", { name: "Reject application" }).click();
  await expect(m.getByText("Choose a reason.")).toBeVisible();
  await m.getByText("Identity could not be confirmed").click();
  await m.getByLabel("Note to applicant").fill("Please visit the property office with your ID.");
  await m.getByRole("button", { name: "Reject application" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Application rejected" })).toContainText("The applicant was told the reason and that they may apply again.");
  await page.context().clearCookies();
  await loginAs(page, "jose@jcruztailoring.demo", "/apply/status");
  await expect(page.getByText("Identity could not be confirmed")).toBeVisible();
  await expect(page.getByText('Note from staff: "Please visit the property office with your ID."')).toBeVisible();
  await page.getByRole("link", { name: "Start a new application" }).click();
  await expect(page.getByRole("heading", { name: "2. Owner, business and unit" })).toBeVisible();
  await expect(page.locator("#ap-name")).toHaveValue("Jose P. Cruz");
});

test("RBAC: only Compliance and Admin open applications and files; applicants see only their own", async ({ page }) => {
  await loginAs(page, "ana@bicolpili.demo", "/apply/status");
  await expect(page.getByText("Application APP-2026-0144 · Bicol Pili Delights")).toBeVisible();
  expect((await page.goto("/compliance/applications"))?.status()).toBe(403);
  const r = await page.evaluate(async () => (await fetch("/api/applications/APP-2026-0142/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
  expect(r).toBe(403);
  expect((await page.request.get("/api/files/1?exp=9999999999&sig=x")).status()).toBe(403);
  await page.context().clearCookies();
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  expect((await page.goto("/compliance/applications/APP-2026-0144"))?.status()).toBe(403);
});

test("Submitted vs on record: staff see the applicant's details beside the matched vendor record", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/compliance/applications/APP-2026-0142");
  const c = page.locator("[data-compare]");
  await expect(c.getByRole("heading", { name: "Submitted vs on record" })).toBeVisible();
  await expect(c.locator("tbody tr")).toHaveCount(8);
  await expect(c).toContainText("Owner name");
  await expect(c.locator("tbody tr").first().locator("td").nth(3)).toHaveText("Same");
  await page.screenshot({ path: "/tmp/claude-0/s/768748525030/scratchpad/compare.png", fullPage: false });
  await page.goto("/compliance/applications/APP-2026-0145");
  await expect(page.locator("[data-compare]")).toContainText("(banned record)");
  // A clean application has no comparison.
  await page.goto("/compliance/applications/APP-2026-0148");
  await expect(page.locator("[data-compare]")).toHaveCount(0);
});

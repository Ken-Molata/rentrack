// 07 M5. Permits. Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const manilaToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

async function fillPermit(page: Page, o: Partial<Record<"type" | "biz" | "owner" | "no" | "exp", string>> = {}) {
  const v = { type: "renewal", biz: "Boutique 7", owner: "Bea Villanueva", no: "NC-BP-DEMO-0108X", exp: "2027-11-30", ...o };
  await page.locator("#ptype").selectOption(v.type);
  await page.locator("#pbiz").fill(v.biz);
  await page.locator("#powner").fill(v.owner);
  await page.getByRole("button", { name: "Valid PDF" }).click();
  await page.locator("#pno").fill(v.no);
  await page.locator("#pexp").fill(v.exp);
  await page.getByLabel(/I confirm this permit is authentic/).check();
}

async function newestPermit(vendor: string) {
  return (await db<{ id: number; status: string; reject_reason: string | null; review_note: string | null }>(
    "SELECT id, status, reject_reason, review_note FROM permits WHERE vendor_id = $1 ORDER BY id DESC LIMIT 1", [vendor]))[0];
}

async function rejectAs(page: Page, id: number, label: string, note: string) {
  await page.goto(`/admin/compliance?id=${id}`);
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const m = page.getByRole("dialog", { name: "Reject this permit?" });
  await m.getByLabel("Reason category").selectOption({ label });
  await m.getByLabel("Details for the vendor").fill(note);
  await m.getByRole("button", { name: "Reject Permit" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Permit rejected" })).toBeVisible();
}

test("M5-1 V-104 opens the permit upload: ownership note and the four permit types", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/compliance");
  await expect(page.getByRole("heading", { name: "Permit Compliance" })).toBeVisible();
  await expect(page.getByText("We only accept a permit issued to your verified business and owner")).toBeVisible();
  await expect(page.getByRole("note")).toContainText("John's Coffee, owned by Juan Dela Cruz");
  const opts = await page.locator("#ptype option").allTextContents();
  expect(opts).toEqual(["Choose a type", "New business permit", "Renewal", "Amended permit (change of name, line or address)", "Special or temporary permit (event, bazaar)"]);
  await page.locator("#ptype").selectOption("special");
  await expect(page.getByText("Temporary permits are accepted only for the event dates printed on them.")).toBeVisible();
  await expect(page.getByLabel("Permit start date")).toBeVisible();
  await expect(page.getByText("10 of 10 uploads left this hour")).toBeVisible();
});

test("M5-2 owner name that isn't the verified owner: error under the field, nothing submitted", async ({ page }) => {
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM permits WHERE vendor_id = 'V-104'"))[0].n;
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/compliance");
  await fillPermit(page, { biz: "John's Coffee", owner: "Maria Cruz", no: "NC-BP-DEMO-0104B" });
  await page.getByRole("button", { name: "Submit Document for Review" }).click();
  await expect(page.getByText("This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner.")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Please fix 1 item" })).toContainText("Your permit wasn't submitted.");
  // Skipping the browser: the server refuses it the same way.
  const r = await page.request.post("/api/permits", { headers: { Origin: BASE }, multipart: {
    file: { name: "p.pdf", mimeType: "application/pdf", buffer: PDF }, type: "renewal", biz: "John's Coffee", owner: "Maria Cruz",
    no: "NC-BP-DEMO-0104B", exp: "2027-12-31", from: "", agree: "true" } });
  expect(r.status()).toBe(422);
  expect((await r.json()).fields.owner).toContain("This doesn't match the verified owner (Juan Dela Cruz).");
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM permits WHERE vendor_id = 'V-104'"))[0].n).toBe(before);
});

test("M5-3 expiration date today or earlier: already expired", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/compliance");
  await fillPermit(page, { biz: "John's Coffee", owner: "Juan Dela Cruz", no: "NC-BP-DEMO-0104B", exp: manilaToday() });
  await page.getByRole("button", { name: "Submit Document for Review" }).click();
  await expect(page.getByText("This permit is already expired. Upload a current permit.")).toBeVisible();
  // File checks happen at once (03 5.1 step 4).
  await page.getByRole("button", { name: "Remove file" }).click();
  await page.getByRole("button", { name: "Wrong type (.docx)" }).click();
  await expect(page.getByText(`"permit_scan.docx" isn't supported. Upload a PDF, PNG or JPEG.`)).toBeVisible();
  await page.getByRole("button", { name: "Remove file" }).click();
  await page.getByRole("button", { name: "Too large (8.4 MB)" }).click();
  await expect(page.getByText("File is 8.4 MB. The limit is 5 MB — compress or scan at a lower resolution.")).toBeVisible();
});

test("M5-4 the 11th upload in one hour is blocked; the counter is at the threshold", async ({ page }) => {
  await loginAs(page, "ramon@techhaven.demo", "/portal");
  const send = (i: number) => page.request.post("/api/permits", { headers: { Origin: BASE }, multipart: {
    file: { name: `Permit_${i}.pdf`, mimeType: "application/pdf", buffer: PDF }, type: "renewal", biz: "Tech Haven", owner: "Ramon Tan",
    no: `NC-BP-DEMO-01${String(i).padStart(2, "0")}T`, exp: "2027-12-31", from: "", agree: "true" } });
  for (let i = 1; i <= 10; i++) expect((await send(i)).status()).toBe(201);
  const r = await send(11);
  expect(r.status()).toBe(429);
  expect((await r.json()).error).toMatch(/^You've used all 10 uploads this hour\. Try again at \d{1,2}:\d{2} (AM|PM)\.$/);
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM system_counters WHERE counter = 'permit_upload' AND subject = 'V-101' AND created_at > NOW() - interval '1 hour'"))[0].n).toBe(10);
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'PERMIT_UPLOAD_BLOCKED' AND entity = 'V-101' AND result = 'blocked'"))[0].n).toBe(1);
  await page.goto("/portal/compliance");
  await expect(page.getByText("0 of 10 uploads left this hour")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Upload limit reached" })).toBeVisible();
});

test("5.1 upload: Pending Review, history, notifications; 5.12 checklist; 5.4 reject with reason (M5-5)", async ({ page }) => {
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/compliance");
  await expect(page.getByRole("status").filter({ hasText: "Action needed — no valid permit" }))
    .toContainText("Your last permit was rejected and the previous one expired. Upload a current permit to stay compliant.");
  await fillPermit(page);
  await page.getByRole("button", { name: "Submit Document for Review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Permit submitted for review" })).toContainText("Business_Permit_2026.pdf (exp Nov 30, 2027) was uploaded.");
  await expect(page.getByRole("status").filter({ hasText: "Pending Review" })).toBeVisible();
  const p = await newestPermit("V-108");
  expect(p.status).toBe("pending_review");
  await expect(page.locator(`[data-permit="${p.id}"]`)).toContainText("Pending");
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'bea@boutique7.demo' AND n.title = 'Permit received'")).length).toBe(1);
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'compliance_officer' AND n.title = 'New permit submitted' AND n.body LIKE 'V-108%'")).length).toBeGreaterThan(0);

  await page.context().clearCookies();
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto(`/admin/compliance?id=${p.id}`);
  const panel = page.getByLabel("Selected permit");
  await expect(panel).toContainText("Boutique 7 (V-108)");
  await expect(panel).toContainText("opened via signed URL (expires in 5 min)");
  // The signed link opens the file; a tampered one doesn't.
  const href = await panel.getByRole("link", { name: "Open Business_Permit_2026.pdf" }).getAttribute("href");
  const f = await page.request.get(href!);
  expect(f.status()).toBe(200);
  expect(f.headers()["content-type"]).toBe("application/pdf");
  expect((await page.request.get(href!.replace(/sig=[0-9a-f]+/, "sig=" + "0".repeat(32)))).status()).toBe(403);
  // Approve stays disabled until every item is ticked; a typed number that differs is highlighted.
  await expect(panel.getByRole("button", { name: "Approve" })).toBeDisabled();
  await panel.getByLabel("Permit number as printed").fill("NC-BP-DEMO-9999");
  await expect(panel.getByText("Doesn't match what the vendor entered (NC-BP-DEMO-0108X).")).toBeVisible();
  await expect(panel.getByLabel("6. Validity")).toBeDisabled();
  // Reject: reason must be at least 10 characters.
  await panel.getByRole("button", { name: "Reject", exact: true }).click();
  const m = page.getByRole("dialog", { name: "Reject this permit?" });
  await m.getByLabel("Reason category").selectOption({ label: "Permit is not issued to this business or owner" });
  await m.getByLabel("Details for the vendor").fill("Blurry");
  await m.getByRole("button", { name: "Reject Permit" }).click();
  await expect(m.getByText("Reason must be at least 10 characters")).toBeVisible();
  await m.getByLabel("Details for the vendor").fill("The permit is issued to another business. Upload the permit issued to Boutique 7.");
  await m.getByRole("button", { name: "Reject Permit" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Permit rejected" })).toContainText("Boutique 7 (V-108) was notified with your reason.");
  const after = await newestPermit("V-108");
  expect(after.status).toBe("rejected");
  expect(after.reject_reason).toBe("permit_not_owner");
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'PERMIT_REJECTED' AND entity = $1", [`permit ${p.id}`])).length).toBe(1);

  await page.context().clearCookies();
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/compliance");
  const row = page.locator(`[data-permit="${p.id}"]`);
  await expect(row).toContainText("Rejected");
  await expect(row).toContainText("Reason: Permit is not issued to this business or owner. The permit is issued to another business.");
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'bea@boutique7.demo' AND n.title = 'Permit rejected' AND n.body LIKE 'Permit is not issued to this business or owner.%'")).length).toBe(1);
  // They can upload again.
  await expect(page.getByRole("button", { name: "Submit Document for Review" })).toBeEnabled();
  await expect(page.getByText("9 of 10 uploads left this hour")).toBeVisible();
});

test("M5-6 third rejected permit in a row flags the vendor for an in-person check", async ({ page }) => {
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/compliance");
  await fillPermit(page, { no: "NC-BP-DEMO-0108Y" });
  await page.getByRole("button", { name: "Submit Document for Review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Permit submitted for review" })).toBeVisible();
  const p = await newestPermit("V-108");
  expect((await db<{ f: string | null }>("SELECT in_person_check_at AS f FROM vendors WHERE id = 'V-108'"))[0].f).toBeNull();
  await page.context().clearCookies();
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await rejectAs(page, p.id, "Photo is blurry or too dark", "The scan is too dark to read the permit number.");
  await expect(page.getByRole("status").filter({ hasText: "In-person check needed" })).toContainText("V-108 had 3 permits rejected in a row.");
  expect((await db<{ f: string | null }>("SELECT in_person_check_at AS f FROM vendors WHERE id = 'V-108'"))[0].f).not.toBeNull();
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM system_counters WHERE counter = 'rejected_permit' AND subject = 'V-108'"))[0].n).toBe(3); // the seed's rejection plus two here
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'VENDOR_IN_PERSON_CHECK' AND entity = 'V-108'")).length).toBe(1);
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'compliance_officer' AND n.title = 'In-person check needed'")).length).toBeGreaterThan(0);
});

test("5.3 approve V-104's pending permit with the full checklist; vendor sees it approved", async ({ page }) => {
  const p = (await db<{ id: number }>("SELECT id FROM permits WHERE vendor_id = 'V-104' AND permit_no = 'NC-BP-DEMO-0104'"))[0];
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/admin/compliance");
  await expect(page.locator(`[data-permit="${p.id}"]`)).toContainText(/Waiting \d+ days/);
  await page.locator(`[data-permit="${p.id}"]`).click();
  const panel = page.getByLabel("Selected permit");
  await expect(panel).toContainText("John's Coffee (V-104) · Unit 104");
  for (const n of ["1. Type", "2. Issuer", "3. Business identity", "4. Location", "5. Line of business", "7. Authenticity", "8. Uniqueness"]) await panel.getByLabel(n).check();
  await expect(panel.getByRole("button", { name: "Approve" })).toBeDisabled();
  await panel.getByLabel("Permit number as printed").fill("nc-bp-demo-0104");
  await panel.getByLabel("Expiration date as printed").fill("2027-12-31");
  await panel.getByLabel("6. Validity").check();
  await expect(panel.getByText("All checks ticked.")).toBeVisible();
  await panel.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Permit approved" })).toContainText("Vendor V-104 notified by email.");
  const row = (await db<{ status: string; checklist: { checks: Record<string, boolean>; typed_no: string } }>("SELECT status, checklist FROM permits WHERE id = $1", [p.id]))[0];
  expect(row.status).toBe("approved");
  expect(Object.values(row.checklist.checks).every(Boolean)).toBe(true);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'PERMIT_APPROVED' AND entity = $1", [`permit ${p.id}`])).length).toBe(1);
  // A second decision on the same permit is refused.
  const again = await page.request.post(`/api/permits/${p.id}/reject`, { headers: { Origin: BASE }, data: { code: "edited", note: "Second decision attempt" } });
  expect(again.status()).toBe(409);
  await page.context().clearCookies();
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/compliance");
  await expect(page.getByRole("status").filter({ hasText: "Permit approved" })).toContainText("Permit NC-BP-DEMO-0104 is valid until Dec 31, 2027.");
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'juan@johnscoffee.demo' AND n.title = 'Permit approved'")).length).toBe(1);
});

test("5.12 item 7: mark for city verification keeps it in Pending Review", async ({ page }) => {
  const p = (await db<{ id: number }>("SELECT id FROM permits WHERE status = 'pending_review' AND vendor_id LIKE 'V-10__' ORDER BY uploaded_at LIMIT 1"))[0];
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto(`/admin/compliance?id=${p.id}`);
  await page.getByLabel("Selected permit").getByLabel("2. Issuer").check();
  await page.getByRole("button", { name: "Mark for city verification" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked for city verification" })).toBeVisible();
  const row = (await db<{ status: string; checklist: { checks: Record<string, boolean> } }>("SELECT status, checklist FROM permits WHERE id = $1", [p.id]))[0];
  expect(row.status).toBe("city_verification");
  expect(row.checklist.checks.issuer).toBe(true);
  await page.goto("/admin/compliance?tab=pending");
  await expect(page.locator(`[data-permit="${p.id}"]`)).toContainText("City verification");
});

test("M5-7 V-108's permit shows Expired; reminders at 30, 7 and 1 days are created once each", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/admin/compliance?tab=expired");
  const v108 = (await db<{ id: number }>("SELECT id FROM permits WHERE vendor_id = 'V-108' AND permit_no = 'NC-BP-DEMO-0108'"))[0];
  await expect(page.locator(`[data-permit="${v108.id}"]`)).toContainText("Expired");
  await page.goto("/admin/compliance?tab=missing");
  await expect(page.locator('[data-vendor="V-110"]')).toContainText("conditional, permit due");

  // V-101's permit expires Dec 31, 2026.
  const run = (d: string) => JSON.parse(execSync(`npm run -s job -- permit-reminders ${d}`, { encoding: "utf8" }).split("permit-reminders: ")[1]);
  const pid = (await db<{ id: number }>("SELECT id FROM permits WHERE vendor_id = 'V-101' AND permit_no = 'NC-BP-DEMO-0101'"))[0].id;
  const steps = async () => (await db<{ entity: string }>("SELECT entity FROM audit_log WHERE action = 'PERMIT_REMINDER' AND entity LIKE $1 ORDER BY id", [`permit ${pid} day %`])).map((r) => r.entity);
  run("2026-12-01");
  expect(await steps()).toEqual([`permit ${pid} day 30`]);
  run("2026-12-01");
  run("2026-12-24");
  run("2026-12-24");
  run("2026-12-30");
  run("2026-12-30");
  expect(await steps()).toEqual([`permit ${pid} day 30`, `permit ${pid} day 7`, `permit ${pid} day 1`]);
  const notes = await db<{ body: string }>("SELECT n.body FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'ramon@techhaven.demo' AND n.title = 'Permit expiring' ORDER BY n.id");
  expect(notes.map((n) => n.body)).toEqual([
    "Your business permit NC-BP-DEMO-0101 expires in 30 days (Dec 31, 2026). Upload your renewal.",
    "Your business permit NC-BP-DEMO-0101 expires in 7 days (Dec 31, 2026). Upload your renewal.",
    "Your business permit NC-BP-DEMO-0101 expires in 1 day (Dec 31, 2026). Upload your renewal.",
  ]);

  // Nightly expiry check on Jan 1, 2027: V-101's permit becomes Expired, the vendor and staff are told; a second run changes nothing.
  const exp1 = JSON.parse(execSync("npm run -s job -- permit-expiry 2027-01-01", { encoding: "utf8" }).split("permit-expiry: ")[1]);
  expect(exp1.expired).toBeGreaterThanOrEqual(1);
  expect((await db<{ status: string }>("SELECT status FROM permits WHERE id = $1", [pid]))[0].status).toBe("expired");
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'ramon@techhaven.demo' AND n.title = 'Permit expired'")).length).toBe(1);
  const summary = await db<{ body: string }>("SELECT n.body FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'compliance@renttrack.demo' AND n.title = 'Nightly check complete' ORDER BY n.id DESC LIMIT 1");
  expect(summary[0].body).toBe(`Nightly check complete. ${exp1.flagged} ${exp1.flagged === 1 ? "permit" : "permits"} flagged as expired.`);
  const exp2 = JSON.parse(execSync("npm run -s job -- permit-expiry 2027-01-01", { encoding: "utf8" }).split("permit-expiry: ")[1]);
  expect(exp2.expired).toBe(0);
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = 'ramon@techhaven.demo' AND n.title = 'Permit expired'")).length).toBe(1);
});

test("M5-8 seeded permit vendors: 80 vendors V-1001 to V-1080, 20 per permit type", async () => {
  const v = await db<{ n: number; lo: string; hi: string }>("SELECT COUNT(*)::int AS n, MIN(id) AS lo, MAX(id) AS hi FROM vendors WHERE id ~ '^V-10[0-9]{2}$'");
  expect(v[0]).toEqual({ n: 80, lo: "V-1001", hi: "V-1080" });
  const t = await db<{ permit_type: string; n: number }>(
    "SELECT permit_type, COUNT(DISTINCT vendor_id)::int AS n FROM permits WHERE vendor_id ~ '^V-10[0-9]{2}$' GROUP BY 1 ORDER BY 1");
  expect(t).toEqual([{ permit_type: "amended", n: 20 }, { permit_type: "new", n: 20 }, { permit_type: "renewal", n: 20 }, { permit_type: "special", n: 20 }]);
});

test("RBAC: vendors can't open the review or decide; Property Manager reads only; staff can't upload as a vendor", async ({ page }) => {
  const anyId = (await db<{ id: number }>("SELECT id FROM permits WHERE status = 'pending_review' LIMIT 1"))[0].id;
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  expect((await page.goto("/admin/compliance"))?.status()).toBe(403);
  expect((await page.request.post(`/api/permits/${anyId}/approve`, { headers: { Origin: BASE }, data: {} })).status()).toBe(403);
  expect((await page.request.get(`/api/permit-files/${anyId}?exp=9999999999&sig=x`)).status()).toBe(403);
  await page.context().clearCookies();
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/compliance");
  await expect(page.getByText("Permit decisions are made by the Compliance Officer.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
  expect((await page.request.post(`/api/permits/${anyId}/reject`, { headers: { Origin: BASE }, data: { code: "edited", note: "Not allowed for PM" } })).status()).toBe(403);
  expect((await page.request.post("/api/permits", { headers: { Origin: BASE }, multipart: { type: "new" } })).status()).toBe(403);
  await page.context().clearCookies();
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  expect((await page.goto("/admin/compliance"))?.status()).toBe(403);
});

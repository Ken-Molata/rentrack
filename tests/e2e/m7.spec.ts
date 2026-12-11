// 07 M7. Violations, escalation, disputes, suspension and bans. Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1e1f1a50000000049454e44ae426082", "hex");
const vendorUser = async (vid: string) => (await db<{ user_id: number }>("SELECT user_id FROM vendors WHERE id = $1", [vid]))[0].user_id;
const notes = async (vid: string, title: string) =>
  db<{ body: string }>("SELECT body FROM notifications WHERE user_id = $1 AND title = $2", [await vendorUser(vid), title]);

async function openVendor(page: Page, vid: string) {
  await page.goto(`/admin/violations?v=${vid}`);
  await expect(page.getByRole("region", { name: "Selected vendor" })).toBeVisible();
}

async function recordViolation(page: Page, vid: string, desc: string) {
  await page.getByRole("button", { name: "Record violation" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Record a violation" });
  await dlg.locator("#vr-v").selectOption(vid);
  await dlg.locator("#vr-t2").selectOption("Sanitation");
  await dlg.locator("#vr-d").fill(desc);
  await dlg.getByRole("button", { name: "Record violation" }).click();
}

test("M7-1 Property Manager sees John's Coffee with 3 active violations and Suspension recommended", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/violations");
  const row = page.locator("[data-vendor='V-104']");
  await expect(row).toContainText("John's Coffee");
  await expect(row).toContainText("3 of 4");
  await expect(row).toContainText("Suspension recommended", { ignoreCase: true });
  await openVendor(page, "V-104");
  await expect(page.getByRole("region", { name: "Selected vendor" }).getByRole("button", { name: "Suspend vendor" })).toBeVisible();
});

test("M7-2 a 5-character description is refused", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await openVendor(page, "V-205");
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM violations"))[0].n;
  await recordViolation(page, "V-205", "Dirty");
  await expect(page.getByText("Describe what happened in at least 10 characters.")).toBeVisible();
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM violations"))[0].n).toBe(before);
});

test("M7-3 suspend V-104: vendor keeps ledger and permits, Front Desk shows Access: suspended", async ({ page, browser }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await openVendor(page, "V-104");
  await page.getByRole("region", { name: "Selected vendor" }).getByRole("button", { name: "Suspend vendor" }).click();
  const dlg = page.getByRole("dialog", { name: "Suspend John's Coffee?" });
  await dlg.locator("#vs-r").fill("Three violations in twelve months; warned twice.");
  await dlg.getByRole("button", { name: "Suspend vendor" }).click();
  await expect(page.getByText("Vendor suspended")).toBeVisible();
  expect((await db<{ standing: string }>("SELECT standing FROM vendors WHERE id = 'V-104'"))[0].standing).toBe("suspended");
  expect((await notes("V-104", "Your account is suspended")).length).toBe(1);

  const vctx = await browser.newContext(); const v = await vctx.newPage();
  await loginAs(v, "juan@johnscoffee.demo", "/portal");
  await expect(v.locator("[data-banner='suspended']")).toBeVisible();
  for (const p of ["/portal/ledger", "/portal/compliance"]) expect((await v.goto(p))!.status()).toBe(200);
  const r = await v.evaluate(async () => (await fetch("/api/portal/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "juan2@johnscoffee.demo", mobile: "09170000000" }) })).status);
  expect(r).toBe(403);
  await vctx.close();

  const fctx = await browser.newContext(); const f = await fctx.newPage();
  await loginAs(f, "frontdesk@renttrack.demo", "/frontdesk");
  await f.goto("/frontdesk?q=V-104");
  await expect(f.locator("[data-access]")).toHaveText("Access: suspended");
  await fctx.close();
});

test("M7-4 4th violation, then admin terminates and bans John's Coffee", async ({ page, browser }) => {
  const jctx = await browser.newContext(); const j = await jctx.newPage();
  await loginAs(j, "juan@johnscoffee.demo", "/portal");

  await loginAs(page, "admin@renttrack.demo", "/admin");
  await openVendor(page, "V-104");
  await recordViolation(page, "V-104", "Food waste left in the corridor overnight.");
  await expect(page.getByText("Violation recorded")).toBeVisible();
  await openVendor(page, "V-104");
  const panel = page.getByRole("region", { name: "Selected vendor" });
  await panel.getByRole("button", { name: "Terminate and ban" }).click();
  const dlg = page.getByRole("dialog", { name: "Terminate and ban John's Coffee?" });
  const go = dlg.getByRole("button", { name: "Terminate and ban" });
  await dlg.locator("#vt-r").fill("Four violations in twelve months.");
  await dlg.locator("#vt-c").fill("terminate");
  await expect(go).toBeDisabled();
  await dlg.locator("#vt-c").fill("TERMINATE");
  await go.click();
  await expect(page.getByText("Vendor terminated and banned")).toBeVisible();

  const lease = await db<{ status: string }>("SELECT status FROM leases WHERE vendor_id = 'V-104' ORDER BY id DESC LIMIT 1");
  expect(lease[0].status).toBe("terminated");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '104'"))[0].status).toBe("available");
  expect((await db<{ status: string }>("SELECT u.status FROM users u JOIN vendors v ON v.user_id = u.id WHERE v.id = 'V-104'"))[0].status).toBe("banned");
  const ban = (await db<Record<string, unknown>>("SELECT * FROM bans WHERE vendor_id = 'V-104'"))[0];
  for (const k of ["id_number", "tin", "registration_no", "owner_name", "owner_birthdate", "email", "mobile"]) expect(ban[k], k).toBeTruthy();
  expect((await db("SELECT 1 FROM sessions s JOIN vendors v ON v.user_id = s.user_id WHERE v.id = 'V-104' AND s.revoked_at IS NULL")).length).toBe(0);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'VENDOR_TERMINATED' AND entity = 'V-104'")).length).toBe(1);
  await j.goto("/portal/ledger");
  await expect(j).toHaveURL(/\/login/);
  await jctx.close();
});

test("M7-5 applying with the banned vendor's TIN gets the generic message", async ({ page }) => {
  const tin = (await db<{ tin: string }>("SELECT tin FROM bans WHERE vendor_id = 'V-104'"))[0].tin;
  await page.goto("/apply");
  const c = await page.evaluate(async (t) => (await fetch("/api/apply/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tin: t }) })).text(), tin);
  expect(JSON.parse(c).blocked).toBe(true);
  expect(c.toLowerCase()).not.toContain("banned");
  // The same submit as M4-9, with V-104's TIN.
  const r = await page.evaluate(async (t) => {
    const form = { email: "new.owner@freshcafe.demo", email2: "new.owner@freshcafe.demo", mobile: "09171113333", pw: "Fresh#20261", pw2: "Fresh#20261", name: "Nora P. Dizon",
      bday: "1985-02-14", addr: "Purok 2, Barangay Tinago, Naga City", idtype: "Driver's license", idno: "DL-DEMO-7777", biz: "Fresh Cafe", btype: "food", reg: "DTI",
      regno: "DTI-DEMO-7777", tin: t, unit: "104", ptype: "later", pno: "", pexp: "", rep: false, consent: true };
    const res = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form, files: {} }) });
    return { s: res.status, t: await res.text() };
  }, tin);
  expect(r.s).toBe(422);
  expect(JSON.parse(r.t).error).toBe("We can't accept this online. Please visit the property office with your valid ID.");
  expect(r.t.toLowerCase()).not.toContain("banned");
});

test("M7-6 bea sees Boutique 7 with the expired-permit violation Under dispute and not counted", async ({ page }) => {
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/standing");
  await expect(page.getByText("Boutique 7").first()).toBeVisible();
  await expect(page.locator("[data-tile='count']")).toContainText("1 of 4");
  await expect(page.locator("[data-violation='5']")).toContainText("Under dispute", { ignoreCase: true });
});

test("M7-8 after 7 days there is no Dispute button and the label says dispute window closed", async ({ page }) => {
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/standing");
  const late = page.locator("[data-violation='4']");
  await expect(late).toContainText("dispute window closed");
  await expect(late.getByRole("button", { name: "Dispute" })).toHaveCount(0);
});

test("M7-7 Property Manager removes the disputed violation; kept as Removed, vendor notified", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await openVendor(page, "V-108");
  await page.locator("[data-dispute]").getByRole("button", { name: "Remove violation" }).click();
  const dlg = page.getByRole("dialog", { name: "Remove this violation?" });
  await dlg.locator("#vd-r").fill("Renewal was filed before the deadline.");
  await dlg.getByRole("button", { name: "Remove violation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Violation removed" })).toBeVisible();
  expect((await db<{ status: string }>("SELECT status FROM violations WHERE id = 5"))[0].status).toBe("removed");
  expect((await notes("V-108", "Violation removed")).length).toBe(1);
  await page.goto("/admin/violations?v=V-108");
  await expect(page.locator("[data-violation='5']")).toContainText("Removed", { ignoreCase: true });
});

test("M7-9, M7-11 a vendor at 2 violations must acknowledge before using the portal", async ({ page, browser }) => {
  const pctx = await browser.newContext(); const pm = await pctx.newPage();
  await loginAs(pm, "pm@renttrack.demo", "/pm");
  await openVendor(pm, "V-205");
  await recordViolation(pm, "V-205", "Grease trap overflowing behind Unit 105.");
  await expect(pm.getByText("Violation recorded")).toBeVisible();
  await pctx.close();
  expect((await db<{ standing: string }>("SELECT standing FROM vendors WHERE id = 'V-205'"))[0].standing).toBe("final_warning");

  await page.goto("/login");
  await page.getByLabel("Email address").fill("lito@kusinaexpress.demo");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("Demo@2026!");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/portal\/standing$/);
  await page.goto("/portal/ledger");
  await expect(page).toHaveURL(/\/portal\/standing$/);
  const blocked = await page.evaluate(async () => (await fetch("/api/portal/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json());
  expect(blocked.title).toBe("Acknowledge first");
  const dlg = page.getByRole("dialog", { name: "Final warning" });
  await expect(dlg).toBeVisible();
  // M7-11: each violation with how long it can still be disputed; no Dispute buttons yet.
  await expect(dlg.locator("[data-ack-item]")).toHaveCount(2);
  await expect(dlg).toContainText("dispute window closed");
  await expect(dlg).toContainText("can be disputed for 7 more days");
  await expect(page.getByRole("button", { name: "Dispute", exact: true })).toHaveCount(0);
  await dlg.getByRole("button", { name: "I acknowledge" }).click();
  await expect(dlg).toBeHidden();
  expect((await db<{ a: string | null }>("SELECT final_warning_ack AS a FROM vendors WHERE id = 'V-205'"))[0].a).toBeTruthy();
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'FINAL_WARNING_ACKNOWLEDGED' AND entity = 'V-205'")).length).toBe(1);
  expect((await page.goto("/portal/ledger"))!.url()).toMatch(/\/portal\/ledger$/);
});

test("M7-12 after acknowledging: info banner and Acknowledged tile", async ({ page }) => {
  await loginAs(page, "lito@kusinaexpress.demo", "/portal");
  await page.goto("/portal/standing");
  const banner = page.locator(".alert.a-info");
  await expect(banner).toContainText("Final warning acknowledged");
  await expect(banner).toContainText("Dispute");
  await expect(banner).toContainText("7 days");
  await expect(page.locator("[data-tile='standing']")).toContainText("Acknowledged");
});

const newViolationId = async () => (await db<{ id: number }>("SELECT id FROM violations WHERE vendor_id = 'V-205' ORDER BY id DESC LIMIT 1"))[0].id;

test("M7-13 a 5-character dispute or a .heic file is refused and nothing is sent", async ({ page }) => {
  await loginAs(page, "lito@kusinaexpress.demo", "/portal");
  await page.goto("/portal/standing");
  const id = await newViolationId();
  await page.locator(`[data-violation='${id}']`).getByRole("button", { name: "Dispute" }).click();
  const dlg = page.getByRole("dialog", { name: "Dispute this violation" });
  await dlg.locator("#dp-r").fill("Wrong");
  await dlg.getByRole("button", { name: "Send dispute" }).click();
  await expect(dlg.getByText("Write at least 10 characters.")).toBeVisible();
  await dlg.locator("#dp-r").fill("The grease trap belongs to Unit 106, not ours.");
  await dlg.getByLabel("Choose proof file").setInputFiles({ name: "photo.heic", mimeType: "image/heic", buffer: Buffer.from("not an image") });
  await expect(dlg.getByText("photo.heic can't be used. Attach a PDF, PNG or JPEG.")).toBeVisible();
  await dlg.getByRole("button", { name: "Send dispute" }).click();
  await expect(dlg).toBeVisible();
  expect((await db("SELECT 1 FROM disputes WHERE violation_id = $1", [id])).length).toBe(0);
});

test("M7-14 a valid dispute is sent; Under dispute; View my dispute shows the steps", async ({ page }) => {
  await loginAs(page, "lito@kusinaexpress.demo", "/portal");
  await page.goto("/portal/standing");
  const id = await newViolationId();
  const item = page.locator(`[data-violation='${id}']`);
  await item.getByRole("button", { name: "Dispute" }).click();
  const dlg = page.getByRole("dialog", { name: "Dispute this violation" });
  await dlg.locator("#dp-r").fill("The grease trap belongs to Unit 106, not ours.");
  await dlg.getByLabel("Choose proof file").setInputFiles({ name: "trap-photo.png", mimeType: "image/png", buffer: PNG });
  await dlg.getByRole("button", { name: "Send dispute" }).click();
  await expect(page.getByText("Dispute sent").first()).toBeVisible();
  await expect(item).toContainText("Under dispute", { ignoreCase: true });
  await expect(page.locator("[data-tile='count']")).toContainText("1 of 4");
  // The page opens the new dispute right after sending it.
  await expect(item.getByRole("button", { name: "Hide my dispute" })).toBeVisible();
  const mine = item.getByLabel("My dispute");
  await expect(mine).toContainText("1. Dispute sent");
  await expect(mine).toContainText("2. Property Manager reviews");
  await expect(mine).toContainText("decision due by");
  await expect(mine).toContainText("Waiting");
  await expect(mine).toContainText("The grease trap belongs to Unit 106, not ours.");
  await expect(mine).toContainText("trap-photo.png");
  await expect(item.getByRole("button", { name: "Dispute", exact: true })).toHaveCount(0);
});

test("M7-15 Property Manager upholds; vendor notified and sees Upheld with the reason", async ({ page, browser }) => {
  const pctx = await browser.newContext(); const pm = await pctx.newPage();
  await loginAs(pm, "pm@renttrack.demo", "/pm");
  await openVendor(pm, "V-205");
  await pm.locator("[data-dispute]").getByRole("button", { name: "Uphold" }).click();
  const dlg = pm.getByRole("dialog", { name: "Uphold this violation?" });
  await dlg.locator("#vd-r").fill("Inspection log shows the trap is inside Unit 105.");
  await dlg.getByRole("button", { name: "Uphold" }).click();
  await expect(pm.getByText("Violation upheld")).toBeVisible();
  await pctx.close();
  expect((await notes("V-205", "Violation upheld")).length).toBe(1);

  await loginAs(page, "lito@kusinaexpress.demo", "/portal");
  await page.goto("/portal/standing");
  await expect(page.getByRole("dialog", { name: "Final warning" })).toHaveCount(0);
  const item = page.locator(`[data-violation='${await newViolationId()}']`);
  await item.getByRole("button", { name: "View my dispute" }).click();
  await expect(item.getByLabel("My dispute")).toContainText("Upheld");
  await expect(item.getByLabel("My dispute")).toContainText("Inspection log shows the trap is inside Unit 105.");
  await expect(item.getByRole("button", { name: "Dispute", exact: true })).toHaveCount(0);
});

test("M7-10 System Health counters link to their audit rows", async ({ page }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.goto("/admin/health?period=30d");
  const rows = page.locator("[data-counter]");
  expect(await rows.count()).toBeGreaterThanOrEqual(8);
  await page.locator("[data-counter='access_denied']").getByRole("link", { name: "Log entries" }).click();
  await expect(page).toHaveURL(/counter=access_denied/);
  await expect(page.getByRole("heading", { name: /Access denied \(403\)/ })).toBeVisible();
  await expect(page.locator("#entries")).toContainText("ACCESS_DENIED");
});

test("M7 RBAC: vendors, compliance and PM are limited to their own actions", async ({ page, browser }) => {
  await loginAs(page, "rosa@kusinanirosa.demo", "/portal");
  expect((await page.goto("/admin/violations"))!.status()).toBe(403);
  const s = await page.evaluate(async () => (await fetch("/api/vendors/V-108/suspend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "xxxxxxxxxxxx" }) })).status);
  expect(s).toBe(403);
  const d = await page.evaluate(async () => (await fetch("/api/disputes/1/decide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "removed", reason: "xxxxxxxxxxxx" }) })).status);
  expect(d).toBe(403);

  const cctx = await browser.newContext(); const c = await cctx.newPage();
  await loginAs(c, "compliance@renttrack.demo", "/compliance");
  const cs = await c.evaluate(async () => (await fetch("/api/vendors/V-108/suspend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "xxxxxxxxxxxx" }) })).status);
  expect(cs).toBe(403);
  await cctx.close();

  const pctx = await browser.newContext(); const pm = await pctx.newPage();
  await loginAs(pm, "pm@renttrack.demo", "/pm");
  const t = await pm.evaluate(async () => (await fetch("/api/vendors/V-108/terminate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "xxxxxxxxxxxx", typed: "TERMINATE" }) })).status);
  expect(t).toBe(403);
  const st = await pm.evaluate(async () => (await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
  expect(st).toBe(403);
  await pctx.close();
});

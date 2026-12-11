// 07 M2. Units and leases. Needs a freshly reset database (npm run db:reset).
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const api = (page: Page, url: string, body: unknown, method = "POST") =>
  page.evaluate(async ([u, b, m]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [url, body, method] as const);

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

test("M2-1 public units page: states per unit, no tenant data", async ({ page }) => {
  await page.goto("/units");
  await expect(page.getByRole("heading", { name: "Commercial spaces for rent" })).toBeVisible();
  const state = (code: string) => page.locator(`button[data-unit="${code}"]`).getAttribute("data-state");
  await expect(page.locator('button[data-unit="106"]')).toHaveAttribute("data-state", "open");
  expect(await state("107")).toBe("res");
  expect(await state("101")).toBe("soon");
  expect(await state("108")).toBe("soon");
  for (const c of ["102", "103", "104", "105"]) expect(await state(c)).toBe("occ");
  await page.getByRole("button", { name: "Floor 2" }).click();
  expect(await state("201")).toBe("open");
  expect(await state("202")).toBe("open");
  await expect(page.locator("button[data-unit]")).toHaveCount(2);
  const body = await page.locator("body").innerText();
  for (const s of ["Tech Haven", "Boutique 7", "John's Coffee", "V-1", "Balance", "Permit"]) expect(body).not.toContain(s);
  await page.getByRole("button", { name: "Floor 1" }).click();
  await page.locator('button[data-unit="101"]').click();
  await expect(page.locator("[data-selected='101']")).toContainText("From Jan 1, 2027");
  await expect(page.getByRole("link", { name: "Apply for Unit 101" })).toHaveAttribute("href", "/apply?unit=101");
  await page.locator('button[data-unit="107"]').click();
  await expect(page.locator("[data-selected='107']")).toContainText("On hold for another applicant");
  await expect(page.getByRole("link", { name: /Apply for Unit/ })).toHaveCount(0);
});

test("M2-2 assignment conflict is blocked, counted and the unit listed as contested", async ({ page, browser }) => {
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM system_counters WHERE counter='assignment_conflict' AND subject='Unit 106'"))[0].n;
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces");
  await page.locator('[data-unit="106"]').getByRole("button", { name: "Assign Vendor" }).click();
  const dlg = page.getByRole("dialog", { name: "Assign vendor to Unit 106" });
  await expect(dlg).toBeVisible();
  // Empty vendor: client validation.
  await dlg.getByRole("button", { name: "Assign Vendor" }).click();
  await expect(dlg.getByText("Please fix 1 field")).toBeVisible();
  await expect(dlg.getByText("Choose a vendor to assign.")).toBeVisible();
  await dlg.getByLabel("Vendor").selectOption("V-097");

  // Another officer assigns Unit 106 first.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await loginAs(p2, "pm@renttrack.demo", "/pm");
  const t = today();
  const first = await api(p2, "/api/leases", { unit: "106", vendorId: "V-1001", start: t, end: `${Number(t.slice(0, 4)) + 1}${t.slice(4)}`, rent: "10000.00", deposit: "20000.00" });
  expect(first.status).toBe(200);
  await other.close();

  await dlg.getByRole("button", { name: "Assign Vendor" }).click();
  await expect(dlg.getByRole("alert").filter({ hasText: "Unit already occupied" })).toContainText(/Unit 106 was assigned to another vendor (just now|\d+ min ago)\. Refresh and pick another unit\./);
  const after = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM system_counters WHERE counter='assignment_conflict' AND subject='Unit 106'"))[0].n;
  expect(after).toBe(before + 1);
  expect((await db("SELECT 1 FROM audit_log WHERE action='ASSIGNMENT_CONFLICT' AND entity='Unit 106'")).length).toBeGreaterThan(0);
  expect((await db<{ n: number }>("SELECT COUNT(*)::int n FROM leases WHERE unit_code='106' AND status IN ('active','conditional','ending')"))[0].n).toBe(1);

  // A seeded occupied unit: the overlap names the lease.
  const r = await api(page, "/api/leases", { unit: "108", vendorId: "V-097", start: "2027-01-15", end: "2027-12-31", rent: "12000", deposit: "24000" });
  expect(r.status).toBe(409);
  expect(r.body.title).toBe("Overlapping lease blocked");
  expect(r.body.error).toBe("Unit 108 already has an active lease until Jan 31, 2027. A new lease can start on Feb 1, 2027 or later.");
});

test("M2-3 banned V-066 is not listed and a direct request is refused", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces?floor=2");
  await page.locator('[data-unit="201"]').getByRole("button", { name: "Assign Vendor" }).click();
  const select = page.getByRole("dialog").getByLabel("Vendor");
  await expect(select.locator('option[value="V-066"]')).toHaveCount(0);
  await expect(select.locator('option[value="V-090"]')).toHaveCount(0);
  await expect(select.locator('option[value="V-097"]')).toHaveCount(1);
  const r = await api(page, "/api/leases", { unit: "201", vendorId: "V-066", start: "2027-01-01", end: "2027-12-31", rent: "18000", deposit: "36000" });
  expect(r.status).toBe(422);
  expect(JSON.stringify(r.body).toLowerCase()).not.toContain("banned");
  expect((await db("SELECT 1 FROM leases WHERE vendor_id='V-066' AND unit_code='201'")).length).toBe(0);
  expect((await db("SELECT 1 FROM audit_log WHERE action='UNIT_ASSIGN_REFUSED' AND entity='Unit 201 -> V-066'")).length).toBe(1);
});

test("M2-4 end V-108's assignment: confirm first, unit Available, balance stays, logged", async ({ page }) => {
  const charges = (await db<{ s: string }>("SELECT SUM(amount)::text s FROM charges WHERE vendor_id='V-108'"))[0].s;
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/leases/6");
  await expect(page.getByRole("heading", { name: "Lease · Unit 108 · Boutique 7" })).toBeVisible();
  await page.getByRole("button", { name: "End Assignment" }).click();
  const dlg = page.getByRole("dialog", { name: "End assignment for Unit 108?" });
  await expect(dlg).toContainText("The unit becomes Available on the effective date. Any unpaid balance stays on the vendor's ledger.");
  await expect(dlg).toContainText("Balance ₱12,360.00 unpaid.Vendor stays Delinquent.");
  // Nothing has changed yet.
  expect((await db<{ status: string }>("SELECT status FROM leases WHERE id=6"))[0].status).toBe("ending");
  // A past date is refused.
  await dlg.getByLabel("Effective date").fill("2026-11-20");
  await dlg.getByRole("button", { name: "End Assignment" }).click();
  await expect(dlg.getByText(/Effective date can't be before today \([A-Z][a-z]{2} \d{1,2}, \d{4}\)\./)).toBeVisible();
  await dlg.getByLabel("Effective date").fill(today());
  await dlg.getByLabel("Reason").selectOption("Non-payment");
  await dlg.getByRole("button", { name: "End Assignment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Assignment ended" })).toContainText("Unit 108 is now Available.");
  const l = (await db<{ status: string; end_reason: string }>("SELECT status, end_reason FROM leases WHERE id=6"))[0];
  expect(l).toEqual({ status: "ended", end_reason: "Non-payment" });
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code='108'"))[0].status).toBe("available");
  expect((await db<{ s: string }>("SELECT SUM(amount)::text s FROM charges WHERE vendor_id='V-108'"))[0].s).toBe(charges);
  const a = await db<{ after_val: { balance_left: number } }>("SELECT after_val FROM audit_log WHERE action='LEASE_ENDED' AND entity='Lease 6 · Unit 108'");
  expect(a.length).toBe(1);
  expect(a[0].after_val.balance_left).toBe(12360);
  await page.goto("/admin/spaces/108");
  await expect(page.getByRole("row").filter({ hasText: "Boutique 7" })).toContainText("Non-payment");
});

test("3.1 add a unit: field rules, duplicate code, success toast; 3.2 archive", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/spaces/new");
  await page.getByLabel("Unit code").fill("104");
  await page.getByLabel("Size (m²)").fill("0");
  await page.getByLabel("Base rent (₱ / month)").fill("15000.505");
  await page.getByRole("button", { name: "Save Unit" }).click();
  await expect(page.getByText("Please fix 2 fields")).toBeVisible();
  await expect(page.getByText("Size must be greater than 0.")).toBeVisible();
  await expect(page.getByText("Use at most 2 decimal places, e.g. 15000.50")).toBeVisible();
  await page.getByLabel("Size (m²)").fill("24");
  await page.getByLabel("Base rent (₱ / month)").fill("15000");
  await page.getByRole("button", { name: "Save Unit" }).click();
  await expect(page.getByText('Unit code "104" already exists.')).toBeVisible();
  await page.getByLabel("Unit code").fill("109");
  await page.getByRole("button", { name: "Save Unit" }).click();
  await expect(page).toHaveURL(/\/admin\/spaces\?floor=1$/);
  await expect(page.getByRole("status").filter({ hasText: "Unit 109 created" })).toContainText("Added to Floor 1 as Available. ₱15,000.00/month.");
  await expect(page.locator('[data-unit="109"]')).toBeVisible();
  expect((await db("SELECT 1 FROM audit_log WHERE action='UNIT_CREATED' AND entity='Unit 109'")).length).toBe(1);

  // Archive is blocked while occupied, allowed when Available.
  await page.goto("/admin/spaces/104");
  await expect(page.getByRole("button", { name: "Archive" })).toBeDisabled();
  await expect(page.getByText("Why is Archive disabled?")).toBeVisible();
  const blocked = await api(page, "/api/units/104/archive", {});
  expect(blocked.status).toBe(409);
  await page.goto("/admin/spaces/109");
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("dialog", { name: "Archive Unit 109?" }).getByRole("button", { name: "Archive" }).click();
  await expect(page).toHaveURL(/\/admin\/spaces$/);
  await expect(page.locator('[data-unit="109"]')).toHaveCount(0);
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code='109'"))[0].status).toBe("archived");
});

test("3.3 manual toggle to Available is blocked while a lease is open", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/spaces/104");
  await expect(page.getByRole("link", { name: "Edit Unit" })).toHaveCount(0);
  await page.getByRole("button", { name: "Mark as Available" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Unit has an active lease" })).toContainText("Use End Assignment");
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code='104'"))[0].status).toBe("occupied");
  // Leasing Officer can't open the edit page.
  const r = await page.goto("/admin/spaces/104/edit");
  expect(r?.status()).toBe(403);
});

test("3.5 leases list tabs and renew with overlap check", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.goto("/admin/leases?tab=ending");
  await expect(page.getByRole("row").filter({ hasText: "Tech Haven" })).toContainText(/Ends in \d+ days/);
  await page.goto("/admin/leases?tab=ended");
  await expect(page.getByRole("row").filter({ hasText: "Lucky Mobile (old)" })).toContainText("Terminated");
  await page.goto("/admin/leases?q=coffee&floor=1");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible();
  await page.goto("/admin/leases/1");
  await page.getByRole("button", { name: "Renew lease" }).click();
  const dlg = page.getByRole("dialog", { name: "Renew lease for Unit 101?" });
  await dlg.getByLabel("New end date").fill("2027-12-31");
  await dlg.getByLabel("Monthly rent (₱)").fill("15500");
  await dlg.getByRole("button", { name: "Renew lease" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lease renewed" })).toContainText("Unit 101 now ends Dec 31, 2027.");
  await expect(page.getByText("Renewed to Dec 31, 2027 · Rent changed ₱15,000 → ₱15,500")).toBeVisible();
  const l = (await db<{ status: string; end_date: string }>("SELECT status, end_date::text FROM leases WHERE id=1"))[0];
  expect(l).toEqual({ status: "active", end_date: "2027-12-31" });
});

test("vendors can't open staff unit pages or call the API", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  expect((await page.goto("/admin/spaces"))?.status()).toBe(403);
  const r = await api(page, "/api/leases", { unit: "201", vendorId: "V-104", start: "2027-01-01", end: "2027-12-31", rent: "1", deposit: "0" });
  expect(r.status).toBe(403);
});

test("9.2 lease ending job: 60-day move with notice, and expired leases close", async () => {
  await db("UPDATE leases SET end_date = (now() AT TIME ZONE 'Asia/Manila')::date + 30 WHERE id = 4");
  await db("UPDATE leases SET start_date = '2025-12-01', end_date = (now() AT TIME ZONE 'Asia/Manila')::date - 1 WHERE id = 3");
  const out = execSync("npm run -s job -- lease-ending", { encoding: "utf8" });
  expect(out).toContain(`"moved_to_ending":1`);
  expect(out).toContain(`"ended":1`);
  expect((await db<{ status: string }>("SELECT status FROM leases WHERE id = 4"))[0].status).toBe("ending");
  expect((await db("SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'leasing_officer' AND n.title = 'Lease ending' AND n.body LIKE 'Unit 104 · John''s Coffee%'")).length).toBeGreaterThan(0);
  const l3 = (await db<{ status: string; end_reason: string }>("SELECT status, end_reason FROM leases WHERE id = 3"))[0];
  expect(l3).toEqual({ status: "ended", end_reason: "Lease ended" });
  expect((await db<{ status: string }>("SELECT status FROM units WHERE code = '103'"))[0].status).toBe("available");
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'JOB_LEASE_ENDING'")).length).toBeGreaterThan(0);
});

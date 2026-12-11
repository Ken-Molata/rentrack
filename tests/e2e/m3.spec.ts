// 07 M3. Ledger and billing. Needs a freshly reset database (npm run db:reset).
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
// Earlier suites change leases (M2 ends V-103's lease), so this suite starts from the fresh seed.
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const api = (page: Page, url: string, body: unknown, method = "POST") =>
  page.evaluate(async ([u, b, m]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: m === "GET" ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [url, body, method] as const);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const bal = async (v: string) => Number((await db<{ b: string }>("SELECT ((SELECT COALESCE(SUM(amount),0) FROM charges WHERE vendor_id = $1) - (SELECT COALESCE(SUM(amount),0) FROM payments WHERE vendor_id = $1))::text AS b", [v]))[0].b);
const peso = (n: number) => "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const count = async (sql: string, p: unknown[] = []) => (await db<{ n: number }>(sql, p))[0].n;

test("M3-7 v_overdue for V-104: November penalty and December rent, with live days_late", async () => {
  const rows = await db<{ charge_type: string; period: string; unpaid: string; days_late: number; due_date: string }>(
    "SELECT charge_type, period, unpaid::text, days_late, due_date::text FROM v_overdue WHERE vendor_id = 'V-104' ORDER BY due_date");
  expect(rows.map((r) => [r.charge_type, r.period, r.unpaid])).toEqual([["late_penalty", "2026-11", "450.00"], ["base_rent", "2026-12", "15000.00"]]);
  for (const r of rows) {
    const expected = Math.round((Date.parse(today()) - Date.parse(r.due_date)) / 86_400_000);
    expect(r.days_late).toBe(expected);
  }
});

test("7.2 vendor sees only their own statement", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await page.goto("/portal/ledger");
  await expect(page.getByRole("heading", { name: "My Ledger" })).toBeVisible();
  await expect(page.getByText("Net outstanding balance")).toBeVisible();
  await expect(page.locator(".kpi-val")).toHaveText("₱15,450.00");
  await expect(page.getByText("Σ Charges ₱45,900.00 − Σ Payments ₱30,450.00 = ₱15,450.00")).toBeVisible();
  await expect(page.locator("tr.flag").first()).toContainText("Overdue");
  await expect(page.getByRole("button", { name: /Record Payment|Add Charge/ })).toHaveCount(0);
  expect((await page.goto("/admin/ledger/V-103"))?.status()).toBe(403);
});

test("M3-1 generate invoices twice: the second run posts nothing", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/billing/generate?period=2027-01");
  await expect(page.getByRole("heading", { name: "Generate Invoices · January 2027" })).toBeVisible();
  // Earlier suites may change leases, so the expected run is read from the preview (fresh seed: 5 invoices, ₱68,000.00).
  const pre = (await api(page, "/api/billing/preview?period=2027-01", null, "GET")).body as { rows: { vendorId: string; eligible: boolean; rent: number; utilities: number }[] };
  const elig = pre.rows.filter((r) => r.eligible);
  const n = elig.length, sum = elig.reduce((a, r) => a + r.rent + r.utilities, 0), ids = elig.map((r) => r.vendorId);
  expect(n).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Review vendors" }).click();
  await expect(page.locator('tr[data-vendor="V-101"]')).toHaveCount(0); // lease ends Dec 31
  await expect(page.getByText(`${n} invoices · ${peso(sum)} total`)).toBeVisible();
  await page.getByRole("button", { name: "Continue to confirm" }).click();
  await page.getByRole("button", { name: `Generate ${n} invoices` }).click();
  await expect(page.getByRole("status").filter({ hasText: `${n} invoices posted` })).toContainText(`${peso(sum)} added to vendor ledgers. Vendors were notified.`);
  expect(await count("SELECT COUNT(*)::int n FROM charges WHERE period = '2027-01' AND charge_type = 'base_rent'")).toBe(n);
  expect(await count("SELECT COUNT(*)::int n FROM notifications WHERE title = 'Rent charge posted' AND body LIKE 'January base rent % due Jan 5, 2027'")).toBe(n);
  // Second run: everything is already posted.
  await page.goto("/admin/billing/generate?period=2027-01");
  await page.getByRole("button", { name: "Review vendors" }).click();
  await expect(page.getByText("0 invoices · ₱0.00 total")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to confirm" })).toBeDisabled();
  // Even a direct request posts nothing new.
  const r = await api(page, "/api/billing/generate", { period: "2027-01", vendorIds: ids });
  expect(r.body.posted).toBe(0);
  expect(await count("SELECT COUNT(*)::int n FROM charges WHERE period = '2027-01' AND charge_type = 'base_rent'")).toBe(n);
});

test("M3-2 the same charge type twice for one vendor and period is blocked", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/billing?period=2026-12");
  await page.getByRole("button", { name: "Add Charge" }).click();
  const d = page.getByRole("dialog", { name: "Add Charge" });
  await d.getByLabel("Vendor").selectOption("V-104");
  await d.getByLabel("Charge type").selectOption("utilities");
  await d.getByLabel("Billing period").selectOption("2026-12");
  await d.getByLabel("Amount (₱)").fill("1200");
  await d.getByRole("button", { name: "Add Charge" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Charge added" })).toContainText("Utilities ₱1,200.00 posted to V-104 for Dec 2026.");
  await page.getByRole("button", { name: "Add Charge" }).click();
  await d.getByLabel("Vendor").selectOption("V-104");
  await d.getByLabel("Charge type").selectOption("utilities");
  await d.getByLabel("Billing period").selectOption("2026-12");
  await d.getByLabel("Amount (₱)").fill("1200");
  await d.getByRole("button", { name: "Add Charge" }).click();
  await expect(d.getByText("Utilities for December 2026 is already posted for this vendor.")).toBeVisible();
  const r = await api(page, "/api/charges", { vendorId: "V-104", type: "base_rent", period: "2026-12", amount: "15000", dueDate: "2026-12-05" });
  expect(r.status).toBe(409);
  expect(r.body.error).toBe("Base rent for December 2026 is already posted for this vendor.");
  expect(await count("SELECT COUNT(*)::int n FROM charges WHERE vendor_id = 'V-104' AND period = '2026-12' AND charge_type IN ('utilities','base_rent')")).toBe(2);
});

test("M3-3 a payment dated in the future is blocked", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger");
  await page.getByRole("button", { name: "Record Payment" }).click();
  const d = page.getByRole("dialog", { name: "Record Payment" });
  await d.getByLabel("Vendor").selectOption("V-205");
  await d.getByLabel("Amount (₱)").fill("1000");
  await d.getByLabel("Payment date").fill("2099-01-01");
  await d.getByLabel("Official receipt / reference no.").fill("OR-2099-0001");
  await d.getByRole("button", { name: "Record Payment" }).click();
  await expect(d.getByText("Please fix 1 field")).toBeVisible();
  await expect(d.getByText("Payment date can't be in the future.")).toBeVisible();
  const r = await api(page, "/api/payments", { vendorId: "V-205", amount: "1000", date: "2099-01-01", ref: "OR-2099-0001" });
  expect(r.status).toBe(400);
  expect(r.body.fields.date).toBe("Payment date can't be in the future.");
  expect(await count("SELECT COUNT(*)::int n FROM payments WHERE reference = 'OR-2099-0001'")).toBe(0);
});

test("M3-4 duplicate reference is blocked, counted and Finance alerted", async ({ page }) => {
  const before = await count("SELECT COUNT(*)::int n FROM system_counters WHERE counter = 'duplicate_payment' AND subject = 'OR-2026-1120'");
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger");
  await page.getByRole("button", { name: "Record Payment" }).click();
  const d = page.getByRole("dialog", { name: "Record Payment" });
  await d.getByLabel("Vendor").selectOption("V-104");
  await expect(d.getByText(`Current balance: ${peso(await bal("V-104"))}`)).toBeVisible();
  await d.getByLabel("Amount (₱)").fill("15000");
  await d.getByLabel("Official receipt / reference no.").fill("OR-2026-1120");
  await d.getByRole("button", { name: "Record Payment" }).click();
  await expect(d.getByText("Duplicate payment blocked. Reference OR-2026-1120 was already recorded.")).toBeVisible();
  expect(await count("SELECT COUNT(*)::int n FROM system_counters WHERE counter = 'duplicate_payment' AND subject = 'OR-2026-1120'")).toBe(before + 1);
  expect(await count("SELECT COUNT(*)::int n FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.role = 'finance_officer' AND n.title = 'Duplicate payment blocked'")).toBeGreaterThan(0);
  expect(await count("SELECT COUNT(*)::int n FROM audit_log WHERE action = 'DUPLICATE_PAYMENT_BLOCKED' AND entity = 'OR-2026-1120'")).toBe(1);
  expect(await count("SELECT COUNT(*)::int n FROM payments WHERE reference = 'OR-2026-1120'")).toBe(1);
});

test("4.4 record a payment: toast with new balance, logged", async ({ page }) => {
  const before = await bal("V-205");
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger");
  await page.getByRole("button", { name: "Record Payment" }).click();
  const d = page.getByRole("dialog", { name: "Record Payment" });
  await d.getByLabel("Vendor").selectOption("V-205");
  await d.getByLabel("Amount (₱)").fill("15,000.00");
  await d.getByLabel("Official receipt / reference no.").fill("OR-2026-1211");
  await d.getByRole("button", { name: "Record Payment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Payment recorded" })).toContainText(`₱15,000.00 credited to Kusina Express (V-205). New balance ${peso(before - 15000)}.`);
  expect(await count("SELECT COUNT(*)::int n FROM audit_log WHERE action = 'PAYMENT_RECORDED' AND entity = 'V-205 OR-2026-1211'")).toBe(1);
});

test("M3-5 payments can't be edited or deleted; only a reversal with a reason", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/payments");
  await expect(page.getByText("Payments can't be edited or deleted")).toBeVisible();
  await expect(page.locator('tr[data-ref="ADJ-0007"]')).toContainText("Reversal");
  await expect(page.locator('tr[data-ref="ADJ-0007"]')).toContainText('"Duplicate entry of OR-2026-1118"');
  await expect(page.getByRole("button", { name: /Edit|Delete/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edit|Delete/ })).toHaveCount(0);
  expect((await api(page, "/api/payments", {}, "PUT")).status).toBe(405);
  expect((await api(page, "/api/payments", {}, "DELETE")).status).toBe(405);
  // Reversal of OR-2026-1211 from the previous test.
  const pid = (await db<{ id: number }>("SELECT id FROM payments WHERE reference = 'OR-2026-1211'"))[0].id;
  const before = await bal("V-205");
  await page.goto("/admin/ledger/V-205");
  await page.getByRole("button", { name: "Post adjustment" }).click();
  const d = page.getByRole("dialog", { name: "Post adjustment" });
  await d.getByLabel("Entry to adjust").selectOption(`payment:${pid}`);
  await d.getByLabel("Amount (₱)").fill("500");
  await d.getByRole("button", { name: "Post adjustment" }).click();
  await expect(d.getByText("A reason is required.")).toBeVisible();
  await d.getByLabel("Reason").fill("Amount keyed wrong; receipt shows ₱14,500.00");
  await d.getByRole("button", { name: "Post adjustment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Adjustment posted" })).toContainText(`ADJ-0008 posted: −₱500.00 against OR-2026-1211. New balance ${peso(before + 500)}.`);
  expect((await db<{ amount: string }>("SELECT amount::text FROM payments WHERE id = $1", [pid]))[0].amount).toBe("15000.00");
  const a = await db<{ before_val: { balance: number }; after_val: { balance: number } }>("SELECT before_val, after_val FROM audit_log WHERE action = 'ADJUSTMENT_POSTED' AND entity LIKE 'V-205 ADJ-0008%'");
  expect([a[0].before_val.balance, a[0].after_val.balance]).toEqual([before, before + 500]);
  await expect(page.locator('tr[data-entry="ADJ-0008"]')).toContainText("Reversal of OR-2026-1211");
});

test("M3-6 overdue job: V-103 December penalty, Delinquent, one violation; second run adds nothing", async ({ page }) => {
  const out1 = execSync("npm run -s job:overdue", { encoding: "utf8" });
  expect(out1).toContain('"violations":2'); // V-103 and V-104; V-205 paid in 4.4, so 3 penalties here (4 on the bare seed)
  const pen = await db<{ amount: string; due_date: string }>("SELECT amount::text, due_date::text FROM charges WHERE vendor_id = 'V-103' AND charge_type = 'late_penalty' AND period = '2026-12'");
  expect(pen).toEqual([{ amount: "450.00", due_date: today() }]);
  expect(await count("SELECT COUNT(*)::int n FROM violations WHERE vendor_id = 'V-103' AND vtype = 'late_payment'")).toBe(1);
  const snap = async () => [await count("SELECT COUNT(*)::int n FROM charges"), await count("SELECT COUNT(*)::int n FROM violations"), await count("SELECT COUNT(*)::int n FROM notifications")];
  const s1 = await snap();
  const out2 = execSync("npm run -s job:overdue", { encoding: "utf8" });
  expect(out2).toContain('{"penalties":0,"violations":0,"reminders":0');
  expect(await snap()).toEqual(s1);
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await page.goto("/admin/ledger?q=Kusina+ni+Rosa");
  await expect(page.locator('tr[data-vendor="V-103"]')).toContainText("Delinquent");
  await expect(page.locator('tr[data-vendor="V-103"]')).toContainText(peso(await bal("V-103")));
  await expect(page.locator('tr[data-vendor="V-103"]').getByRole("link", { name: "Send Notice" })).toBeVisible();
  await page.locator('tr[data-vendor="V-103"]').getByRole("link", { name: "Send Notice" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Notice sent" })).toBeVisible();
  expect(await count("SELECT COUNT(*)::int n FROM audit_log WHERE action = 'NOTICE_SENT' AND entity = 'V-103'")).toBe(1);
});

test("4.7 Property Manager sees the ledger read-only", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/ledger");
  await expect(page.getByText("Your role can view ledgers but not edit them.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Record Payment|Add Charge/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Send Notice" })).toHaveCount(0);
  await page.goto("/admin/ledger/V-104");
  await expect(page.getByRole("button", { name: /Post adjustment|Record Payment/ })).toHaveCount(0);
  const r = await api(page, "/api/payments", { vendorId: "V-104", amount: "1", date: today(), ref: "OR-PM-0001" });
  expect(r.status).toBe(403);
  expect((await page.goto("/admin/payments"))?.status()).toBe(403);
});

test("Export CSV: ledger for Finance and PM, payments for Finance only, never for vendors", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  const l = await page.request.get("/api/ledger/export");
  expect(l.status()).toBe(200);
  expect(l.headers()["content-type"]).toContain("text/csv");
  const lt = await l.text();
  expect(lt.split("\n")[0]).toContain("Vendor ID,Vendor,Unit,Due date,Outstanding balance,Status");
  expect(lt).toContain("V-103,Kusina ni Rosa");
  const p = await page.request.get("/api/payments/export");
  expect(p.status()).toBe(200);
  expect(await p.text()).toContain("ADJ-0007");
  await page.context().clearCookies();
  await loginAs(page, "pm@renttrack.demo", "/pm");
  expect((await page.request.get("/api/ledger/export")).status()).toBe(200);
  expect((await page.request.get("/api/payments/export")).status()).toBe(403);
  await page.context().clearCookies();
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  expect((await page.request.get("/api/ledger/export")).status()).toBe(403);
});

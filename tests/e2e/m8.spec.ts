// 07 M8. Vendor portal, notifications and the phone layout. Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { PERMIT_CHECKS } from "../../lib/permit-rules";
import { db, loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const H = { Origin: BASE };
const LANDING: Record<string, string> = { pm: "/pm", compliance: "/compliance", finance: "/finance", leasing: "/leasing", admin: "/admin" };

async function staff(browser: Browser, who: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await loginAs(p, `${who}@renttrack.demo`, LANDING[who]);
  return p;
}

const uid = async (vid: string) => (await db<{ user_id: number }>("SELECT user_id FROM vendors WHERE id = $1", [vid]))[0].user_id;
const maxAudit = async () => (await db<{ m: number }>("SELECT COALESCE(MAX(id), 0)::int AS m FROM audit_log"))[0].m;

/** Runs one status change and returns the vendor's new notifications and the audit rows it wrote. */
async function measure(vid: string, act: () => Promise<unknown>) {
  const user = await uid(vid);
  const n0 = (await db<{ m: number }>("SELECT COALESCE(MAX(id), 0)::int AS m FROM notifications"))[0].m;
  const a0 = await maxAudit();
  await act();
  const notes = await db<{ title: string }>("SELECT title FROM notifications WHERE id > $1 AND user_id = $2", [n0, user]);
  const audits = (await db<{ action: string }>("SELECT action FROM audit_log WHERE id > $1 AND action NOT IN ('LOGIN_SUCCESS','NOTIFICATION_READ') ORDER BY id", [a0])).map((r) => r.action);
  return { notes: notes.map((n) => n.title), audits };
}

test("M8-1 V-104 dashboard: balance, standing card linking to My Standing, no recommendation", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await expect(page.getByRole("heading", { name: "Vendor Portal" })).toBeVisible();
  await expect(page.getByText("Welcome back, John's Coffee (Unit 104)")).toBeVisible();
  await expect(page.locator("[data-tile='balance']")).toContainText("₱15,450.00");
  const card = page.locator("[data-standing]");
  await expect(card).toContainText("My standing: Final warning · 3 of 4 violations");
  await expect(card).toHaveAttribute("href", "/portal/standing");
  await expect(page.locator("[data-banner='delinquent']")).toContainText("Delinquent account warning");
  await expect(page.locator("[data-tile='permit']")).toContainText("Pending Review");
  expect((await page.locator("body").innerText()).toLowerCase()).not.toContain("recommend");
  await card.click();
  await expect(page).toHaveURL(/\/portal\/standing$/);
});

test("M8-1b dashboard data comes from the session; other vendors' records are refused", async ({ page }) => {
  await loginAs(page, "ramon@techhaven.demo", "/portal");
  await expect(page.locator("p.muted", { hasText: "Welcome back, Tech Haven" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("John's Coffee");
  const other = (await db<{ id: number }>("SELECT n.id FROM notifications n JOIN vendors v ON v.user_id = n.user_id WHERE v.id = 'V-104' LIMIT 1"))[0].id;
  expect((await page.request.post(`/api/notifications/${other}/read`, { headers: H })).status()).toBe(403);
  expect((await page.goto("/admin/notifications"))!.status()).toBe(403);
});

test("M8-2 the portal at 390 px matches the phone layout", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await expect(page.getByRole("heading", { name: "Hi, John's Coffee" })).toBeVisible();
  await expect(page.getByText("Account delinquent")).toBeVisible();
  await expect(page.getByRole("link", { name: "Upload permit" })).toBeVisible();
  await expect(page.locator("aside.side")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Vendor Portal" })).toBeHidden();
  const nav = page.getByRole("navigation", { name: "Bottom navigation" });
  for (const t of ["Home", "Ledger", "Permits", "Log out"]) await expect(nav.getByText(t, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Notifications, \d+ unread/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // Every tap target in the bottom bar is at least 44 px tall.
  for (const h of await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "My Standing" })).toBeVisible();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "My Standing" }).click();
  await expect(page).toHaveURL(/\/portal\/standing$/);
  await nav.getByText("Ledger", { exact: true }).click();
  await expect(page).toHaveURL(/\/portal\/ledger$/);
  await nav.getByText("Log out", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Log out of RentTrack?" })).toBeVisible();
  await ctx.close();
});

test("Z vendor notifications: tabs, open an item, Mark all as read", async ({ page }) => {
  // Give bea a payment and a permit notice to filter on.
  const user = await uid("V-108");
  await db("INSERT INTO notifications (user_id, category, title, body, is_read, created_at) VALUES ($1, 'payment', 'Payment due', 'Test payment notice', FALSE, NOW()), ($1, 'permit', 'Permit expiring', 'Test permit notice', FALSE, NOW())", [user]);
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/notifications");
  await expect(page.getByText("Only notices about your own unit, ledger and permits appear here.")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Notification filter" });
  for (const t of ["All", "Unread", "Payments", "Permits"]) await expect(tabs.getByRole("link", { name: new RegExp(`^${t}`) })).toBeVisible();
  await tabs.getByRole("link", { name: "Payments" }).click();
  await expect(page.locator("[data-notification]")).toHaveCount(1);
  await expect(page.locator("[data-notification]")).toContainText("Payment due");
  await page.locator("[data-notification]").click();
  await expect(page).toHaveURL(/\/portal\/ledger$/);
  await page.goto("/portal/notifications?tab=unread");
  const before = await page.locator("[data-notification]").count();
  expect(before).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("You're all caught up")).toBeVisible();
  expect((await db<{ n: number }>("SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT is_read", [user]))[0].n).toBe(0);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'NOTIFICATIONS_READ' AND entity = $1", [`user:${user}`])).length).toBeGreaterThan(0);
});

test("S staff notifications: tabs and links to the record", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.goto("/admin/notifications");
  const tabs = page.getByRole("navigation", { name: "Notification filter" });
  for (const t of ["All", "Unread", "Permits", "Payments", "Security"]) await expect(tabs.getByRole("link", { name: new RegExp(`^${t}`) })).toBeVisible();
  await expect(page.getByText(/unread\. Each notification links to the record it's about\./)).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Reminder rules" })).toContainText("Lockouts and access denials can't be muted.");
  await tabs.getByRole("link", { name: "Permits" }).click();
  const item = page.locator("[data-notification]").first();
  await expect(item).toContainText("Re-verification needed");
  await item.click();
  await expect(page).toHaveURL(/\/admin\/compliance/);
});

test("M8-3 every status change sends the vendor exactly one notification and writes one audit row", async ({ browser }) => {
  const pm = await staff(browser, "pm");
  const comp = await staff(browser, "compliance");
  const fin = await staff(browser, "finance");
  const leasing = await staff(browser, "leasing");
  const results: Record<string, { notes: string[]; audits: string[] }> = {};
  const ok = async (r: Promise<{ ok(): boolean; status(): number; text(): Promise<string> }>) => { const x = await r; expect(x.ok(), `${x.status()} ${await x.text()}`).toBe(true); };

  // 10, 11: violations 1 and 2 for Naga Prints (V-110).
  const record = () => ok(pm.request.post("/api/violations", { headers: H, multipart: { vendorId: "V-110", type: "Sanitation", description: "Ink waste poured into the shared sink." } }));
  results["10 violation 1"] = await measure("V-110", record);
  results["11 violation 2 (final warning)"] = await measure("V-110", record);

  // 16: Naga Prints acknowledges, then disputes the second violation.
  const carla = await (await browser.newContext()).newPage();
  await loginAs(carla, "carla@nagaprints.demo", "/portal/standing");
  await ok(carla.request.post("/api/standing/ack", { headers: H, data: {} }));
  const vid = (await db<{ id: number }>("SELECT id FROM violations WHERE vendor_id = 'V-110' ORDER BY id DESC LIMIT 1"))[0].id;
  results["16 dispute filed"] = await measure("V-110", () => ok(carla.request.post("/api/standing/disputes", { headers: H, multipart: { violationId: String(vid), reason: "The sink is shared by three units on this floor." } })));
  const dispute = (await db<{ id: number }>("SELECT id FROM disputes WHERE violation_id = $1", [vid]))[0].id;
  results["16b dispute decided"] = await measure("V-110", () => ok(pm.request.post(`/api/disputes/${dispute}/decide`, { headers: H, data: { decision: "removed", reason: "Sink is shared; cannot attribute the waste." } })));

  // 13, 07, 14: suspend John's Coffee, approve its permit, lift the suspension.
  results["13 suspended"] = await measure("V-104", () => ok(pm.request.post("/api/vendors/V-104/suspend", { headers: H, data: { reason: "Three violations in twelve months." } })));
  const checks = Object.fromEntries(PERMIT_CHECKS.map((c) => [c.k, true]));
  results["07 permit approved"] = await measure("V-104", () => ok(comp.request.post("/api/permits/3/approve", { headers: H, data: { checks, typedNo: "NC-BP-DEMO-0104", typedExp: "2027-12-31" } })));
  results["14 suspension lifted"] = await measure("V-104", () => ok(pm.request.post("/api/vendors/V-104/lift", { headers: H, data: {} })));

  // 08: a permit rejected.
  results["08 permit rejected"] = await measure("V-1005", () => ok(comp.request.post("/api/permits/11/reject", { headers: H, data: { code: "edited", note: "The permit number looks altered." } })));

  // 17, 18: proofs accepted and rejected.
  const proof = async (ref: string) => (await db<{ id: number }>("SELECT id FROM payment_proofs WHERE reference = $1", [ref]))[0].id;
  results["17 proof accepted"] = await measure("V-111", async () => ok(fin.request.post(`/api/proofs/${await proof("OR-RS-1210")}/accept`, { headers: H })));
  results["18 proof rejected"] = await measure("V-104", async () => ok(fin.request.post(`/api/proofs/${await proof("DS-880214")}/reject`, { headers: H, data: { code: "proof_unreadable", note: "" } })));

  // 19: a reservation that lapses.
  results["19a unit reserved"] = await measure("V-112", () => ok(leasing.request.post("/api/reservations", { headers: H, data: { unit: "106", vendorId: "V-112" } })));
  await db("UPDATE reservations SET hold_until = NOW() - interval '1 minute' WHERE vendor_id = 'V-112' AND unit_code = '106' AND closed_at IS NULL");
  results["19 reservation lapsed"] = await measure("V-112", async () => { execSync("npm run -s job -- holds", { stdio: "ignore" }); });

  console.log(JSON.stringify(results, null, 1));
  for (const [k, r] of Object.entries(results)) {
    expect(r.notes, k).toHaveLength(1);
    // The job writes its own run summary (JOB_*) next to the change.
    expect(r.audits.filter((a) => !a.startsWith("JOB_")), k).toHaveLength(1);
  }
});

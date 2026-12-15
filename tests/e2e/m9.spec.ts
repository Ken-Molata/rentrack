// 07 M9. Admin modules and role dashboards (lean). Resets the database before it starts.
import { execSync } from "node:child_process";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { VIOLATION_KEYS } from "../../lib/settings-rules";
import { db, login, loginAs, PW } from "./helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const LANDING: Record<string, string> = { pm: "/pm", compliance: "/compliance", finance: "/finance", leasing: "/leasing", admin: "/admin" };
async function staff(browser: Browser, who: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await loginAs(p, `${who}@renttrack.demo`, LANDING[who]);
  return p;
}
const post = (p: Page, url: string, body: unknown) => p.evaluate(async ([u, b]) => {
  const r = await fetch(u as string, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}, [url, body] as const);

test("M9-1 vendors list shows registry, ban date and blocked fields; Banned filter", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/vendors");
  await expect(p.locator("[data-registry]", { hasText: "Registered" }).first()).toBeVisible();
  const banned = p.locator("[data-ban]").first();
  await expect(banned).toContainText(/Banned .* blocked/);
  await p.goto("/admin/vendors?status=Banned");
  const accounts = await p.locator("[data-account]").allTextContents();
  expect(accounts.length).toBeGreaterThan(0);
  expect(accounts.every((a) => a.includes("Banned"))).toBe(true);
});

test("M9-2 V-104 profile shows standing and registry", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/vendors/V-104");
  const s = p.getByRole("region", { name: "Standing and registry" });
  await expect(s).toContainText("3 of 4 active violations in 12 months");
  await expect(s.locator("[data-standing]")).toContainText("Suspension recommended");
  await expect(s.locator("[data-registry]")).toContainText("Registered");
});

test("M9-3 a deactivated staff email cannot be used for a new user", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/users");
  const email = "temp.staff@renttrack.demo";
  const made = await post(p, "/api/users", { name: "Temp Staff", email, role: "front_desk" });
  expect(made.status).toBe(200);
  const id = (await db<{ id: number }>("SELECT id FROM users WHERE email = $1", [email]))[0].id;
  expect((await post(p, `/api/users/${id}/status`, { op: "deactivate", typed: "DEACTIVATE" })).status).toBe(200);
  const again = await post(p, "/api/users", { name: "Temp Staff", email, role: "front_desk" });
  expect(again.status).toBe(422);
  expect(JSON.stringify(again.json)).toContain("This email belongs to a deactivated account (Temp Staff). Reactivate that account instead of creating a new one.");
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'USER_CREATE_BLOCKED'")).length).toBe(1);
});

test("M9-4 grace days change is saved and audited with before and after", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/settings");
  const rows = await db<{ key: string; value: string }>("SELECT key, value FROM settings WHERE key = ANY($1)", [VIOLATION_KEYS.map((f) => f.key)]);
  const values = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  values.grace_days = "6";
  const r = await post(p, "/api/settings", { values, password: PW });
  expect(r.status).toBe(200);
  expect((await db<{ value: string }>("SELECT value FROM settings WHERE key = 'grace_days'"))[0].value).toBe("6");
  const a = await db<{ before_val: Record<string, string>; after_val: Record<string, string> }>(
    "SELECT before_val, after_val FROM audit_log WHERE action = 'SETTINGS_UPDATED' AND result = 'success' ORDER BY id DESC LIMIT 1");
  expect(a[0].before_val.grace_days).toBe("5");
  expect(a[0].after_val.grace_days).toBe("6");
  // Jobs read settings on every run, so the next run uses the new value without a restart.
  execSync("npm run -s job -- overdue", { stdio: "ignore" });
});

test("Dashboards: every role sees its KPI tiles", async ({ browser }) => {
  const expectTile: Record<string, string> = { admin: "Total units", pm: "Occupied", leasing: "Available", finance: "Proofs to review", compliance: "Applications" };
  for (const who of Object.keys(LANDING)) {
    const p = await staff(browser, who);
    await expect(p.locator(`[data-kpi='${expectTile[who]}']`)).toBeVisible();
  }
});

test("Reports: tabs render and CSV export is logged", async ({ browser }) => {
  const p = await staff(browser, "admin");
  for (const t of ["Occupancy", "Compliance", "Outstanding balances", "Transactions", "Lease expiries"]) {
    await p.goto("/admin/reports");
    await p.getByRole("tab", { name: t }).click();
    await expect(p.getByRole("table", { name: t })).toBeVisible();
  }
  const res = await p.request.get("/api/reports/occupancy");
  expect(res.status(), await res.text()).toBe(200);
  expect(await res.text()).toContain("Unit,Floor,Type,Status");
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'REPORT_EXPORTED' AND result = 'success'")).length).toBe(1);
});

test("Office password link: admin issues it on screen, the vendor sets a new password, old link stops working", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/users?q=rosa%40kusinanirosa.demo");
  const row = p.locator("tr", { hasText: "rosa@kusinanirosa.demo" });
  await row.getByRole("button", { name: "Password link" }).click();
  const first = await p.locator("#pw-link-v").inputValue();
  await p.getByRole("button", { name: "Done" }).click();
  await row.getByRole("button", { name: "Password link" }).click();
  const link = await p.locator("#pw-link-v").inputValue();
  expect(link).toContain("/reset-password?token=");
  expect(link).not.toBe(first);
  expect((await db("SELECT 1 FROM audit_log WHERE action = 'PASSWORD_LINK_ISSUED'")).length).toBe(2);

  const v = await (await browser.newContext()).newPage();
  await v.goto(new URL(first).pathname + new URL(first).search);
  await expect(v.getByRole("heading", { name: "This link is no longer valid" })).toBeVisible();
  await v.goto(new URL(link).pathname + new URL(link).search);
  await v.getByLabel("New password").fill("Office#Link2026");
  await v.getByLabel("Confirm password").fill("Office#Link2026");
  await v.getByRole("button", { name: "Update password" }).click();
  await expect(v).toHaveURL(/\/login\?reset=1/);
  await login(v, "rosa@kusinanirosa.demo", "Office#Link2026");
  await expect(v).toHaveURL(/\/portal/);
});

test("New staff user: setup link is shown on screen after Create user", async ({ browser }) => {
  const p = await staff(browser, "admin");
  await p.goto("/admin/users");
  const add = p.getByRole("region", { name: "Add user" });
  await add.locator("#u-name").fill("Link Tester");
  await add.locator("#u-email").fill("link.tester@renttrack.demo");
  await add.locator("#u-role").selectOption("front_desk");
  await add.getByRole("button", { name: "Create user" }).click();
  await expect(p.locator("#pw-link-v")).toHaveValue(/\/reset-password\?token=/);
});

test("Office Edit details: PM corrects a vendor, Compliance corrects an open application, both audited", async ({ browser }) => {
  const p = await staff(browser, "pm");
  await p.goto("/admin/vendors/V-104");
  await p.getByRole("button", { name: "Edit details" }).click();
  await p.locator("#ed-tin").fill("123-456-789-000");
  await p.locator("#ed-reason").fill("TIN typed wrong at sign-up; checked at the office");
  await p.getByRole("button", { name: "Save changes" }).click();
  await expect(p.getByText("Already registered to V-103.")).toBeVisible();
  await p.locator("#ed-tin").fill("100-200-304-000");
  await p.locator("#ed-mobile").fill("09170004499");
  await p.getByRole("button", { name: "Save changes" }).click();
  await expect(p.getByText("Details updated", { exact: true })).toBeVisible();
  expect((await db("SELECT mobile FROM users WHERE email = 'juan@johnscoffee.demo'"))[0]).toEqual({ mobile: "09170004499" });
  expect((await db("SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'VENDOR_DETAILS_UPDATED'"))[0]).toEqual({ n: 1 });
  // Compliance cannot call the vendor edit; it edits applications instead.
  const c = await staff(browser, "compliance");
  expect((await post(c, "/api/vendors/V-104/details", {})).status).toBe(403);
  await c.goto("/compliance/applications/APP-2026-0144");
  await c.getByRole("button", { name: "Edit details" }).click();
  await c.locator("#ed-tin").fill("100-200-144-001");
  await c.locator("#ed-reason").fill("Applicant showed BIR Form 2303 at the office");
  await c.getByRole("button", { name: "Save changes" }).click();
  await expect(c.getByText("Details updated", { exact: true })).toBeVisible();
  expect((await db("SELECT tin FROM applications WHERE id = 'APP-2026-0144'"))[0]).toEqual({ tin: "100-200-144-001" });
  expect((await db("SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'APPLICATION_DETAILS_UPDATED'"))[0]).toEqual({ n: 1 });
});

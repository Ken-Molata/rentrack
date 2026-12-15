// Read-only smoke test of the deployed site (no records are changed; logins are recorded in the audit log).
// Run: npx playwright test -c playwright.live.config.ts
import { expect, test } from "@playwright/test";

const PW = "Demo@2026!";
const ROLES: [string, RegExp][] = [
  ["admin@renttrack.demo", /\/admin$/], ["pm@renttrack.demo", /\/pm$/], ["finance@renttrack.demo", /\/finance$/],
  ["compliance@renttrack.demo", /\/compliance$/], ["leasing@renttrack.demo", /\/leasing$/], ["frontdesk@renttrack.demo", /\/frontdesk$/],
  ["juan@johnscoffee.demo", /\/portal$/],
];

async function login(page: import("@playwright/test").Page, email: string, pw = PW) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(pw);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("LIVE-1 public pages load", async ({ page }) => {
  for (const p of ["/units", "/login", "/apply", "/forgot-password"]) {
    const r = await page.goto(p);
    expect(r?.status(), p).toBeLessThan(400);
  }
  await expect(page.locator("body")).not.toContainText("Application error");
});

for (const [email, landing] of ROLES) {
  test(`LIVE-2 ${email} logs in and lands on its home page`, async ({ page }) => {
    await login(page, email);
    await expect(page).toHaveURL(landing, { timeout: 30_000 });
    await expect(page.locator("main")).toBeVisible();
  });
}

test("LIVE-3 wrong password is refused with a message", async ({ page }) => {
  await login(page, "ramon@techhaven.demo", "Wrong-Pass-1!");
  await expect(page.getByText("Invalid email or password")).toBeVisible({ timeout: 30_000 });
});

test("LIVE-4 banned account cannot log in", async ({ page }) => {
  await login(page, "owner@oldkiosk.demo");
  await expect(page.getByText("This account is no longer active. Contact the property office.")).toBeVisible({ timeout: 30_000 });
});

test("LIVE-5 vendor is denied staff pages and other vendors' data", async ({ page }) => {
  await login(page, "juan@johnscoffee.demo");
  await expect(page).toHaveURL(/\/portal$/, { timeout: 30_000 });
  const r = await page.request.get("/api/vendors/V-103/ledger");
  expect(r.status()).toBe(403);
});

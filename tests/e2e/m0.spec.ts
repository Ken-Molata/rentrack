// 07 M0-4: a live label changes without a reload, within 30 seconds.
import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("M0-4 live labels roll over at midnight without reload", async ({ page }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.clock.install({ time: new Date("2026-12-10T23:59:45+08:00") });
  await page.goto("/admin");
  const header = page.locator('[data-live="header"]');
  await expect(header).toHaveText("Thursday, December 10, 2026");
  await page.clock.runFor(31_000); // crosses midnight; labels refresh every 30 s
  await expect(header).toHaveText("Friday, December 11, 2026");
});

test("M0 shell: 404 page and design tokens", async ({ page }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  const res = await page.goto("/admin/spaces/does-not-exist/nope");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("The unit, vendor or page may have been moved or archived.")).toBeVisible();
  await page.goto("/admin");
  const bg = await page.locator(".side").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(15, 23, 42)");
});

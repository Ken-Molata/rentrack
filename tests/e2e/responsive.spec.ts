// Responsive check for the testing report: every main screen at phone, tablet and desktop size.
// Each page must load without a server error or a script error and must not scroll sideways.
// A screenshot of each is saved in docs/test-evidence/responsive as evidence.
import { appendFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { PW } from "./helpers";

test.beforeAll(() => { execSync("npm run -s db:reset", { stdio: "ignore" }); });

const OUT = "docs/test-evidence/responsive";
const LOG = "docs/test-evidence/responsive-results.jsonl";
mkdirSync(OUT, { recursive: true });
mkdirSync("test-results", { recursive: true });

const DEVICES = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
];

const PAGES: { who: string | null; paths: string[] }[] = [
  { who: null, paths: ["/units", "/login", "/apply", "/forgot-password"] },
  { who: "juan@johnscoffee.demo", paths: ["/portal", "/portal/ledger", "/portal/payments", "/portal/compliance", "/portal/standing", "/portal/notifications", "/portal/profile"] },
  { who: "ana@bicolpili.demo", paths: ["/apply/status"] },
  { who: "admin@renttrack.demo", paths: ["/admin", "/admin/users", "/admin/settings", "/admin/health", "/admin/reports"] },
  { who: "pm@renttrack.demo", paths: ["/pm", "/admin/vendors", "/admin/vendors/V-104", "/admin/violations"] },
  { who: "leasing@renttrack.demo", paths: ["/leasing", "/admin/spaces", "/admin/leases"] },
  { who: "finance@renttrack.demo", paths: ["/finance", "/admin/billing", "/admin/payments", "/finance/proofs", "/admin/ledger"] },
  { who: "compliance@renttrack.demo", paths: ["/compliance", "/compliance/applications", "/compliance/applications/APP-2026-0142", "/admin/compliance"] },
  { who: "frontdesk@renttrack.demo", paths: ["/frontdesk"] },
];

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(PW);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

for (const d of DEVICES) {
  for (const group of PAGES) {
    test(`${d.name} ${d.width}x${d.height}: ${group.who ?? "public"}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: d.width, height: d.height }, isMobile: d.name === "phone", hasTouch: d.name !== "desktop" });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      if (group.who) await signIn(page, group.who);
      const failed: string[] = [];
      for (const path of group.paths) {
        errors.length = 0;
        const res = await page.goto(path, { waitUntil: "networkidle" });
        const status = res?.status() ?? 0;
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const file = `${OUT}/${d.name}${path.replace(/[^a-zA-Z0-9-]+/g, "_")}.jpg`;
        await page.screenshot({ path: file, type: "jpeg", quality: 60 });
        const ok = status < 400 && overflow <= 1 && errors.length === 0;
        appendFileSync(LOG, JSON.stringify({ device: d.name, size: `${d.width}x${d.height}`, who: group.who ?? "public", path, status, overflow, errors: [...errors], ok, file }) + "\n");
        if (!ok) failed.push(`${path} (status ${status}, overflow ${overflow}px${errors.length ? `, ${errors[0]}` : ""})`);
      }
      await ctx.close();
      expect(failed, failed.join("; ")).toEqual([]);
    });
  }
}

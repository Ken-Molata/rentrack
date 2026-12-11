// 07 M1. Authentication and access. Needs a freshly reset database.
import { expect, test } from "@playwright/test";
import { db, login, loginAs, PW, sha256 } from "./helpers";

test.describe.configure({ mode: "serial" });

const STAFF = [
  ["admin@renttrack.demo", "/admin", "A. Reyes"],
  ["pm@renttrack.demo", "/pm", "M. Perez"],
  ["finance@renttrack.demo", "/finance", "L. Garcia"],
  ["compliance@renttrack.demo", "/compliance", "C. Ocampo"],
  ["leasing@renttrack.demo", "/leasing", "R. Dizon"],
];

for (const [email, landing, name] of STAFF) {
  test(`M1-1 ${email} lands on ${landing} with welcome toast`, async ({ page }) => {
    await loginAs(page, email, landing);
    await expect(page.getByRole("status").filter({ hasText: "Logged in" })).toContainText(`Welcome back, ${name}.`);
  });
}

test("M1-2 vendor lands on /portal", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  await expect(page.getByRole("status").filter({ hasText: "Logged in" })).toContainText("Welcome back, John's Coffee.");
});

test("M1-3 empty form shows both errors and sends no request", async ({ page }) => {
  let sent = 0;
  page.on("request", (r) => { if (r.url().includes("/api/auth/login")) sent++; });
  await page.goto("/login");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Email is required.")).toBeVisible();
  await expect(page.getByText("Password is required.")).toBeVisible();
  expect(sent).toBe(0);
});

test("M1-4 one wrong password: message, attempts left, field cleared, counted and logged", async ({ page }) => {
  const before = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM system_counters WHERE counter='failed_login' AND subject='ramon@techhaven.demo'"))[0].n;
  await login(page, "ramon@techhaven.demo", "WrongPass#1");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toContainText("4 attempts remaining before a 15-minute lockout.");
  await expect(page.getByRole("textbox", { name: "Password", exact: true })).toHaveValue("");
  const after = (await db<{ n: number }>("SELECT COUNT(*)::int n FROM system_counters WHERE counter='failed_login' AND subject='ramon@techhaven.demo'"))[0].n;
  expect(after).toBe(before + 1);
  const logged = await db("SELECT 1 FROM audit_log WHERE action='LOGIN_FAILED' AND entity='ramon@techhaven.demo' AND result='denied'");
  expect(logged.length).toBeGreaterThan(0);
  // a correct login afterwards works and clears the count
  await login(page, "ramon@techhaven.demo");
  await expect(page).toHaveURL(/\/portal$/);
});

test("M1-5 five wrong passwords lock sign-in with 429 and alert the admin", async ({ page }) => {
  const email = "rey@bicolbrew.demo";
  await page.goto("/login");
  let last = 0;
  page.on("response", (r) => { if (r.url().includes("/api/auth/login")) last = r.status(); });
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("textbox", { name: "Password", exact: true }).fill("Wrong#" + i);
    await page.getByRole("button", { name: "Log in" }).click();
    if (i === 3) await expect(page.getByText("Last attempt before lockout")).toBeVisible();
    else if (i < 4) await expect(page.getByText(`${4 - i} attempt`)).toBeVisible();
  }
  await expect(page.getByRole("alert").filter({ hasText: "Too many login attempts" })).toContainText(/1[45]:\d\d min/);
  expect(last).toBe(429);
  await expect(page.getByRole("button", { name: "Locked — try again later" })).toBeDisabled();
  // the correct password is also refused while locked
  const r = await page.request.post("/api/auth/login", { data: { email, password: PW }, headers: { Origin: "http://localhost:3000" } });
  expect(r.status()).toBe(429);
  const alert = await db("SELECT 1 FROM notifications n JOIN users u ON u.id=n.user_id WHERE u.role='system_admin' AND n.title='Account locked' AND n.body LIKE $1", [email + "%"]);
  expect(alert.length).toBe(1);
});

for (const email of ["owner@oldkiosk.demo", "dante@luckymobile-old.demo"]) {
  test(`M1-6 banned ${email} is refused with 403 and a generic message`, async ({ page }) => {
    let status = 0;
    page.on("response", (r) => { if (r.url().includes("/api/auth/login")) status = r.status(); });
    await login(page, email);
    await expect(page.getByRole("alert").filter({ hasText: "no longer active" })).toHaveText("This account is no longer active. Contact the property office.");
    expect(status).toBe(403);
    await expect(page.locator("body")).not.toContainText(/banned/i);
    const logged = await db("SELECT 1 FROM audit_log WHERE action='LOGIN_FAILED' AND entity=$1 AND after_val->>'reason'='banned' AND created_at > NOW() - INTERVAL '1 minute'", [email]);
    expect(logged.length).toBe(1);
  });
}

test("M1-7 deactivated account is refused with 403", async ({ page }) => {
  let status = 0;
  page.on("response", (r) => { if (r.url().includes("/api/auth/login")) status = r.status(); });
  await login(page, "mark@quickbites.demo");
  await expect(page.getByRole("heading", { name: "Account deactivated" })).toBeVisible();
  await expect(page.getByText("Account deactivated. Contact the property office to restore access.")).toBeVisible();
  expect(status).toBe(403);
});

test("M1-8 a vendor cannot read another vendor's ledger (page or API)", async ({ page }) => {
  await loginAs(page, "juan@johnscoffee.demo", "/portal");
  const count = async () => (await db<{ n: number }>("SELECT COUNT(*)::int n FROM system_counters WHERE counter='access_denied' AND subject='V-104'"))[0].n;
  const c0 = await count();
  const api = await page.request.get("/api/vendors/V-103/ledger");
  expect(api.status()).toBe(403);
  const own = await page.request.get("/api/vendors/V-104/ledger");
  expect(own.status()).toBe(200);
  expect((await own.json()).balance).toBe("15450.00");
  const res = await page.goto("/admin/ledger?vendor=V-103");
  expect(res?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  await expect(page.getByText("Your role (Vendor) can't open Ledger & Billing. The attempt was logged.")).toBeVisible();
  expect(await count()).toBe(c0 + 2);
});

test("M1-9 Property Manager sees the ledger read-only", async ({ page }) => {
  await loginAs(page, "pm@renttrack.demo", "/pm");
  await page.goto("/admin/ledger");
  await expect(page.getByRole("status").filter({ hasText: "Read-only view" })).toContainText("Your role can view ledgers but not edit them.");
  await expect(page.getByRole("button", { name: /Record Payment|Add Charge|Adjust/ })).toHaveCount(0);
});

test("M1-10 idle 15 minutes ends the session; logging in returns to the same page", async ({ page }) => {
  await loginAs(page, "leasing@renttrack.demo", "/leasing");
  await page.clock.install();
  await page.goto("/admin/leases");
  await page.clock.runFor(13 * 60_000 + 2_000);
  await expect(page.getByRole("alertdialog")).toContainText("Still there?");
  await page.clock.runFor(2 * 60_000);
  await expect(page).toHaveURL(/\/login\?expired=1&next=%2Fadmin%2Fleases/);
  await expect(page.getByText("Session expired")).toBeVisible();
  await page.getByLabel("Email address").fill("leasing@renttrack.demo");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(PW);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/leases$/);
});

test("M1-10b the server also ends a session idle for 15 minutes", async ({ page }) => {
  await loginAs(page, "finance@renttrack.demo", "/finance");
  await db("UPDATE sessions SET last_seen_at = NOW() - INTERVAL '16 minutes' WHERE user_id = 3 AND revoked_at IS NULL");
  await page.goto("/admin/payments");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fpayments&expired=1/);
});

test("M1-11 forgot password: same message for every email, no link for banned", async ({ page }) => {
  for (const email of ["owner@oldkiosk.demo", "nobody@nowhere.demo", "compliance@renttrack.demo"]) {
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(`If an account exists for ${email}, a reset link is on its way. It expires in 30 minutes and works once.`)).toBeVisible();
    await expect(page.getByRole("button", { name: /Resend in 0:5\d/ })).toBeDisabled();
  }
  const banned = await db("SELECT 1 FROM password_reset_tokens t JOIN users u ON u.id=t.user_id WHERE u.email='owner@oldkiosk.demo'");
  expect(banned.length).toBe(0);
  const active = await db("SELECT 1 FROM password_reset_tokens t JOIN users u ON u.id=t.user_id WHERE u.email='compliance@renttrack.demo'");
  expect(active.length).toBe(1);
});

test("AC reset password: rules, sessions revoked, link works once", async ({ page, browser }) => {
  // another device is signed in
  const other = await browser.newPage();
  await loginAs(other, "carla@nagaprints.demo", "/portal");
  const token = "e2e-token-" + Date.now();
  await db("INSERT INTO password_reset_tokens (user_id, token_hash, created_at, expires_at) VALUES (15, $1, NOW(), NOW() + INTERVAL '30 minutes')", [sha256(token)]);
  await page.goto(`/reset-password?token=${token}`);
  await page.getByLabel("New password").fill("Weakpass12");
  await expect(page.getByText("At least one symbol (!@#$…)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  await page.getByLabel("New password").fill("Strong#Pass2026");
  await page.getByLabel("Confirm password").fill("Strong#Pass2026");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/login\?reset=1/);
  await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();
  // other device's session was revoked
  await other.goto("/portal/profile");
  await expect(other).toHaveURL(/\/login/);
  // link is single-use
  await page.goto(`/reset-password?token=${token}`);
  await expect(page.getByRole("heading", { name: "This link is no longer valid" })).toBeVisible();
  // new password works
  await login(page, "carla@nagaprints.demo", "Strong#Pass2026");
  await expect(page).toHaveURL(/\/portal$/);
  // restore the demo password
  await db("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE id = 1) WHERE id = 15");
});

test("Log out: confirmation, all devices option, toast", async ({ page }) => {
  await loginAs(page, "compliance@renttrack.demo", "/compliance");
  await page.getByRole("link", { name: "Log out" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your session token will be revoked on this device. Unsaved form entries will be lost.");
  await page.getByLabel("Log out of all devices").check();
  await page.getByRole("dialog").getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login\?loggedout=1/);
  await expect(page.getByRole("status").filter({ hasText: "You've been logged out" }).first()).toContainText("Your session ended securely.");
  const open = await db("SELECT 1 FROM sessions WHERE user_id = 4 AND revoked_at IS NULL");
  expect(open.length).toBe(0);
});

test("2.7 a vendor opening an admin page gets 403 and it is logged", async ({ page }) => {
  await loginAs(page, "lito@kusinaexpress.demo", "/portal");
  const res = await page.goto("/admin/users");
  expect(res?.status()).toBe(403);
  await expect(page.getByText("Your role (Vendor) can't open User Management. The attempt was logged.")).toBeVisible();
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(page).toHaveURL(/\/portal$/);
});

test("U change password: wrong current password and success", async ({ page }) => {
  await loginAs(page, "admin@renttrack.demo", "/admin");
  await page.goto("/account");
  await page.getByLabel("Current password").fill("NotMyPass#1");
  await page.getByRole("textbox", { name: "New password", exact: true }).fill("Admin#Pass2026");
  await page.getByLabel("Confirm new password").fill("Admin#Pass2027");
  await expect(page.getByText("Passwords don't match.")).toBeVisible();
  await page.getByLabel("Confirm new password").fill("Admin#Pass2026");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("Current password is incorrect.")).toBeVisible();
  await page.getByLabel("Current password").fill(PW);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /This device/ })).toBeVisible();
  await db("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE id = 2) WHERE id = 1");
});

test("AA vendor contact validation", async ({ page }) => {
  await loginAs(page, "bea@boutique7.demo", "/portal");
  await page.goto("/portal/profile");
  await expect(page.locator("dl.kv")).toContainText("Boutique 7");
  await page.getByLabel("Mobile number").fill("0917 12");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Enter an 11-digit mobile number, e.g. 0917 123 4567")).toBeVisible();
  await page.getByLabel("Mobile number").fill("0917 123 4567");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contact saved" })).toBeVisible();
});

test("2.7 more than 100 requests a minute from one user gets 429", async ({ page }) => {
  await loginAs(page, "mila@sarisariexpress.demo", "/portal");
  let last = 0;
  let body: { error?: string } = {};
  for (let i = 0; i < 101; i++) {
    const r = await page.request.post("/api/auth/ping", { headers: { Origin: "http://localhost:3000" }, data: {} });
    last = r.status();
    if (last === 429) { body = await r.json(); break; }
  }
  expect(last).toBe(429);
  expect(body.error).toBe("Slow down a little. Too many requests. Try again in 30 seconds.");
});

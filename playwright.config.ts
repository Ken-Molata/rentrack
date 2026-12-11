import { defineConfig } from "@playwright/test";

// Run against a server started with `npm run build && npm start` on a freshly reset database (`npm run db:reset`).
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1, // tests share one database and the login rate limit
  timeout: 60_000,
  use: {
    baseURL: process.env.APP_URL ?? "http://localhost:3000",
    timezoneId: "Asia/Manila",
    trace: "off",
  },
});

import { defineConfig } from "@playwright/test";

// Read-only smoke test of the deployed site. The first request can take about a minute while the free host wakes up.
export default defineConfig({
  testDir: "tests/live",
  workers: 1,
  timeout: 120_000,
  use: { baseURL: process.env.LIVE_URL ?? "https://renttrack-qqmq.onrender.com", timezoneId: "Asia/Manila", trace: "off" },
});

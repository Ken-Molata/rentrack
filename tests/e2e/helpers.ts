import { expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { Client } from "pg";

export const PW = "Demo@2026!";

export async function db<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/renttrack", options: "-c timezone=Asia/Manila" });
  await c.connect();
  try { return (await c.query(sql, params)).rows as T[]; } finally { await c.end(); }
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function login(page: Page, email: string, password = PW, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function loginAs(page: Page, email: string, landing: string) {
  await login(page, email);
  await expect(page).toHaveURL(new RegExp(landing.replace(/\//g, "\\/") + "$"));
}

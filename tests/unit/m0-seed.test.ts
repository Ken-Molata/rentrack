// M0-1 seed loads into an empty database; M0-2 balances (07 M0).
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";

const BASE = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/renttrack";
const DB = "renttrack_seedcheck";
const url = BASE.replace(/\/[^/]+$/, "/" + DB);
let c: Client;

beforeAll(async () => {
  const admin = new Client({ connectionString: BASE });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${DB}`);
  await admin.query(`CREATE DATABASE ${DB}`);
  await admin.end();
  // Throws (and fails the suite) on any SQL error.
  execFileSync("psql", [url, "-q", "-v", "ON_ERROR_STOP=1", "-f", "seed/renttrack_demo_seed.sql"], { stdio: "pipe" });
  c = new Client({ connectionString: url, options: "-c timezone=Asia/Manila" });
  await c.connect();
});
afterAll(async () => { await c?.end(); });

describe("M0-1 seed", () => {
  it("has 20 tables and 3 views", async () => {
    const r = await c.query(
      `SELECT COUNT(*) FILTER (WHERE table_type = 'BASE TABLE')::int AS t, COUNT(*) FILTER (WHERE table_type = 'VIEW')::int AS v
         FROM information_schema.tables WHERE table_schema = 'public'`);
    expect(r.rows[0]).toEqual({ t: 20, v: 3 });
  });
  it("row counts match 06-DATABASE.md", async () => {
    const expected: Record<string, number> = {
      settings: 17, users: 100, vendors: 91, applications: 6, documents: 11, rejection_reasons: 22,
      document_matches: 14, units: 10, leases: 8, permits: 86, reservations: 2, payment_proofs: 4, charges: 23,
      payments: 8, violations: 10, disputes: 1, bans: 2, notifications: 9, system_counters: 14, audit_log: 14,
    };
    const got: Record<string, number> = {};
    for (const t of Object.keys(expected)) got[t] = (await c.query(`SELECT COUNT(*)::int AS n FROM ${t}`)).rows[0].n;
    expect(got).toEqual(expected);
  });
});

describe("M0-2 balances", () => {
  it("charges minus payments per vendor", async () => {
    const r = await c.query(
      `SELECT v.id,
              COALESCE((SELECT SUM(amount) FROM charges WHERE vendor_id = v.id), 0)
            - COALESCE((SELECT SUM(amount) FROM payments WHERE vendor_id = v.id), 0) AS balance
         FROM vendors v`);
    const bal = Object.fromEntries(r.rows.map((x) => [x.id, Number(x.balance)]));
    expect(bal["V-104"]).toBe(15450);
    expect(bal["V-103"]).toBe(15000);
    expect(bal["V-108"]).toBe(12360);
    expect(bal["V-205"]).toBe(15320);
    expect(bal["V-066"]).toBe(31200);
    const others = Object.entries(bal).filter(([id]) => !["V-104", "V-103", "V-108", "V-205", "V-066"].includes(id));
    expect(others.filter(([, b]) => b !== 0)).toEqual([]);
  });
});

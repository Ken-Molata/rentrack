// Deploy start-up (Render): load the demo seed into an empty database once, then apply new migrations.
// It never resets a database that already has data. Run: `npx tsx scripts/db-init.ts`.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { dbUrl } from "../lib/db";

async function main() {
  const c = new Client({ connectionString: dbUrl(), options: "-c timezone=Asia/Manila" });
  await c.connect();
  const has = (await c.query<{ t: string | null }>("SELECT to_regclass('public.vendors')::text AS t")).rows[0].t;
  if (!has) {
    console.log("[db-init] empty database: loading the demo seed");
    await c.query(readFileSync(path.join(process.cwd(), "seed", "renttrack_demo_seed.sql"), "utf8"));
  }
  await c.query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT NOW())");
  const dir = path.join(process.cwd(), "db", "migrations");
  for (const f of (await import("node:fs")).readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if ((await c.query("SELECT 1 FROM schema_migrations WHERE name = $1", [f])).rowCount) continue;
    await c.query("BEGIN");
    try {
      await c.query(readFileSync(path.join(dir, f), "utf8"));
      await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
      await c.query("COMMIT");
      console.log("[db-init] applied", f);
    } catch (e) { await c.query("ROLLBACK"); throw e; }
  }
  await c.end();
}
main().catch((e) => { console.error(e); process.exit(1); });

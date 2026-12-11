# RentTrack

Web app for one property office that rents commercial units to vendors. Class project (BSCS-4A, Naga College
Foundation). All data is synthetic. Start with `CLAUDE.md`; the build plan is `docs/01-SETUP-GUIDE.md`.

Stack: Next.js 15 + TypeScript, PostgreSQL 16 through `pg` (plain SQL, the seed is the schema), Zod validation shared
by browser and server, bcrypt cost 12, server-side sessions, node-cron. Reasons: `docs/DECISIONS.md`.

## Run it

Needs Node 20+, PostgreSQL 15+ with `psql`, Python 3 (only for shifting seed dates).

```bash
cp .env.example .env          # then set SESSION_SECRET to 64 random characters
createdb renttrack
npm install
npm run db:reset              # loads seed/renttrack_demo_seed.sql, then db/migrations/*.sql
npm run build
npm run serve                 # http://localhost:3000, in Asia/Manila time
npm run jobs                  # background jobs (separate terminal)
```

`npm run db:reset:today` loads the seed shifted so its snapshot day (2026-12-10) becomes today.
Run one job by hand: `npm run job -- <name>` (sessions, lease-ending, overdue, payment-reminders, permit-expiry, permit-reminders, holds, violations). Add a date to run a job as of that Manila day, for example `npm run job -- permit-reminders 2026-12-24`.

Demo accounts and password: `docs/01-SETUP-GUIDE.md` section 4.4 (`Demo@2026!`).
Reset emails are printed in the server console while `SMTP_URL` is empty.

## Tests

```bash
npm test                      # unit tests: time labels, money, seed load, balances
npm run db:reset && npm run test:e2e   # end-to-end acceptance checks; needs the server running
```

Results per milestone: `docs/TEST-RESULTS.md`.

## Progress

| Milestone | State |
|---|---|
| M0 Foundation | Done |
| M1 Auth and RBAC | Done |
| M2 Units and leases | Done |
| M3 Ledger and billing | Done |
| M4 Applications and verification | Done |
| M5 Permits | Done |
| M6 Reservations and proof of payment | Done |
| M7 Violations and standing | Done |
| M8 Vendor portal and notifications | Done |
| M9 Admin modules and dashboards | Done (lean: main functions only) |
| M10 to M11 | Skipped by team decision. Routes exist with their role check and a placeholder body. |

## Deploy (free): Render + Neon

1. Neon: create a project (region Singapore, "Just Postgres"). Copy the connection string with **Connection pooling turned off** (the host must not contain `-pooler`).
2. Render: New → Blueprint → this repository. Paste the Neon string as `DATABASE_URL`. On its first start the app loads the demo seed into the empty database (`scripts/db-init.ts`); later starts only apply new migrations and never reset data.
3. GitHub: Settings → Secrets and variables → Actions → New secret `DATABASE_URL` (same string). `.github/workflows/jobs.yml` runs the daily jobs at 2:00 AM Manila and releases expired holds hourly. Run one by hand from the Actions tab (Run workflow).

The free Render service sleeps after 15 minutes without visitors; the first visit after that takes about a minute.

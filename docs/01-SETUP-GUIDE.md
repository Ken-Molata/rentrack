# 01. Setup guide

This guide takes an empty folder to a running RentTrack with the demo data loaded. Read `CLAUDE.md` first.

## 1. What you are building

- Users: 5 staff roles in the MVP (System Administrator, Property Manager, Leasing Officer, Finance Officer,
  Compliance Officer), Vendors, Applicants (people applying to become vendors), and 4 read-only Phase 2 roles
  (Property Owner, Internal Auditor, Facilities, Front Desk). Roles and landing pages: `03-SYSTEM-WORKFLOW.md` 1.2.
- Public pages (no login): Units and floor plan, Apply as a vendor, Login, Forgot and Reset password.
- One property, one office, Philippine context (PHP currency `₱`, TIN, DTI/SEC/CDA, BPLO permits, `Asia/Manila`).

## 2. Choose the stack (first task, then record it)

The team has not fixed a stack. Choose one that meets ALL of these, then write the choice and the reason at the
top of `docs/DECISIONS.md` before writing code.

| Constraint | Why |
|---|---|
| PostgreSQL 15 or newer | The seed uses PostgreSQL features (views with window functions, `ARRAY`, `JSONB`, `timestamptz`). |
| Runs fully on a student laptop for free | No paid APIs or hosting are allowed. |
| Server-side rendering or an API with server-side checks | RBAC and validation must run on the server (`03` 1.3). |
| The same validation rules in browser and server | `03` 1.3 rule 6. A shared schema library is the simplest way. |
| bcrypt password hashing, cost 12 | The seed's hashes are bcrypt cost 12 (`$2b$12$`). |
| Session cookie: httpOnly, Secure, SameSite | `03` 2.1 step 6. Idle timeout 15 minutes, absolute 8 hours. |
| A scheduler for background jobs | Nightly and every-5-minute jobs (`03` 9.2 and 4.8). A cron library or OS cron is fine. |
| Local file storage for uploads | IDs, permits and receipts. PDF, PNG, JPEG up to 5 MB. Store outside the web root. |
| Free OCR, optional | `03` 5.14 and 4.9 read uploaded documents. Use a free local engine (for example Tesseract). If OCR is not ready, the auto-match table shows "Couldn't read" and staff check by hand. Never call a paid OCR API. |
| Email optional, free only | Some notices say "and email". Use a free SMTP sandbox in development (for example Mailpit) or log emails to the console. In-app notifications are the required channel. |
| Tailwind or plain CSS matching `ui/rt.css` | The design uses Tailwind-like tokens: Blue-600 brand (#2563EB), Slate neutrals, Inter font. |

Any common stack satisfies this (for example Next.js + TypeScript + Prisma or Drizzle, Laravel, or Django).
Pick one, do not mix several.

## 3. Prerequisites

- Git
- PostgreSQL 15+ with `psql` on the PATH (or Docker with the `postgres:16` image)
- The runtime of the chosen stack
- Optional: Tesseract OCR, Mailpit

## 4. Database

### 4.1 Create and load

```bash
createdb renttrack
psql -d renttrack -v ON_ERROR_STOP=1 -f seed/renttrack_demo_seed.sql
```

With Docker:

```bash
docker run -d --name renttrack-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=renttrack -p 5432:5432 postgres:16
psql "postgresql://postgres:postgres@localhost:5432/renttrack" -v ON_ERROR_STOP=1 -f seed/renttrack_demo_seed.sql
```

The script drops and recreates every table, so it can be run again to reset the demo. It prints NOTICE lines
on the first run ("table does not exist, skipping"); those are expected.

### 4.2 Use the seed as the schema

The seed file IS the schema (20 tables, 3 views, all CHECK constraints). If the stack uses an ORM, generate the
models from this database (introspection) instead of writing a new schema by hand, so names and enums stay
identical. Later schema changes go in migrations and must be listed in `docs/DECISIONS.md`.

### 4.3 Seed dates

The seed is a snapshot of **2026-12-10, Asia/Manila**. Nothing in it is dated later, except deadlines that are
meant to be in the future (lease ends, permit expiry dates, the Unit 107 hold until 2026-12-12 18:00).
Because every day count is computed live, the demo drifts as real time passes (for example, a hold expires).
To make the snapshot day equal today before a demo:

```bash
python3 tools/shift_seed_dates.py seed/renttrack_demo_seed.sql seed/renttrack_demo_seed.today.sql
psql -d renttrack -v ON_ERROR_STOP=1 -f seed/renttrack_demo_seed.today.sql
```

Never edit the original seed to change dates.

### 4.4 Demo accounts

Every account uses the password `Demo@2026!`.

| Email | Role | Notes |
|---|---|---|
| admin@renttrack.demo | System Administrator | Andrea Reyes |
| pm@renttrack.demo | Property Manager | Miguel Perez |
| finance@renttrack.demo | Finance Officer | Liza Garcia |
| compliance@renttrack.demo | Compliance Officer | Carmen Ocampo |
| leasing@renttrack.demo | Leasing Officer | Rafael Dizon |
| frontdesk@renttrack.demo | Front Desk (Phase 2) | Joy Bernal |
| juan@johnscoffee.demo | Vendor V-104 John's Coffee | Unit 104, balance ₱15,450.00, 3 active violations (suspension recommended), proof of payment pending |
| rosa@kusinanirosa.demo | Vendor V-103 Kusina ni Rosa | Unit 103, December rent ₱15,000.00 unpaid, grace period ends 2026-12-10 |
| bea@boutique7.demo | Vendor V-108 Boutique 7 | Final warning, one violation under dispute, permit expired 2026-11-30 |
| lito@kusinaexpress.demo | Vendor V-205 Kusina Express | Re-verification needed, balance ₱15,320.00 |
| ramon@techhaven.demo | Vendor V-101 Tech Haven | Good standing, lease ending 2026-12-31 |
| carla@nagaprints.demo | Vendor V-110 Naga Prints Hub | Conditional lease, permit due 2026-12-21 |
| mila@sarisariexpress.demo | Vendor V-111 Sari-Sari Express | Unit 107 reservation, proof in review |
| rey@bicolbrew.demo | Vendor V-112 Bicol Brew | Unit 201 reservation lapsed 2026-12-08 |
| owner@oldkiosk.demo | Banned vendor V-090 | Login must be refused |
| dante@luckymobile-old.demo | Banned vendor V-066 | Login must be refused; balance ₱31,200.00 |
| dante.velasco@luckymobile.demo | Applicant APP-2026-0145 | Blocked: matches banned V-066 |
| ana@bicolpili.demo | Applicant APP-2026-0144 | More info needed (Sanitary Permit cut off) |
| jose@jcruztailoring.demo | Applicant APP-2026-0142 | Pending, possible duplicate |
| mark@quickbites.demo | Applicant APP-2026-0137 | Rejected, account deactivated |

Users 101 to 180 are the 80 synthetic permit vendors (V-1001 to V-1080), 20 per permit type
(new, renewal, special, amended). The full list is in `seed/renttrack_demo_permits.csv`.

## 5. Environment variables

Use these names unless the framework forces others; record any rename in `docs/DECISIONS.md`.

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/renttrack
APP_URL=http://localhost:3000
SESSION_SECRET=<64 random characters>
TZ=Asia/Manila
UPLOAD_DIR=./storage/uploads          # outside the public folder
MAX_UPLOAD_MB=5
OCR_ENABLED=false                     # true only if a local OCR engine is installed
SMTP_URL=                             # empty = log emails to the console
JOBS_ENABLED=true
```

Commit a `.env.example` with these keys. Never commit `.env`.

## 6. Settings are data, not constants

Billing, violation, security and retention values live in the `settings` table and are edited on the Settings
screens. Read them from the table at run time; do not hard-code them. Current values:

| Key | Value | Meaning |
|---|---|---|
| rent_due_day | 5 | Rent due on the 5th |
| grace_days | 5 | Days after due date before the penalty |
| late_penalty_pct | 3 | Penalty, % of the overdue amount |
| penalty_repeat_days | 30 | Repeat the penalty while unpaid |
| final_warning_at / suspension_at / termination_at | 2 / 3 / 4 | Violation counts for each escalation step |
| termination_unpaid_days | 90 | Unpaid days that also recommend termination |
| violation_window_months | 12 | How long a violation counts |
| dispute_window_days | 7 | Days a vendor has to dispute |
| expired_permit_grace_days | 7 | Days before an expired permit becomes a violation |
| conditional_permit_days | 30 | Days to upload a permit after a conditional assignment |
| max_login_attempts / lockout_minutes | 5 / 15 | Login lockout |
| idle_timeout_minutes | 15 | Session idle timeout |
| password_min_length | 10 | Password rule |
| rejected_application_retention_days | 90 | Then rejected application documents are deleted |

The reservation hold length (3 days) and the reservation fee (one month of the unit's base rent) are described
in `03` 4.8. Add a `reservation_hold_days` setting (value 3) and record it in `docs/DECISIONS.md`.

## 7. Milestones (build in this order)

Each milestone ends with its acceptance tests in `07-ACCEPTANCE-TESTS.md`. Screen letters match the canvas and
`05-SCREEN-MAP.md`.

| # | Milestone | Screens | Workflow sections |
|---|---|---|---|
| M0 | Project skeleton, DB connection, seed loaded, design tokens, layout shells (admin sidebar, vendor sidebar), toast and alert components, live-time helper | Main (design system), Feedback-States | 1.3, 9.3 to 9.6 |
| M1 | Auth and RBAC: login, lockout, logout, idle timeout, forgot and reset password, role routing, 403/404/429/500 pages, banned and deactivated login | A Login, Auth-States, AB/AC Password-Recovery, U Profile, AA Vendor Account | 2.1 to 2.7, 10.10 (login) |
| M2 | Units and leases: units list and toggle, add/edit/archive unit, assign vendor, leases, end assignment, public units page | C Space-Allocation, K Unit-Detail, L Unit-Form, M Leases, N Lease-Detail, AP Units | 3.1 to 3.6, 5.16 |
| M3 | Ledger and billing: charges, invoice generation, record payment, adjustments, ledger views, overdue and penalty job | D Ledger-Billing, O Rent-Dues, P Invoices, Q Payments, Vendor-Ledger | 4.1 to 4.7, 9.2, 10.3 |
| M4 | Vendor application and verification: apply wizard with live validation and registry check, applications queue, review with auto-match and per-document decisions, applicant status and resubmit | AH Apply, AI Applications, AJ Application-Review, AQ Application-Status | 5.6 to 5.15, 10.11 |
| M5 | Permits: vendor upload with permit type and ownership check, staff review checklist, approve, reject, expiry job | H Permit-Upload, E Compliance-Review | 5.1 to 5.5, 5.11, 5.12, 10.12 |
| M6 | Reservations and proof of payment: reserve unit, hold countdown, proof upload, finance review, hold release job | AR Vendor-Payments, AS Payment-Proofs | 4.8, 4.9 |
| M7 | Violations and standing: automatic and manual violations, escalation, suspend, terminate and ban, lift, disputes, vendor standing page, counters, system health, violation settings | AK Violations, AL Vendor-Standing, AM System-Health, AN Settings-Violations, AO Verify-States | 10.1 to 10.10 |
| M8 | Vendor portal and notifications: dashboard with standing card, notifications (staff and vendor), mobile layout | G Vendor-Portal, Vendor-Mobile, Z Vendor-Notifications, S Notifications | 7.1 to 7.6, 9.1 |
| M9 | Admin modules and dashboards: vendors list with registry labels, vendor profile with standing panel, users and audit log, settings, reports, role dashboards | B Admin-Dashboard, F Users-Audit, I Vendors, J Vendor-Profile, R Reports, T Settings, V PM, W Leasing, X Finance, Y Compliance | 6.1 to 6.5, 8.1 to 8.6 |
| M10 | Phase 2 read-only roles (only if time allows) | AD Exec, AE Auditor, AF Facilities, AG FrontDesk | 8.7 |
| M11 | Cross-check: every event in AT Mirror-States shows the right thing on both sides | AT Mirror-States | 10.13 |

## 8. Running the jobs

| Job | Schedule (Asia/Manila) | Section |
|---|---|---|
| Permit expiry check | 02:00 daily | 5.5, 9.2 |
| Permit reminders (30, 7, 1 days) | daily | 9.2 |
| Payment due reminder (3 days before) | daily | 4.6 |
| Overdue, penalty and violation check | daily | 4.6, 10.1, 10.3 |
| Escalation check | after every new violation, and daily | 10.4 |
| Lease ending check (60 days) | daily | 9.2 |
| Reservation hold release | every 5 minutes | 4.8 step 7 |
| Session cleanup | continuous | 2.5 |

Every job run writes an audit log row with its result. Provide a command to run each job once by hand (for
example `npm run job:overdue`) so the demo does not have to wait for the schedule. Jobs must be idempotent:
running one twice on the same day changes nothing the second time.

## 9. Done means

- The seed loads, every demo account logs in and lands on the right page, banned accounts are refused.
- Every screen in `05-SCREEN-MAP.md` marked MVP exists and matches its `.dc.html` (fields, columns, labels, text).
- All acceptance tests for M0 to M9 pass.
- `docs/DECISIONS.md` lists the stack, every added setting, every assumption, and every open question.
- The installation guide for the class deliverable can be produced from sections 3 to 5 of this file.

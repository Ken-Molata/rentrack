# Decisions log

Claude Code keeps this file up to date. How to run and test: `README.md`. One line per decision, newest last. Team decisions that override the
spec go in `08-KNOWN-GAPS-AND-DECISIONS.md` instead.

## Stack

- **Framework:** Next.js 15 (App Router) with React 19 and TypeScript 5. One codebase gives server-rendered pages,
  route handlers for the API and server-side RBAC in every page and handler. Free and runs on a laptop.
- **Database access:** PostgreSQL 16 through `pg` (node-postgres) with plain SQL. No ORM: the seed is the schema
  (`01` 4.2), and plain SQL keeps every table, enum and view name exactly as the seed has them. Schema changes after
  the seed live in `db/migrations/*.sql`, applied by `npm run db:migrate` and listed below.
- **Validation:** Zod schemas in `lib/validation.ts`, imported by both the browser forms and the server handlers
  (`03` 1.3 rule 6).
- **Passwords:** `bcryptjs`, cost 12 (compatible with the seed's `$2b$12$` hashes).
- **Sessions:** server-side rows in a `sessions` table, cookie holds a random token (only its SHA-256 is stored).
  Ending a session or all sessions is one UPDATE, so bans and password resets take effect at once (`08` D12).
- **Scheduler:** `node-cron` in a separate process (`npm run jobs`); each job also has a one-off command.
- **CSS:** the design's own `ui/rt.css` copied to `app/rt.css`, plus inline styles as in the screens. No Tailwind,
  so classes stay identical to the `.dc.html` files.
- **Tests:** Vitest for rules and helpers; Playwright (pre-installed Chromium) for end-to-end acceptance checks.
- **Time:** the server process and every database connection run in `Asia/Manila`. Seed timestamps are
  `TIMESTAMP` without time zone and are read as Manila wall-clock time.

## Assumptions made while building

| Date | Area | Assumption | Why | Screen or section |
|---|---|---|---|---|
| 2026-12-11 | Sessions | Server-side `sessions` table; cookie `rt_session` holds a random token, only its SHA-256 is stored. `Secure`, `httpOnly`, `SameSite=Lax`. | 08 D12: bans and resets must end sessions at once. Lax (not Strict) so links from the reset email keep the user's session working. | 03 2.1 step 6 |
| 2026-12-11 | Remember me | "Keep me signed in on this device (7 days)" only makes the cookie survive closing the browser (7-day cookie). The 15-minute idle and 8-hour absolute limits still apply on the server. | The screen offers 7 days but 03 2.5 says sessions end after 8 hours regardless. Listed as an open question. | A, 03 2.5 |
| 2026-12-11 | CSRF | Every state-changing API checks that the `Origin` header matches the host, and all bodies are JSON (forces a CORS preflight from other sites). | 03 2.1 step 4 asks for a CSRF check; this is the plainest check that needs no token plumbing. | 03 2.1 |
| 2026-12-11 | Login order | The password is checked before the account status. A wrong password on a banned or deactivated account gets the normal "Invalid email or password"; the 403 message is shown only with the right password. | Showing the 403 for any password would reveal that the email has an account (03 2 intro, 9.3 rule 4). | 03 2.1 step 5, 10.10 |
| 2026-12-11 | Lockout | Counted from `audit_log` `LOGIN_FAILED` rows with reason `wrong_password` for the same email + IP in the last `lockout_minutes`, after the last successful login from that pair. The fifth failure returns 429 at once. Banned and deactivated attempts are counted in `system_counters` but do not lock. | 03 2.1 step 4 and 10.9; `users.status = 'locked'` is not used because the lock is per email + IP and ends by itself. | 03 2.1, 10.9 |
| 2026-12-11 | Welcome toast name | Staff: first initial and last name ("A. Reyes"), as in the top bar of the screens. Vendors: business name ("John's Coffee"). | The Feedback-States board shows "Welcome back, A. Reyes." and the login prototype shows "John's Coffee" for the vendor. | 03 2.1 step 8 |
| 2026-12-11 | Banned login screen | Banned: alert above the login form (HF-Verify-States 01). Deactivated: separate card with the Deactivated badge (Auth-States 04). Text of both from 08 D4. | Two different designs exist for the two cases. | A, Auth-States, HF-Verify-States |
| 2026-12-11 | Prototype note | The "Prototype demo accounts … Reset demo" box on Login.dc.html is not built. | It describes the clickable prototype, not the app. | A |
| 2026-12-11 | Contact support link | "Contact support" under the login form links to the public units page. | No support page or address is designed. Open question. | A |
| 2026-12-11 | Rate limit | 100 requests per minute per signed-in session, in memory in the middleware. Anonymous requests and link prefetches are not counted; anonymous pages are protected by the login lockout and the reset-request limit. | 03 2.7 says "per user". Counting anonymous traffic by IP throttled every visitor behind one address. | 03 2.7 |
| 2026-12-11 | Reset requests | Limit of 3 per email per hour counted from `audit_log` `PASSWORD_RESET_REQUEST` rows. Reset emails are written to the server console while `SMTP_URL` is empty. | No table for it in the seed; 08 D5 allows console email. | 03 2.2 |
| 2026-12-11 | Strength meter | All rules pass: Strong (green). One rule missing: "Fair — add …" (yellow). Two or more: "Weak — add …" (red). | The screens show "Fair — add a symbol" and "Strong" only. | AC, U, AA |
| 2026-12-11 | Server errors | `onRequestError` logs `SERVER_ERROR` with the reference ID shown on the 500 page (derived from Next's error digest), bumps `server_error`, and alerts admins on the 11th in an hour. | 03 9.5, 10.9. | 500 page |
| 2026-12-11 | Access denied alert | At the 5th `access_denied` for one user in a calendar day, admins get a security notification. The counter subject is the vendor ID for vendors (as in the seed) and the email for staff. | 03 10.9. | 403 |
| 2026-12-11 | Menus | Admin menu copied from the newest admin screen (15 items). Added to role menus the pages the role owns that the older dashboards do not list: PM Violations; Finance Proofs & Reservations; Compliance Applications and Violations. | 05-SCREEN-MAP gives these pages to those roles; without a menu item they are unreachable. | Sidebars |
| 2026-12-11 | Nav counts | Applications = pending_verification; Proofs = pending proofs; Compliance / Review Queue = permits pending_review; Violations = vendors with suspension or termination recommended; Notifications = unread. | Badges are shown on the screens without a rule. | Sidebars |
| 2026-12-11 | Route access | Tenants & Vendors (/admin/vendors) is also open to Leasing and Compliance, and Reports to Compliance, Owner and Auditor. | Their sidebars on the screens link there ("Tenants & Vendors", "Vendors (view)", "Reports"). | 05-SCREEN-MAP I, R |
| 2026-12-11 | Stub pages | Every route in 05-SCREEN-MAP exists now with its final server-side role check and a placeholder body naming the milestone that builds it. | So 403 and 404 are correct from M1 on (a missing page would answer 404 instead of 403). | All |
| 2026-12-11 | Deadline today | A deadline on today's date reads "Ends today", "Expiring today" or "Due today". | 03 9.6 gives "in N days" and the after-date wording, not the day itself. | 03 9.6 |
| 2026-12-11 | Live labels | Labels render on the server, then the browser replaces them with its own clock right after hydration and every 30 seconds. | 03 9.6 step 3. | All |
| 2026-12-11 | Phone on staff profile | Optional, free text up to 20 characters. | Screen U shows a Phone field with no rule. | U |
| 2026-12-11 | Session cleanup job | Runs every minute (`npm run job -- sessions`), writes an audit row only when it ended at least one session. | "Continuous" in 01 section 8; an audit row every minute would bury the log. | 03 2.5, 9.2 |

## Schema changes after the seed

| Date | Migration | Change | Why |
|---|---|---|---|
| 2026-12-11 | 001_sessions_and_reset_tokens.sql | New tables `sessions` and `password_reset_tokens` | Server-side sessions (`08` D12) and single-use reset links (`03` 2.2, 2.3) |
| 2026-12-11 | 002_reservation_hold_days.sql | Add setting `reservation_hold_days = 3` | `08` D7 |
| 2026-12-11 | 003_email_reminders.sql | Add `users.email_reminders BOOLEAN DEFAULT TRUE` | Screen AA checkbox "Email me payment and permit reminders" has no column in the seed |

## Open questions for the team

| Date | Question | Blocking? |
|---|---|---|
| 2026-12-11 | Login screen offers "Keep me signed in on this device (7 days)", but `03` 2.5 ends every session after 8 hours. Built: 8 hours always, the checkbox only keeps the cookie after the browser closes. Should "remember me" allow 7 days? | No |
| 2026-12-11 | Where should "Contact support" on the login page go? Built: the public units page. | No |


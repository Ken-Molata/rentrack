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
| 2026-12-11 | Message conflicts (M2) | Where `03` and a screen word the same message differently, `03` is used (CLAUDE.md section 1 order): duplicate unit code reads `Unit code "104" already exists.` (screen L says "Unit 104 already exists on Floor 1. Use a unique code."); the unpaid-balance warning in N2 reads "Balance ₱12,360.00 unpaid. Vendor stays Delinquent." | Source order, not a guess. Listed so the team can align the screens. | 03 3.1, 3.6; L, N2 |
| 2026-12-11 | First rent charge | Assigning a vendor posts no charge; rent is billed in the next invoice run. The Assign Vendor help text keeps only "Linked automatically from the unit's base rate." and the success toast reads "[Business] → Unit 103. Status set to Occupied." | `03` 3.4 step 8 beats screen C ("First charge posts … on save", "₱18,500.00 charge posted"). Open question. | 03 3.4; C |
| 2026-12-11 | Deposit | The Assign Vendor modal has a "Deposit (₱)" field, default 2 × monthly rent. | `03` 3.4 step 3 asks for the deposit; screen C has no field. Every seed lease and the public page (AP) use 2 months. | 03 3.4; C, AP |
| 2026-12-11 | Assignment conflicts | Server transaction locks the unit row. A live lease on the unit assigned in the last 24 h gives "Unit already occupied. Unit 106 was assigned to another vendor 2 min ago. Refresh and pick another unit."; an older overlapping lease gives "Overlapping lease blocked" naming its end date (screen M text). Both bump `assignment_conflict` with subject "Unit 106" and log `ASSIGNMENT_CONFLICT`. | 03 3.4 step 6 has two cases; a seeded lease has no "assigned N min ago" time. | 03 3.4, 10.9; C, M |
| 2026-12-11 | Ineligible vendor | A direct request for a Banned or not-Verified vendor returns 422 "Choose a registered vendor from the list." (never "banned") and logs `UNIT_ASSIGN_REFUSED`. | 07 M2-3, CLAUDE.md hard rule. | 03 3.4 |
| 2026-12-11 | Special permit cap | If every live permit of the vendor is Special or Temporary, the lease can't end after the latest permit end: "The vendor's Special or Temporary permit ends on Dec 20, 2026. The lease can't end after it." | 03 5.11 step 2.2 gives the rule, no text. | 03 5.11 |
| 2026-12-11 | Conditional assignment | The "Conditional, permit to follow" checkbox creates the lease with status `conditional` and `permit_due` = today + `conditional_permit_days`. Reminders and the missed-deadline violation come with M5/M7. | 03 5.11 step 3. | C |
| 2026-12-11 | Unit status shown to staff | Space Allocation cards: Available (no lease, no hold), Reserved (blue badge, live reservation) or Occupied. The legend's Occupied count covers Reserved too. "Permit expired" replaces the size line when the tenant has no live permit and an expired one. | Screen C has only the two legend states; the seed has a reserved unit. | C |
| 2026-12-11 | Manual toggle | "Mark as Available" / "Mark as Occupied" button on Unit Detail (K), for the three roles that open Space Allocation. Available is refused while a lease is open ("Use End Assignment on the lease to free the unit."). Reserved units can't be toggled. | 03 3.3 steps 3–4 has no designed control; K is the unit's own page and keeps the grid as designed. | 03 3.3; K |
| 2026-12-11 | Archive | Confirmation modal "Archive Unit 109?" / "Archived units disappear from the grid but keep their history." Server refuses unless Available with no open lease. Unit codes stay unique after archiving. | 03 3.2 step 4 asks for a confirmation; none designed. | K |
| 2026-12-11 | Unit edit | `/admin/spaces/:id/edit`, Admin and PM only, same form as L. The unit code can't change (it keys leases and history). Floor list = existing floors plus the next one. Unit types Stall, Kiosk, Shop, Office (seed uses Shop). | 03 3.2 step 2; route not named in 05. | L |
| 2026-12-11 | End assignment | Effective date today: lease Ended and unit Available at once. Later date: lease keeps status Ending with `end_date` = effective date and the reason; the lease-ending job closes it on that day. No final charge is posted automatically (amount not defined; Finance adds one in M3 if needed). Toast "Assignment ended / Unit 108 is now Available." | 03 3.6 step 6. | N2 |
| 2026-12-11 | Renew | Modal "Renew lease for Unit 101?" with New end date and Monthly rent. Same overlap check; clears an earlier early-end reason; timeline shows "Renewed to … · Rent changed ₱15,000 → ₱15,500". | 03 3.5 step 3; no modal designed. | N |
| 2026-12-11 | Lease timeline | Built from `audit_log` (UNIT_ASSIGNED, LEASE_RENEWED, LEASE_ENDED), the oldest overdue charge ("Payment overdue · System"), and the end date. Seeded leases without an assignment row show the start date. | 03 3.5 step 2. | N |
| 2026-12-11 | Lease tabs | Active = every open lease (active, conditional, ending); Ending ≤ 60 days = open leases ending within 60 days, by date; Ended = ended or terminated. 10 rows per page. | Screen M counts "Active 36" including leases shown with an "Ends in" badge. | M |
| 2026-12-11 | Lease-ending job | Daily 12:10 AM: active leases within 60 days move to Ending and leasing staff get "Lease ending"; leases past their end close (reason "Lease ended" if none) and free the unit. Writes `JOB_LEASE_ENDING` every run. | 03 3.5 step 4, 9.2. | — |
| 2026-12-11 | Public units page | Status per 5.16 plus Reserved from live holds (proof in review or confirmed holds stay Reserved past the deadline). "Available soon" from the day after the lease end. Utilities read from the new `units.utilities`. No unit photo (no photos in the data). The property name comes from the new `property_name` setting. Only unit fields are sent to the browser. | 03 5.16, 07 M2-1; screen AP. | AP |
| 2026-12-11 | Balance and status | Balance = Σ charges − Σ payments, every charge counted (also charges due later, such as next month's invoice once generated). Status is computed at read time: Delinquent if an unpaid charge is past its due date plus `grace_days`; Pending due if the balance is above ₱0.00; otherwise Up to date. Payments are allocated to charges oldest-first to find what is unpaid. | 03 4.1, 4.5; screen D badges. | D |
| 2026-12-11 | Late penalty | 3% of the unpaid base rent of the period, posted once the grace days are over, as a `late_penalty` charge due on the day the job runs. If still unpaid, another penalty every `penalty_repeat_days`, with period "2026-11 #2", "#3" and so on (shown "Nov 2026 · 2nd penalty"). A missed run catches up all due repeats in one run. Only vendors with an open lease get penalties. | 03 4.5 gives the rate and the repeat; the base, the period label and the ended-lease case are not written. | 03 4.5 |
| 2026-12-11 | Late-payment violation | One `late_payment` violation per vendor per billing month, recorded by the overdue job with the vendor notice "Late payment; you now have N of 4 violations". Escalation (03 10.4) is built in M7. | 03 4.5 step 4. | 03 4.5, 10 |
| 2026-12-11 | Overdue reminders | Sent on days 1, 7 and 15 after the due date, once each; the step is remembered in the audit log (`OVERDUE_REMINDER`, "charge {id} day {n}"), so re-running the job sends nothing twice. Payment-due reminders go 3 days before the due date up to the day itself, one per day per charge. | 03 4.6, 9.1. | — |
| 2026-12-11 | Duplicate payment text | The message is `03` 4.4 wording, "Duplicate payment blocked. Reference X was already recorded.", not the screen sample "This reference was already recorded on Sep 15, 2026. …". The attempt increments `duplicate_payment`, logs `DUPLICATE_PAYMENT_BLOCKED`, and Finance users get the notification "Duplicate payment blocked". | 03 outranks the screen. | Record Payment, 03 4.4 |
| 2026-12-11 | Adjustments | The only correction. A payment is reversed with a negative adjustment linked to it (Reversal); a charge is reduced with a positive adjustment linked to it (Waiver, `PENALTY_WAIVED` if it is a penalty). Both need a reason, can't exceed what is left of the entry, and get the next ADJ-NNNN reference. No edit or delete in the UI or the API (PUT/DELETE return 405). | CLAUDE.md append-only rule, 03 4.4 step 6. | D, Q |
| 2026-12-11 | Generate Invoices | Review lists every vendor with a lease touching the period; a vendor whose leases end before the due date, start after it or already has base rent for the period is shown greyed with the reason. The Utilities column shows utilities already posted for the period; the run itself posts base rent only. Charges are inserted with `ON CONFLICT DO NOTHING`, so a second run posts nothing. | 03 4.2; screen P. Utility amounts are not defined anywhere. | P |
| 2026-12-11 | Statement PDF | "Download PDF" opens the browser print dialog on a print layout of the statement (no PDF library or service). | Free and local only. | D, My Ledger |
| 2026-12-11 | Charge description | Optional `description` on manual charges (Add Charge "Description"), stored in a new column. | Screen O drawer has the field; the seed has no column. | O |

## Schema changes after the seed

| Date | Migration | Change | Why |
|---|---|---|---|
| 2026-12-11 | 001_sessions_and_reset_tokens.sql | New tables `sessions` and `password_reset_tokens` | Server-side sessions (`08` D12) and single-use reset links (`03` 2.2, 2.3) |
| 2026-12-11 | 002_reservation_hold_days.sql | Add setting `reservation_hold_days = 3` | `08` D7 |
| 2026-12-11 | 003_email_reminders.sql | Add `users.email_reminders BOOLEAN DEFAULT TRUE` | Screen AA checkbox "Email me payment and permit reminders" has no column in the seed |
| 2026-12-11 | 004_units_utilities_property_name.sql | Add `units.utilities TEXT[]` (existing units get water and power) and setting `property_name = 'RentTrack Demo Plaza'` | Screen L has Utilities checkboxes and AP shows utilities and "[Property name]"; the seed has neither |
| 2026-12-11 | 005_ledger_notes_and_adjustment_links.sql | Add `payments.notes`, `payments.adjusts_payment_id`, `payments.adjusts_charge_id`, `charges.description`; link the seeded ADJ-0007 to OR-2026-1118 | Record Payment has a Notes field, Add Charge a Description, and an adjustment must name the entry it corrects |

## Open questions for the team

| Date | Question | Blocking? |
|---|---|---|
| 2026-12-11 | Login screen offers "Keep me signed in on this device (7 days)", but `03` 2.5 ends every session after 8 hours. Built: 8 hours always, the checkbox only keeps the cookie after the browser closes. Should "remember me" allow 7 days? | No |
| 2026-12-11 | Where should "Contact support" on the login page go? Built: the public units page. | No |
| 2026-12-11 | Screen C says the first rent charge posts when a vendor is assigned; `03` 3.4 step 8 says rent is included in the next invoice run. Built: next invoice run. Which one is meant? | No |
| 2026-12-11 | Screens L and N2 word two messages differently from `03` (duplicate unit code, unpaid balance on ending). Built: `03` wording. Should the screens or `03` change? | No |
| 2026-12-11 | What is the "final charge" posted when an assignment ends (`03` 3.6 step 6): prorated rent, a fixed fee, or only what staff enter? Built: nothing automatic. | No |
| 2026-12-11 | Is the late penalty 3% of the unpaid base rent only, or of everything unpaid for the period (utilities, other charges)? Built: base rent only. | No |
| 2026-12-11 | Should a vendor whose lease has ended keep getting late penalties on an old unpaid balance? Built: no, penalties only while a lease is open. | No |
| 2026-12-11 | Generate Invoices shows a Utilities column, but utility amounts are not defined anywhere. Built: the column shows utilities already posted; Finance adds utilities with Add Charge. | No |

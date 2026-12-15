# RentTrack Quality Assurance Test Plan

| | |
|---|---|
| System | RentTrack (https://renttrack-qqmq.onrender.com) |
| Testers | John Kent Molata, Joshua Pielago |
| Reference | 03-SYSTEM-WORKFLOW.md, 07-ACCEPTANCE-TESTS.md, DECISIONS.md |
| Password (all demo accounts) | `Demo@2026!` |

**Test accounts:** admin, pm, leasing, finance, compliance, frontdesk `@renttrack.demo`; vendors
juan@johnscoffee.demo (V-104), bea@boutique7.demo (V-108), mila@sarisariexpress.demo (V-111),
lito@kusinaexpress.demo (V-205), rosa@kusinanirosa.demo (V-103); applicant ana@bicolpili.demo;
banned dante@luckymobile-old.demo; deactivated mark@quickbites.demo.

**Conditions:** All testers share one live database. Test X-1 is run last. Record each result as Pass, Fail or Blocked.

---

## Part 1. Tester: John Kent Molata

**Scope:** Public site, authentication, applications, permits, Front Desk.

| ID | Test | Expected result | Result |
|---|---|---|---|
| J-1 | Open the site without logging in | Redirects to /units, "Commercial spaces for rent" | |
| J-2 | Review units on Floor 1 and Floor 2 | 106, 201, 202 Available; 107 Reserved; 101, 108 Available soon; others Occupied; no tenant names | |
| J-3 | Open /units and /apply on a phone | Layout fits the screen; no horizontal scrolling | |
| J-4 | Log in with each staff account | Lands on its own dashboard; toast "Logged in. Welcome back, [name]." | |
| J-5 | Log in with empty fields | "Email is required." and "Password is required." | |
| J-6 | Enter a wrong password five times (frontdesk) | "Too many login attempts" with countdown; administrator notified | |
| J-7 | Log in as the banned account | "This account is no longer active. Contact the property office." | |
| J-8 | Log in as the deactivated account | "Account deactivated. Contact the property office to restore access." | |
| J-9 | As juan, open /admin/vendors by URL | Access denied (403) | |
| J-10 | Submit Forgot password | Same confirmation message for any email | |
| J-11 | As admin, issue a Password link for rosa, send it by phone message, and set a new password | Link opens on the phone; rosa logs in with the new password | |
| J-12 | Open the used link again | "This link is no longer valid" | |
| J-13 | Apply: mobile number `12345` | "Use an 11-digit number starting with 09, e.g. 0917 555 0143." | |
| J-14 | Apply: TIN `100-200-304-000` | "This TIN is already registered to a vendor account…" | |
| J-15 | Apply: TIN `552-552-552-000` | "We can't accept this online. Please visit the property office with your valid ID." | |
| J-16 | Apply: select a non-food business type; tick representative | Sanitary Permit not required; authorization letter required | |
| J-17 | Upload a file over 5 MB | File-specific error with retry | |
| J-18 | Submit a complete application | Reference number APP-2026-xxxx issued | |
| J-19 | As compliance, send back APP-2026-0144; log in as ana | Ana sees the reason and a Re-upload button | |
| J-20 | As compliance, verify the application from J-18 | Vendor record created, labelled Registered | |
| J-21 | As juan, upload a permit with owner name `Maria Cruz` | "This doesn't match the verified owner (Juan Dela Cruz)…" | |
| J-22 | Upload a valid permit; compliance rejects it | Vendor sees Rejected with the reason; one notification | |
| J-23 | As frontdesk, look up V-104 | Business, unit, permit and access shown; no amounts | |

---

## Part 2. Tester: John Kent Molata

**Scope:** Units and leases, billing, ledger, payments, reservations and proofs, reports, dashboards.

| ID | Test | Expected result | Result |
|---|---|---|---|
| K-1 | As each staff role, open the dashboard | Summary tiles and lists load; tiles open the related page | |
| K-2 | As leasing, assign a vendor to an occupied unit | Blocked | |
| K-3 | As admin, add a unit and edit it | Saved; shown on /units | |
| K-4 | As finance, generate invoices for the current month twice | Second run posts no new charges | |
| K-5 | Add the same charge twice for one vendor and month | Second charge blocked | |
| K-6 | Record a payment dated tomorrow | Blocked | |
| K-7 | Record a payment with reference `OR-2026-1120` | "Duplicate payment blocked. Reference OR-2026-1120 was already recorded." | |
| K-8 | Attempt to edit or delete a payment | Not allowed; reversal with reason only | |
| K-9 | As pm, open the ledger | Read-only banner; no action buttons | |
| K-10 | As mila, open Payments & Proofs | Unit 107 "Proof under review · hold paused" | |
| K-11 | Submit a proof with reference `OR-RS-1210` | "You already submitted this reference. Use the number on your new receipt." | |
| K-12 | As finance, open proof OR-2026-0915 | Flagged as already recorded; Accept disabled | |
| K-13 | Accept Sari-Sari Express's ₱10,000.00 proof | Payment posted; reservation Confirmed; vendor notified once | |
| K-14 | Open each Reports tab and export CSV | Data shown; file downloads | |
| K-15 | Export reports 11 times in one hour | 11th refused | |
| K-16 | End V-108's lease (after P-11) | Confirmation shown; unit Available; balance retained | |

---

## Part 3. Tester: Joshua Pielago

**Scope:** Vendor portal, violations and standing, administration, two-sided updates.

| ID | Test | Expected result | Result |
|---|---|---|---|
| P-1 | As juan, open the dashboard | Balance ₱15,450.00; "My standing: Final warning · 3 of 4 violations" | |
| P-2 | Open the portal on a phone | Bottom bar Home, Ledger, Permits, Log out; menu opens | |
| P-3 | Open a notification; Mark all read | Opens the related page; unread count is zero | |
| P-4 | As pm, open Violations | John's Coffee, 3 active, "Suspension recommended" | |
| P-5 | Record a violation with 5 characters | "Describe what happened in at least 10 characters." | |
| P-6 | As juan, open My Standing | "I acknowledge" required before use | |
| P-7 | Send a valid dispute | Toast "Dispute sent"; status "Under dispute" | |
| P-8 | As pm, decide the dispute | Vendor notified with the decision and reason | |
| P-9 | Suspend V-104, then lift the suspension | Restricted access while suspended; full access after lifting | |
| P-10 | As bea, open My Standing | Expired-permit violation "Under dispute" | |
| P-11 | As pm, remove that violation | Recorded as Removed; vendor notified once | |
| P-12 | As admin, open Tenants & Vendors; filter Banned | Registered/Banned labels; ban date and blocked details | |
| P-13 | Open vendor V-104 | "Standing and registry" with 3 violations | |
| P-14 | Add user with `mark@quickbites.demo` | "This email belongs to a deactivated account (Mark T. Lim)…" | |
| P-15 | Add a new Front Desk user | Setup link shown on screen | |
| P-16 | Deactivate and reactivate that user | Login blocked while deactivated | |
| P-17 | Change Grace days 5 to 6 with password; restore to 5 | "Settings saved"; audit shows old and new values | |
| P-18 | Open System Health and Audit Logs | Counters and log entries for today's actions | |
| P-19 | Staff action on V-104 (violation, permit, proof, suspension) | Vendor side updates with exactly one notification each | |
| P-20 | Vendor action (dispute, permit, proof) | Appears in the staff queue | |

---

## Final test (all testers complete)

| ID | Test | Expected result | Result |
|---|---|---|---|
| X-1 | As admin, terminate V-205 (type TERMINATE, give reason) | Lease ended; unit Available; login blocked | |
| X-2 | Apply with V-205's TIN | "We can't accept this online. Please visit the property office with your valid ID." | |

---

## Defect log

| No. | Test ID | Tester | Description | Expected | Status |
|---|---|---|---|---|---|
| 1 | | | | | |

## Sign-off

| Tester | Part | Passed | Failed | Blocked | Date | Signature |
|---|---|---|---|---|---|---|
| John Kent Molata | 1 | | | | | |
| John Kent Molata | 2 | | | | | |
| Joshua Pielago | 3 | | | | | |

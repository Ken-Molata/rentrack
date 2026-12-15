# Acceptance test results

Run on 2026-12-11 against a fresh `npm run db:reset` (seed snapshot 2026-12-10, not shifted), production build,
Chromium. Unit tests: `npm test` (21 passed). End-to-end: `npm run test:e2e` (25 passed, two runs in a row).

## M0. Foundation

| ID | Result | How it is checked |
|---|---|---|
| M0-1 | Pass | `tests/unit/m0-seed.test.ts` loads the seed into an empty database: no errors, 20 tables, 3 views, every row count equals `06-DATABASE.md` |
| M0-2 | Pass | Same file: V-104 ₱15,450.00, V-103 ₱15,000.00, V-108 ₱12,360.00, V-205 ₱15,320.00, V-066 ₱31,200.00, all others ₱0.00 |
| M0-3 | Pass | `tests/unit/m0-time.test.ts`: just now, N min ago, N h ago, Yesterday, N days ago, date after 7 days; plus audit, days-late, deadline, waiting and header formats |
| M0-4 | Pass | `tests/e2e/m0.spec.ts`: browser clock set to 23:59:45 Manila, header goes from Thursday to Friday within 31 s without a reload. Unit test checks "5 days late" becomes "6 days late" across Manila midnight |
| M0-5 | Pass | Unit test of `peso()`: `₱15,450.00` style |

## M1. Authentication and access

| ID | Result | Note |
|---|---|---|
| M1-1 | Pass | All five staff accounts land on /admin, /pm, /finance, /compliance, /leasing with "Logged in · Welcome back, [name]." |
| M1-2 | Pass | juan@johnscoffee.demo lands on /portal |
| M1-3 | Pass | Both messages under the fields; no request sent |
| M1-4 | Pass | "Invalid email or password" + "4 attempts remaining before a 15-minute lockout."; password cleared; `failed_login` counter and `LOGIN_FAILED` audit row written |
| M1-5 | Pass | Fifth failure returns 429, "Too many login attempts" with a countdown, button "Locked — try again later" disabled; correct password also refused while locked; "Account locked" notification to the System Administrator |
| M1-6 | Pass | Both banned accounts: 403, "This account is no longer active. Contact the property office.", no reason shown, attempt logged |
| M1-7 | Pass | 403, "Account deactivated. Contact the property office to restore access." |
| M1-8 | Pass | Vendor gets 403 on `/api/vendors/V-103/ledger` and on `/admin/ledger`; own ledger API works (balance 15450.00); access-denied counter +2 |
| M1-9 | Pass | Banner "Read-only view · Your role can view ledgers but not edit them."; no action buttons. The ledger body itself is M3 |
| M1-10 | Pass | "Still there?" after 13 minutes idle, logged out at 15 with "Session expired"; logging in returns to /admin/leases. Server-side idle expiry also checked |
| M1-11 | Pass | Same message for banned, unknown and active emails; a reset token is created only for the active account |

Extra checks in the same suite: reset password (rules, other sessions revoked, link single-use), log out with
"Log out of all devices", 403 page text and "Go to my dashboard", change password (wrong current password, success,
other sessions), vendor contact validation, 100-requests-per-minute limit (429 with the toast text).

## M2. Units and leases

Run: `npm run db:reset`, then `npx playwright test tests/e2e/m2.spec.ts --trace off` (all 34 e2e tests and 22 unit tests also pass together).

| ID | Result | Note |
|---|---|---|
| M2-1 | Pass | /units without login: 106, 201, 202 Available; 107 Reserved; 101 and 108 Available soon (101 "From Jan 1, 2027"); 102–105 Occupied. No tenant names, vendor IDs, balances or permit words on the page or in its data |
| M2-2 | Pass | A second officer assigns Unit 106 while the first has the modal open: "Unit already occupied · Unit 106 was assigned to another vendor just now. Refresh and pick another unit."; `assignment_conflict` +1 with subject "Unit 106"; `ASSIGNMENT_CONFLICT` logged; one lease only. Overlap on 108 names the lease end (Jan 31, 2027) |
| M2-3 | Pass | V-066 and V-090 not in the vendor list; direct POST returns 422 without the word "banned"; no lease; `UNIT_ASSIGN_REFUSED` logged |
| M2-4 | Pass | End Assignment opens "End assignment for Unit 108?" with "Balance ₱12,360.00 unpaid."; nothing changes until confirmed; past date refused; lease Ended (Non-payment), Unit 108 Available, charges unchanged, `LEASE_ENDED` logged with balance_left 12360 |

Extra checks: add unit (size, 2-decimal and duplicate-code rules, "Unit 109 created" toast), archive blocked while
occupied and allowed when Available, manual toggle blocked by an open lease, Leasing Officer gets 403 on the edit page,
lease tabs and search, renew with timeline entry, vendor 403 on pages and API, lease-ending job (60-day move with
"Lease ending" notice, expired lease closed and unit freed).

## M3. Ledger and billing

Run: `npm run db:reset`, then `npx playwright test --trace off` (45 e2e tests across M0–M3 pass together; the M3 suite resets the database itself before it starts). 22 unit tests pass; typecheck clean.

| ID | Result | Note |
|---|---|---|
| M3-1 | Pass | Generate Invoices for January 2027: review lists 5 eligible vendors (₱68,000.00 on the fresh seed; V-101 left out, its lease ends Dec 31), toast "5 invoices posted / ₱68,000.00 added to vendor ledgers. Vendors were notified.", one "Rent charge posted" notice each. Second run: "0 invoices · ₱0.00 total", Continue disabled; a direct API call posts 0 |
| M3-2 | Pass | Utilities for V-104 Dec 2026 posts once; the second is refused on the form with "Utilities for December 2026 is already posted for this vendor."; base rent via API returns 409 with the same pattern |
| M3-3 | Pass | Payment dated 2099-01-01: "Please fix 1 field" and "Payment date can't be in the future."; API returns 400; nothing stored |
| M3-4 | Pass | OR-2026-1120 again: "Duplicate payment blocked. Reference OR-2026-1120 was already recorded."; `duplicate_payment` +1; Finance notified "Duplicate payment blocked"; `DUPLICATE_PAYMENT_BLOCKED` logged; still one payment with that reference |
| M3-5 | Pass | No Edit or Delete anywhere; PUT and DELETE on /api/payments return 405. Reversal without a reason shows "A reason is required."; with a reason it posts ADJ-0008 linked to OR-2026-1211, the payment row unchanged, audit before/after balance |
| M3-6 | Pass | Overdue job: V-103 gets a ₱450.00 penalty for 2026-12 and one late-payment violation; second run `{"penalties":0,"violations":0,"reminders":0}` with no new charges, violations or notifications. V-103 shows Delinquent (computed) with Send Notice; notice logged `NOTICE_SENT` |
| M3-7 | Pass | `v_overdue` for V-104: Nov penalty ₱450.00 and Dec base rent ₱15,000.00; `days_late` equals today minus the due date |

Extra checks: vendor My Ledger shows only their own statement with "Σ Charges ₱45,900.00 − Σ Payments ₱30,450.00 = ₱15,450.00" and gets 403 on staff ledgers; payment recorded with toast "₱15,000.00 credited to Kusina Express (V-205). New balance …" and `PAYMENT_RECORDED`; Property Manager sees the read-only banner, no write buttons, 403 on the payment API and the Payments page; CSV export for ledger (Finance, PM) and payments (Finance only), 403 for vendors.


## M4. Applications and verification

Run: `npx playwright test --trace off` (56 e2e tests across M0–M4 pass together; each suite from M3 on resets the database before it starts). 22 unit tests pass; typecheck clean.

| ID | Result | Note |
|---|---|---|
| M4-1 | Pass | /apply shows "1. Create your account" and the stepper items Account, Owner and business, Documents, Review; no OTP, SMS or email code field, and no "No codes to enter" box (removed by team decision 2026-12-11) |
| M4-2 | Pass | Mobile "0917 55" shows "Use an 11-digit number starting with 09, e.g. 0917 555 0143."; clicking Continue stays on step 1 and shows every message ("Email is required.", "Password is required."); no items-left counter (removed 2026-12-11) |
| M4-3 | Pass | TIN 100-200-304-000 shows the "already registered to a vendor account" message |
| M4-4 | Pass | "John's Coffee" shows the "business name is already registered" message |
| M4-5 | Pass | TIN 552-552-552-000 shows the generic message on TIN, ID number and registration number; cannot continue; "banned" not on the page or in the check response |
| M4-6 | Pass | Carmen D. Rivera / Tinago Lutong Bahay / 301-554-118-000: "Valid TIN · not registered yet", "Name available", Continue enabled |
| M4-7 | Pass | Preferred unit list holds only 106, 201, 202 |
| M4-8 | Pass | 7.2 MB file and .heic file each show their own error and Retry; the other documents keep "Uploaded" |
| M4-9 | Pass | Direct POST /api/apply with the banned TIN returns 422 with the generic message; no user or application saved; `APPLICATION_BLOCKED` logged |
| M4-10 | Pass | Queue registry column shows "New · no match", "Banned · matches V-066 (TIN, ID)", "Possible duplicate · same name and birthdate as V-097", "Registered · now V-110", "Not registered · rejected" |
| M4-11 | Pass | APP-2026-0144 sent back; ana@bicolpili.demo sees the reason and Re-upload; after re-upload and resubmit the application is back in Needs action |
| M4-12 | Pass | Full submit and verify of Carmen's application creates V-1081 (Registered); her TIN then gives the M4-3 message |

Extra checks: full submit flow (reference issued, logged in, In review); reject with a reason and note, then the applicant starts a new application from the same login; applicant gets 403 on the queue, the review page and the review API; a file link with a bad signature returns 403; screens checked visually against HF-Applications and HF-Application-Review. Not covered by a test: the staff walk-in submit and link expiry after 5 minutes.

## M5. Permits

Run: `npx playwright test --trace off` (67 e2e tests across M0–M5 at the time pass together; each suite from M3 on resets the database before it starts). 22 unit tests pass; typecheck clean.

| ID | Result | Note |
|---|---|---|
| M5-1 | Pass | V-104 sees "We only accept a permit issued to your verified business and owner" naming John's Coffee and Juan Dela Cruz; Permit type options New business permit, Renewal, Amended permit (…), Special or temporary permit (…); Special adds "Permit start date" |
| M5-2 | Pass | Owner "Maria Cruz": "This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner." and "Please fix 1 item / Your permit wasn't submitted."; a direct API call returns 422 with the same message; no permit saved |
| M5-3 | Pass | Expiration today: "This permit is already expired. Upload a current permit."; also the screen's file messages for a .docx and an 8.4 MB file |
| M5-4 | Pass | 10 uploads succeed, the 11th returns 429 "You've used all 10 uploads this hour. Try again at …"; 10 `permit_upload` counter rows in the hour; `PERMIT_UPLOAD_BLOCKED` logged; page shows "0 of 10 uploads left this hour" |
| M5-5 | Pass | V-108 uploads (Pending Review, "Permit received", compliance "New permit submitted"); staff reject with "Permit is not issued to this business or owner" (a 6-character note gets "Reason must be at least 10 characters"); V-108 sees Rejected with "Reason: Permit is not issued to this business or owner. …" and can upload again |
| M5-6 | Pass | Third rejection in a row: `in_person_check_at` set, toast "In-person check needed", `VENDOR_IN_PERSON_CHECK` logged, compliance notified |
| M5-7 | Pass | V-108's NC-BP-DEMO-0108 is in Flagged – Expired. V-101's permit (exp Dec 31, 2026) gets "Permit expiring" at 30, 7 and 1 days, once each over repeated runs. Expiry check as of Jan 1, 2027 sets it Expired, sends "Permit expired" and the "Nightly check complete. N permits flagged as expired." summary; a second run changes nothing |
| M5-8 | Pass | 80 vendors V-1001 to V-1080; 20 per permit type |

Extra checks: approve V-104 with all 8 checklist items (number typed in lower case still matches), status Approved, vendor sees "Permit approved"; a second decision returns 409; a differing typed number is highlighted and item 6 stays disabled; Mark for city verification keeps the permit in Pending Review with the checklist saved; signed permit file link opens the PDF and a tampered one returns 403; vendors get 403 on the review page, decisions and files; Property Manager reads only (no Approve, 403 on the API); Leasing Officer gets 403; staff can't upload as a vendor. Screens checked visually against Permit-Upload and Compliance-Review.

## M6. Reservations and proof of payment

Run: `npx playwright test --trace off` from a fresh database (76 e2e tests across M0–M6 pass together). 22 unit tests pass; typecheck clean.

| ID | Result | Evidence |
|---|---|---|
| M6-1 | Pass | mila sees the Unit 107 card "Proof under review · hold paused"; OR-RS-1209 is Rejected with "Amount doesn't match the receipt" and "The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00." |
| M6-2 | Pass | "Choose what this payment is for.", "Amount is required.", "The payment date can't be in the future.", "Use 4 to 30 letters, numbers or dashes.", "Attach a photo or scan of your receipt."; Submit disabled with "5 items left to fix" |
| M6-3 | Pass | OR-RS-1210 again: "You already submitted this reference. Use the number on your new receipt."; the API returns 422 with the same message (case-insensitive) |
| M6-4 | Pass | OR-2026-0915 shows "Already recorded on Sep 15" and "Can't accept"; Accept disabled and the API returns 409; the reject dialog preselects "Reference already used"; toast "Kusina Express was told: Reference already used." |
| M6-5 | Pass | Accept posts payment OR-RS-1210 for ₱10,000.00; toast "Sari-Sari Express: ₱10,000.00 posted to the ledger as OR-RS-1210."; reservation Confirmed; Unit 107 stays Reserved; leasing notified "Reservation confirmed". Then Assign Vendor on 107 offers only V-111 and the lease closes the reservation |
| M6-6 | Pass | Leasing reserves Unit 106 for V-112 from Unit Detail; with the deadline past, the holds job sets it Lapsed, 106 back to Available, rey and leasing notified "Reservation released", `RESERVATION_LAPSED` logged. Reservation 1 (proof in review, deadline also moved past) is untouched |
| M6-7 | Pass | rey submits a proof through the form (hold paused); with the deadline past, finance rejects ("Choose a reason." first) and the hold becomes Holding with 24 hours left; `RESERVATION_HOLD_RESUMED` logged; rey's card shows the countdown again |

Extra checks: vendors get 403 on proof decisions, reservations and the finance page; Compliance gets 403 on proof decisions; the finance detail opens an uploaded receipt through a 5-minute signed link. Screens checked visually against Payments-Proofs (AR) and Proofs-Reservations (AS).

## M7. Violations and standing

Run: `npx playwright test --trace off` from a fresh database (91 e2e tests across M0–M7 pass together). 22 unit tests pass; typecheck clean.

| ID | Result | Evidence |
|---|---|---|
| M7-1 | Pass | As Property Manager, John's Coffee (V-104) shows "3 of 4" and "Suspension recommended" with a Suspend vendor button |
| M7-2 | Pass | A 5-character description shows "Describe what happened in at least 10 characters."; no violation saved |
| M7-3 | Pass | Suspended with a reason; juan sees the suspended banner and opens My Ledger and Permit Compliance (200); a contact change returns 403; Front Desk shows "Access: suspended" |
| M7-4 | Pass | Admin records a 4th violation, then Terminate and ban (disabled until TERMINATE is typed exactly). Lease Terminated, Unit 104 Available, user Banned, ban row with all 7 identity fields, no live sessions, juan's open session is sent to login |
| M7-5 | Pass | The registry check reports blocked and the submit returns 422 "We can't accept this online. Please visit the property office with your valid ID."; "banned" appears nowhere |
| M7-6 | Pass | bea's My Standing shows Boutique 7, "1 of 4", the expired-permit violation Under dispute |
| M7-7 | Pass | PM removes it with a reason; status Removed and still listed; bea notified "Violation removed" |
| M7-8 | Pass | The Nov 11 late payment shows "dispute window closed" and no Dispute button |
| M7-9 | Pass | A 2nd violation for V-205 sends lito to My Standing from every page; the API answers "Acknowledge first"; I acknowledge stores the time and logs `FINAL_WARNING_ACKNOWLEDGED` |
| M7-10 | Pass | System Health lists 8 counters; Access denied's Log entries opens its audit rows |
| M7-11 | Pass | The Final warning dialog lists both violations with "can be disputed for 7 more days" or "dispute window closed"; no Dispute buttons until acknowledged |
| M7-12 | Pass | Info banner "Final warning acknowledged …" explaining the Dispute button and the 7 days; standing tile "Acknowledged …" |
| M7-13 | Pass | 5 characters: "Write at least 10 characters."; photo.heic: "photo.heic can't be used. Attach a PDF, PNG or JPEG."; no dispute saved |
| M7-14 | Pass | Toast "Dispute sent"; Under dispute; count back to 1 of 4; My dispute shows the 3 steps, "decision due by", Waiting, the text and trap-photo.png |
| M7-15 | Pass | PM upholds; lito notified "Violation upheld"; My dispute shows Upheld with the reason; no Dispute button; no second acknowledgment asked |

Extra checks: vendors get 403 on the violations page, suspend and dispute decisions; Compliance gets 403 on suspend; the Property Manager gets 403 on terminate and settings. Screens checked visually: Violations (AK), My Standing (AL), System Health (AM), Settings (AN), Front Desk (AG).

## M8. Vendor portal and notifications

Run: `npx playwright test --trace off` from a fresh database (97 e2e tests across M0–M8 pass together). 22 unit tests pass; typecheck clean.

| ID | Result | Evidence |
|---|---|---|
| M8-1 | Pass | juan's dashboard: "Welcome back, John's Coffee (Unit 104)", balance ₱15,450.00, Delinquent account warning, permit Pending Review, standing card "My standing: Final warning · 3 of 4 violations" linking to /portal/standing; the word "recommend" appears nowhere |
| M8-2 | Pass | At 390 × 844: "Hi, John's Coffee", Account delinquent alert, phone cards, Upload permit; sidebar hidden; bottom bar Home, Ledger, Permits, Log out (each ≥ 44 px tall); Open menu drawer works; no sideways scroll |
| M8-3 | Pass | Measured one by one: violation 1 (Warning), violation 2 (Final warning), dispute filed, dispute decided, suspended, permit approved, suspension lifted, permit rejected, proof accepted, proof rejected, unit reserved, reservation lapsed. Each gives the vendor exactly 1 notification and writes 1 audit row (the hold job adds its JOB_HOLDS run summary) |

Extra checks: the dashboard shows only the session vendor's data; opening another vendor's notification returns 403; vendors get 403 on /admin/notifications; vendor tabs All, Unread, Payments, Permits filter and Mark all as read empties Unread ("You're all caught up", `NOTIFICATIONS_READ` logged); staff tabs All, Unread, Permits, Payments, Security, and an item opens its record. Screens checked visually: Vendor Portal (desktop), Vendor Portal at 390 px, My Ledger at 390 px, Staff Notifications.

## M9. Admin modules and dashboards (lean)

Run: `npx playwright test --trace off` from a fresh database (103 e2e tests across M0–M9 pass together). 22 unit tests pass; typecheck clean.

| Check | Result | Notes |
|---|---|---|
| M9-1 | Pass | Tenants & Vendors shows Registered/Banned badges, "Banned <date> · <fields> blocked" on banned rows; the Banned filter shows only banned accounts |
| M9-2 | Pass | V-104 profile: "Standing and registry" with "3 of 4 active violations in 12 months", Suspension recommended, Registered |
| M9-3 | Pass | Creating a user with a deactivated staff email is blocked with the exact message and audited USER_CREATE_BLOCKED |
| M9-4 | Pass | Grace days 5 → 6 saved after password confirmation; SETTINGS_UPDATED audit has before 5 and after 6; the overdue job runs with the new value without a restart |
| Dashboards | Pass | Admin, PM, Leasing, Finance and Compliance dashboards show their KPI tiles |
| Reports | Pass | Five tabs render; CSV export downloads and is logged REPORT_EXPORTED |

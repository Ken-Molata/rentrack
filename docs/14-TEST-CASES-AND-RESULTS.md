# RentTrack: Test Scenarios, Test Cases and Results

**Course:** AI-Driven Software Engineering, BSCS-4A, Naga College Foundation
**Application tested:** RentTrack (local production build and live site https://renttrack-qqmq.onrender.com)
**Date of final test run:** December 15, 2026
**Testers:** John Kent Molata and Joshua Pielago

## 1. Introduction

This document lists the test scenarios and test cases used to check RentTrack, with the expected result, the actual result and the Pass or Fail status of each case. It covers the core features with valid and invalid inputs, access control, responsiveness on different screen sizes, and the live deployment. The evidence for every result is listed with each group of test cases.

## 2. Test Environment

| Item | Details |
|---|---|
| Application build | Next.js production build (`npm run build`), started with `npm run serve` |
| Database | PostgreSQL 16, reset to the synthetic demo data before each run (`npm run db:reset`) |
| Browser | Chromium (Playwright) |
| Screen sizes | Phone 390 x 844, tablet 820 x 1180, desktop 1440 x 900 |
| Test tools | Vitest (unit tests), Playwright (end to end, responsive and live tests) |
| Live site | https://renttrack-qqmq.onrender.com (Render and Neon) |
| Test data | Demo accounts from the seed, password Demo@2026! (all data is synthetic) |

## 3. Test Approach

1. **Functional testing.** Each acceptance test from the project's acceptance test list is a test case. Valid cases use correct data and must succeed. Invalid cases use wrong, missing or forbidden data and must be refused with the exact message from the design.
2. **Security and access testing.** Cases check that each role reaches only its own pages, that vendors cannot open other vendors' records (HTTP 403), and that blocked accounts cannot log in.
3. **Responsive testing.** Every main page is opened on a phone, a tablet and a desktop screen size and checked for errors and sideways scrolling.
4. **Live testing.** Read-only checks run against the deployed site.
5. **Automation.** Every case is run by an automated test, so the result can be repeated. The team also has a manual Functional Test Plan for hands-on checking.

## 4. Test Scenarios

| Scenario ID | Scenario | Description | Test cases |
|---|---|---|---|
| TS-01 | Foundation | The database loads correctly, balances are right, and time labels and money are shown correctly. | M0-1 to M0-5 (5 cases) |
| TS-02 | Authentication and access | Users log in, wrong or blocked logins are refused, and each role sees only its own pages and records. | M1-1 to M1-11 (11 cases) |
| TS-03 | Units and leases | Staff manage units and leases without double booking or invalid dates. | M2-1 to M2-4 (4 cases) |
| TS-04 | Ledger and billing | Charges and payments are recorded, the ledger cannot be edited, and overdue amounts are computed. | M3-1 to M3-7 (7 cases) |
| TS-05 | Applications and verification | Applicants apply online, duplicates and banned matches are caught, and compliance staff verify or send back. | M4-1 to M4-12 (12 cases) |
| TS-06 | Permits | Vendors submit permits, staff accept only valid permits issued to the verified business, and reminders are sent. | M5-1 to M5-8 (8 cases) |
| TS-07 | Reservations and proof of payment | Vendors reserve units and upload proofs; finance staff accept or reject them; expired holds are released. | M6-1 to M6-7 (7 cases) |
| TS-08 | Violations and standing | Staff record violations, standing changes after repeated violations, and vendors may dispute. | M7-1 to M7-15 (15 cases) |
| TS-09 | Vendor portal and notifications | Vendors see only their own records and receive notifications. | M8-1 to M8-3 (3 cases) |
| TS-10 | Administration and dashboards | Administrators manage vendors, users and settings; dashboards and reports work. | M9-1 to M9-4 (4 cases) |
| TS-11 | Responsive layout | Every main page is usable on phone, tablet and desktop. | RS-01 to RS-34 (102 page views) |
| TS-12 | Live deployment | The deployed site works for public pages, staff, vendors and blocked users. | LIVE-1 to LIVE-5 (11 checks) |

## 5. Test Cases and Results

In the tables, *Type* says whether the case uses valid input (must succeed) or invalid input (must be refused). The actual result is what the automated test observed. All cases were run again together on December 15, 2026.

### 5.1 TS-01 Foundation

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M0-1 | Load seed/renttrack_demo_seed.sql into an empty database | Valid | No errors. 20 tables, 3 views. Row counts match 06-DATABASE.md. | tests/unit/m0-seed.test.ts loads the seed into an empty database: no errors, 20 tables, 3 views, every row count equals 06-DATABASE.md | Pass |
| M0-2 | Query each vendor's balance (charges minus payments) | Valid | V-104 ₱15,450.00 , V-103 ₱15,000.00 , V-108 ₱12,360.00 , V-205 ₱15,320.00 , V-066 ₱31,200.00 , all others ₱0.00 | Same file: V-104 ₱15,450.00, V-103 ₱15,000.00, V-108 ₱12,360.00, V-205 ₱15,320.00, V-066 ₱31,200.00, all others ₱0.00 | Pass |
| M0-3 | Render a past timestamp with the live-time helper at several offsets | Valid | "just now", "N min ago", "N h ago", "Yesterday", "N days ago", then a date after 7 days | tests/unit/m0-time.test.ts: just now, N min ago, N h ago, Yesterday, N days ago, date after 7 days; plus audit, days-late, deadline, waiting and header formats | Pass |
| M0-4 | Leave a screen with a "days late" label open across midnight (or fake the clock) | Valid | The label goes up by one without a page reload, within 30 seconds | tests/e2e/m0.spec.ts: browser clock set to 23:59:45 Manila, header goes from Thursday to Friday within 31 s without a reload. Unit test checks "5 days late" becomes "6 days late" across Manila midnight | Pass |
| M0-5 | Money formatting | Valid | ₱15,450.00 style everywhere | Unit test of peso(): ₱15,450.00 style | Pass |

**Evidence:** automated test file tests/unit/m0-seed.test.ts, tests/unit/m0-time.test.ts, tests/e2e/m0.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.2 TS-02 Authentication and access

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M1-1 | Log in with each staff account from the demo accounts list | Valid | Lands on its page: admin /admin, pm /pm, finance /finance, compliance /compliance, leasing /leasing. Toast "Logged in. Welcome back, [name]." | All five staff accounts land on /admin, /pm, /finance, /compliance, /leasing with "Logged in , Welcome back, [name]." | Pass |
| M1-2 | Log in as juan@johnscoffee.demo | Valid | Lands on /portal | juan@johnscoffee.demo lands on /portal | Pass |
| M1-3 | Submit the login form empty | Invalid | "Email is required." and "Password is required." under the fields; no request sent | Both messages under the fields; no request sent | Pass |
| M1-4 | Wrong password once | Invalid | "Invalid email or password" plus attempts left; password field cleared; failed attempt counted in system_counters and logged | "Invalid email or password" + "4 attempts remaining before a 15-minute lockout."; password cleared; failed_login counter and LOGIN_FAILED audit row written | Pass |
| M1-5 | Wrong password 5 times within 15 minutes | Invalid | HTTP 429, "Too many login attempts" with a countdown; Log in disabled; System Administrator notified | Fifth failure returns 429, "Too many login attempts" with a countdown, Log in button disabled with a locked message; correct password also refused while locked; "Account locked" notification to the System Administrator | Pass |
| M1-6 | Log in as owner@oldkiosk.demo or dante@luckymobile-old.demo (banned) | Invalid | HTTP 403, "This account is no longer active. Contact the property office." No reason shown. Attempt logged | Both banned accounts: 403, "This account is no longer active. Contact the property office.", no reason shown, attempt logged | Pass |
| M1-7 | Log in as mark@quickbites.demo (deactivated) | Invalid | HTTP 403, "Account deactivated. Contact the property office to restore access." | 403, "Account deactivated. Contact the property office to restore access." | Pass |
| M1-8 | As a vendor, request another vendor's ledger by URL or API | Invalid | HTTP 403; access-denied counter goes up | Vendor gets 403 on /api/vendors/V-103/ledger and on /admin/ledger; own ledger API works (balance 15450.00); access-denied counter +2 | Pass |
| M1-9 | As Property Manager open the ledger | Valid | Banner "Read-only view. Your role can view ledgers but not edit them." and no action buttons | Banner "Read-only view , Your role can view ledgers but not edit them."; no action buttons. The ledger body itself is M3 | Pass |
| M1-10 | Stay idle 15 minutes | Invalid | Session ends; after logging in again the user returns to the page they were on | "Still there?" after 13 minutes idle, logged out at 15 with "Session expired"; logging in returns to /admin/leases. Server-side idle expiry also checked | Pass |
| M1-11 | Forgot password for a banned email | Invalid | Same general message as for any email; no link is created | Same message for banned, unknown and active emails; a reset token is created only for the active account | Pass |

**Evidence:** automated test file tests/e2e/m1.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.3 TS-03 Units and leases

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M2-1 | Open /units without logging in (on 2026-12-10) | Valid | 10 units. 106, 201, 202 Available; 107 Reserved; 101 and 108 "Available soon" (leases end 2026-12-31 and 2027-01-31, within 60 days); the rest Occupied. No tenant names or balances shown. | /units without login: 106, 201, 202 Available; 107 Reserved; 101 and 108 Available soon (101 "From Jan 1, 2027"); 102 to 105 Occupied. No tenant names, vendor IDs, balances or permit words on the page or in its data | Pass |
| M2-2 | Assign a vendor to an occupied unit | Invalid | Blocked; assignment-conflict counter goes up; unit listed as contested | A second officer assigns Unit 106 while the first has the modal open: "Unit already occupied , Unit 106 was assigned to another vendor just now. Refresh and pick another unit."; assignment_conflict +1 with subject "Unit 106"; ASSIGNMENT_CONFLICT logged; one lease only. Overlap on 108 names the lease end (Jan 31, 2027) | Pass |
| M2-3 | Try to assign banned V-066 | Invalid | Not in the vendor list; a direct request is blocked on the server | V-066 and V-090 not in the vendor list; direct POST returns 422 without the word "banned"; no lease; UNIT_ASSIGN_REFUSED logged | Pass |
| M2-4 | End V-108's assignment | Valid | Confirmation dialog first; lease ends; unit becomes Available; balance stays on the ledger; logged | End Assignment opens "End assignment for Unit 108?" with "Balance ₱12,360.00 unpaid."; nothing changes until confirmed; past date refused; lease Ended (Non-payment), Unit 108 Available, charges unchanged, LEASE_ENDED logged with balance_left 12360 | Pass |

**Evidence:** automated test file tests/e2e/m2.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.4 TS-04 Ledger and billing

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M3-1 | Generate invoices for a period twice | Invalid | Second run posts nothing new (idempotent) | Generate Invoices for January 2027: review lists 5 eligible vendors (₱68,000.00 on the fresh seed; V-101 left out, its lease ends Dec 31), toast "5 invoices posted / ₱68,000.00 added to vendor ledgers. Vendors were notified.", one "Rent charge posted" notice each. Second run: "0 invoices , ₱0.00 total", Continue disabled; a direct API call posts 0 | Pass |
| M3-2 | Add the same charge type twice for one vendor and period | Invalid | Second one blocked | Utilities for V-104 Dec 2026 posts once; the second is refused on the form with "Utilities for December 2026 is already posted for this vendor."; base rent via API returns 409 with the same pattern | Pass |
| M3-3 | Record a payment with a future date | Invalid | Blocked: date cannot be in the future | Payment dated 2099-01-01: "Please fix 1 field" and "Payment date can't be in the future."; API returns 400; nothing stored | Pass |
| M3-4 | Record a payment with reference OR-2026-1120 (already used) | Invalid | "Duplicate payment blocked. Reference OR-2026-1120 was already recorded." (format from workflow section 4.4); duplicate-payment counter goes up; Finance Officer alerted | OR-2026-1120 again: "Duplicate payment blocked. Reference OR-2026-1120 was already recorded."; duplicate_payment +1; Finance notified "Duplicate payment blocked"; DUPLICATE_PAYMENT_BLOCKED logged; still one payment with that reference | Pass |
| M3-5 | Try to edit or delete a payment | Invalid | No edit or delete exists; only a reversal adjustment with a required reason | No Edit or Delete anywhere; PUT and DELETE on /api/payments return 405. Reversal without a reason shows "A reason is required."; with a reason it posts ADJ-0008 linked to OR-2026-1211, the payment row unchanged, audit before/after balance | Pass |
| M3-6 | Run the overdue job once (date 2026-12-11 or later, or shifted equivalent) | Valid | V-103 gets a 3% penalty of ₱450.00 for December, status Delinquent, and one late-payment violation. Running the job again the same day adds nothing. | Overdue job: V-103 gets a ₱450.00 penalty for 2026-12 and one late-payment violation; second run {"penalties":0,"violations":0,"reminders":0} with no new charges, violations or notifications. V-103 shows Delinquent (computed) with Send Notice; notice logged NOTICE_SENT | Pass |
| M3-7 | v_overdue for V-104 | Valid | Two rows: November penalty ₱450.00 unpaid and December rent ₱15,000.00 unpaid, each with live days_late | v_overdue for V-104: Nov penalty ₱450.00 and Dec base rent ₱15,000.00; days_late equals today minus the due date | Pass |

**Evidence:** automated test file tests/e2e/m3.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.5 TS-05 Applications and verification

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M4-1 | Open /apply | Valid | 4 steps: "1. Create your account", "2. Owner, business and unit", "3. Upload your documents", "4. Review and submit". No OTP, SMS or email code anywhere. (The "No codes to enter" box was removed by team decision 2026-12-11.) | /apply shows "1. Create your account" and the stepper items Account, Owner and business, Documents, Review; no OTP, SMS or email code field, and no "No codes to enter" box (removed by team decision 2026-12-11) | Pass |
| M4-2 | Type an invalid mobile number | Invalid | "Use an 11-digit number starting with 09, e.g. 0917 555 0143." Clicking Continue stays on the step and shows every message (counter removed by team decision 2026-12-11) | Mobile "0917 55" shows "Use an 11-digit number starting with 09, e.g. 0917 555 0143."; clicking Continue stays on step 1 and shows every message ("Email is required.", "Password is required."); no items-left counter (removed 2026-12-11) | Pass |
| M4-3 | Step 2, TIN 100-200-304-000 | Invalid | "This TIN is already registered to a vendor account. Log in instead, or visit the property office if you think this is a mistake." | TIN 100-200-304-000 shows the "already registered to a vendor account" message | Pass |
| M4-4 | Step 2, business name "John's Coffee" | Invalid | "A vendor with this business name is already registered. If it's yours, log in. If not, use the exact name on your registration certificate, including any branch name." | "John's Coffee" shows the "business name is already registered" message | Pass |
| M4-5 | Step 2, TIN 552-552-552-000 (banned V-066) | Invalid | "We can't accept this online. Please visit the property office with your valid ID." on TIN, ID number and registration number; cannot continue; the word "banned" appears nowhere | TIN 552-552-552-000 shows the generic message on TIN, ID number and registration number; cannot continue; "banned" not on the page or in the check response | Pass |
| M4-6 | Step 2 with fresh values (Carmen D. Rivera, Tinago Lutong Bahay, TIN 301-554-118-000) | Valid | Fields show "Valid TIN , not registered yet" and "Name available"; Continue enabled | Carmen D. Rivera / Tinago Lutong Bahay / 301-554-118-000: "Valid TIN , not registered yet", "Name available", Continue enabled | Pass |
| M4-7 | Preferred unit list | Valid | Only units 106, 201, 202 (Available). Unit 107 is not listed (Reserved). | Preferred unit list holds only 106, 201, 202 | Pass |
| M4-8 | Upload a 7.2 MB file and a .heic file | Invalid | Each document shows its own error and a retry; other documents keep their success state | 7.2 MB file and .heic file each show their own error and Retry; the other documents keep "Uploaded" | Pass |
| M4-9 | Submit the same application again on the server with a banned TIN, skipping the browser | Invalid | Server blocks it with the same generic message | Direct POST /api/apply with the banned TIN returns 422 with the generic message; no user or application saved; APPLICATION_BLOCKED logged | Pass |
| M4-10 | Compliance opens the Applications queue | Valid | Registry check column shows "New , no match", "Banned , matches V-066 (TIN, ID)", "Possible duplicate , same name and birthdate as V-097", "Registered , now V-110", "Not registered , rejected" for the seeded applications | Queue registry column shows "New , no match", "Banned , matches V-066 (TIN, ID)", "Possible duplicate , same name and birthdate as V-097", "Registered , now V-110", "Not registered , rejected" | Pass |
| M4-11 | Send back APP-2026-0144 with a preset reason | Valid | Applicant (ana@bicolpili.demo) sees the document marked with the reason and a Re-upload button; after re-upload and resubmit, the queue shows it again | APP-2026-0144 sent back; ana@bicolpili.demo sees the reason and Re-upload; after re-upload and resubmit the application is back in Needs action | Pass |
| M4-12 | Verify an application | Valid | Vendor record created with label Registered; its TIN, ID number and registration number now count as registered for M4-3 style checks | Full submit and verify of Carmen's application creates V-1081 (Registered); her TIN then gives the M4-3 message | Pass |

**Evidence:** automated test file tests/e2e/m4.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.6 TS-06 Permits

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M5-1 | As V-104 open the permit upload | Valid | Note "We only accept a permit issued to your verified business and owner"; Permit type select with New, Renewal, Amended, Special or temporary | V-104 sees "We only accept a permit issued to your verified business and owner" naming John's Coffee and Juan Dela Cruz; Permit type options New business permit, Renewal, Amended permit (…), Special or temporary permit (…); Special adds "Permit start date" | Pass |
| M5-2 | Owner name "Maria Cruz" | Invalid | "This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner." and no submit | Owner "Maria Cruz": "This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner." and "Please fix 1 item / Your permit wasn't submitted."; a direct API call returns 422 with the same message; no permit saved | Pass |
| M5-3 | Expiration date today or earlier | Invalid | "This permit is already expired. Upload a current permit." | Expiration today: "This permit is already expired. Upload a current permit."; also the screen's file messages for a .docx and an 8.4 MB file | Pass |
| M5-4 | Upload 11 times in one hour | Invalid | 11th blocked; upload counter at threshold | 10 uploads succeed, the 11th returns 429 "You've used all 10 uploads this hour. Try again at …"; 10 permit_upload counter rows in the hour; PERMIT_UPLOAD_BLOCKED logged; page shows "0 of 10 uploads left this hour" | Pass |
| M5-5 | Staff reject with "Permit is not issued to this business or owner" | Valid | Vendor sees Rejected with that reason and can upload again | V-108 uploads (Pending Review, "Permit received", compliance "New permit submitted"); staff reject with "Permit is not issued to this business or owner" (a 6-character note gets "Reason must be at least 10 characters"); V-108 sees Rejected with "Reason: Permit is not issued to this business or owner. …" and can upload again | Pass |
| M5-6 | Third rejected permit in a row for one vendor | Invalid | Vendor flagged for an in-person check | Third rejection in a row: in_person_check_at set, toast "In-person check needed", VENDOR_IN_PERSON_CHECK logged, compliance notified | Pass |
| M5-7 | Permit expiry job | Valid | V-108's permit shows Expired; reminders at 30, 7 and 1 days before expiry are created once each | V-108's NC-BP-DEMO-0108 is in Flagged to Expired. V-101's permit (exp Dec 31, 2026) gets "Permit expiring" at 30, 7 and 1 days, once each over repeated runs. Expiry check as of Jan 1, 2027 sets it Expired, sends "Permit expired" and the "Nightly check complete. N permits flagged as expired." summary; a second run changes nothing | Pass |
| M5-8 | Seeded permit vendors | Valid | 80 vendors V-1001 to V-1080, 20 per permit type | 80 vendors V-1001 to V-1080; 20 per permit type | Pass |

**Evidence:** automated test file tests/e2e/m5.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.7 TS-07 Reservations and proof of payment

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M6-1 | Log in as mila@sarisariexpress.demo, open Payments | Valid | Unit 107 hold shows "Proof under review , hold paused"; one rejected proof with reason "Amount doesn't match the receipt" and note "The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00." | mila sees the Unit 107 card "Proof under review , hold paused"; OR-RS-1209 is Rejected with "Amount doesn't match the receipt" and "The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00." | Pass |
| M6-2 | Proof form validation | Invalid | Each field shows its own message ("Choose what this payment is for.", "Amount is required.", "The payment date can't be in the future.", "Use 4 to 30 letters, numbers or dashes.", "Attach a photo or scan of your receipt."); Submit disabled with "N items left to fix" | "Choose what this payment is for.", "Amount is required.", "The payment date can't be in the future.", "Use 4 to 30 letters, numbers or dashes.", "Attach a photo or scan of your receipt."; Submit disabled with "5 items left to fix" | Pass |
| M6-3 | Reuse reference OR-RS-1210 as the same vendor | Invalid | "You already submitted this reference. Use the number on your new receipt." | OR-RS-1210 again: "You already submitted this reference. Use the number on your new receipt."; the API returns 422 with the same message (case-insensitive) | Pass |
| M6-4 | Finance opens Kusina Express's pending proof OR-2026-0915 | Valid | Flagged "Already recorded on Sep 15"; Accept disabled; reject with "Reference already used" | OR-2026-0915 shows "Already recorded on Sep 15" and "Can't accept"; Accept disabled and the API returns 409; the reject dialog preselects "Reference already used"; toast "Kusina Express was told: Reference already used." | Pass |
| M6-5 | Finance accepts Sari-Sari Express's ₱10,000.00 proof | Valid | Payment posted with reference OR-RS-1210; reservation Confirmed; unit stays Reserved; leasing staff notified | Accept posts payment OR-RS-1210 for ₱10,000.00; toast "Sari-Sari Express: ₱10,000.00 posted to the ledger as OR-RS-1210."; reservation Confirmed; Unit 107 stays Reserved; leasing notified "Reservation confirmed". Then Assign Vendor on 107 offers only V-111 and the lease closes the reservation | Pass |
| M6-6 | Hold release job with a Holding reservation past its deadline | Valid | Reservation Lapsed, unit back to Available, vendor and leasing notified, audit row written. A reservation in "proof in review" is never released. | Leasing reserves Unit 106 for V-112 from Unit Detail; with the deadline past, the holds job sets it Lapsed, 106 back to Available, rey and leasing notified "Reservation released", RESERVATION_LAPSED logged. Reservation 1 (proof in review, deadline also moved past) is untouched | Pass |
| M6-7 | Reject a proof after the hold deadline passed | Invalid | Vendor gets 24 hours from the rejection to submit a new proof | rey submits a proof through the form (hold paused); with the deadline past, finance rejects ("Choose a reason." first) and the hold becomes Holding with 24 hours left; RESERVATION_HOLD_RESUMED logged; rey's card shows the countdown again | Pass |

**Evidence:** automated test file tests/e2e/m6.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.8 TS-08 Violations and standing

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M7-1 | Violations page as Property Manager | Valid | John's Coffee (V-104) with 3 active violations, "Suspension recommended" | As Property Manager, John's Coffee (V-104) shows "3 of 4" and "Suspension recommended" with a Suspend vendor button | Pass |
| M7-2 | Record a violation with a 5-character description | Invalid | "Describe what happened in at least 10 characters." | A 5-character description shows "Describe what happened in at least 10 characters."; no violation saved | Pass |
| M7-3 | Suspend V-104 with a reason | Valid | Vendor status Suspended; vendor can still log in, view the ledger and upload a permit; everything else disabled; Front Desk shows "Access: suspended" | Suspended with a reason; juan sees the suspended banner and opens My Ledger and Permit Compliance (200); a contact change returns 403; Front Desk shows "Access: suspended" | Pass |
| M7-4 | Terminate as System Administrator | Valid | Must type TERMINATE and give a reason; lease ends; unit Available; login deactivated; ban record saved with ID number, TIN, registration number, owner name and birthdate, email and mobile; all sessions ended | Admin records a 4th violation, then Terminate and ban (disabled until TERMINATE is typed exactly). Lease Terminated, Unit 104 Available, user Banned, ban row with all 7 identity fields, no live sessions, juan's open session is sent to login | Pass |
| M7-5 | After M7-4, apply with that vendor's TIN | Invalid | Blocked with the generic message (M4-5) | The registry check reports blocked and the submit returns 422 "We can't accept this online. Please visit the property office with your valid ID."; "banned" appears nowhere | Pass |
| M7-6 | Log in as bea@boutique7.demo | Valid | Standing page shows Boutique 7; the expired-permit violation is "Under dispute" and does not count | bea's My Standing shows Boutique 7, "1 of 4", the expired-permit violation Under dispute | Pass |
| M7-7 | Property Manager removes the disputed violation | Valid | Kept in history as Removed; never counts; vendor notified | PM removes it with a reason; status Removed and still listed; bea notified "Violation removed" | Pass |
| M7-8 | Dispute after 7 days | Invalid | Dispute button gone; label "dispute window closed" | The Nov 11 late payment shows "dispute window closed" and no Dispute button | Pass |
| M7-9 | Vendor with 2 active violations logs in | Valid | Must click "I acknowledge" before using the portal; acknowledgment time logged | A 2nd violation for V-205 sends lito to My Standing from every page; the API answers "Acknowledge first"; I acknowledge stores the time and logs FINAL_WARNING_ACKNOWLEDGED | Pass |
| M7-10 | System Health | Valid | Counters for each type in workflow section 10.9 with today's totals linking to audit rows | System Health lists 8 counters; Access denied's Log entries opens its audit rows | Pass |
| M7-11 | Vendor with a final warning opens My Standing | Valid | Final warning dialog lists each violation with how many days it can still be disputed; no Dispute buttons until I acknowledge is clicked | The Final warning dialog lists both violations with "can be disputed for 7 more days" or "dispute window closed"; no Dispute buttons until acknowledged | Pass |
| M7-12 | After acknowledging | Valid | Info banner explains where the Dispute button is and the 7-day limit; standing tile shows "Acknowledged" with the time | Info banner "Final warning acknowledged …" explaining the Dispute button and the 7 days; standing tile "Acknowledged …" | Pass |
| M7-13 | Send a dispute with 5 characters, or with a .heic file | Invalid | "Write at least 10 characters." or the file error; nothing sent | 5 characters: "Write at least 10 characters."; photo.heic: "photo.heic can't be used. Attach a PDF, PNG or JPEG."; no dispute saved | Pass |
| M7-14 | Send a valid dispute | Valid | Toast "Dispute sent"; violation shows "Under dispute" and stops counting; View my dispute shows Dispute sent, Property Manager reviews (decision due 7 days later), Decision: Waiting; the vendor's text and proof file name | Toast "Dispute sent"; Under dispute; count back to 1 of 4; My dispute shows the 3 steps, "decision due by", Waiting, the text and trap-photo.png | Pass |
| M7-15 | Property Manager decides | Valid | Vendor is notified; View my dispute shows Removed or Upheld with the Property Manager's reason; no second Dispute button for that violation | PM upholds; lito notified "Violation upheld"; My dispute shows Upheld with the reason; no Dispute button; no second acknowledgment asked | Pass |

**Evidence:** automated test file tests/e2e/m7.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.9 TS-09 Vendor portal and notifications

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M8-1 | V-104 dashboard | Valid | Balance ₱15,450.00, standing card "My standing: Final warning , 3 of 4 violations" linking to My Standing; no internal recommendation shown | juan's dashboard: "Welcome back, John's Coffee (Unit 104)", balance ₱15,450.00, Delinquent account warning, permit Pending Review, standing card "My standing: Final warning , 3 of 4 violations" linking to /portal/standing; the word "recommend" appears nowhere | Pass |
| M8-2 | Vendor portal at 390 px wide | Valid | Layout matches ui/Vendor-Mobile.dc.html | At 390 × 844: "Hi, John's Coffee", Account delinquent alert, phone cards, Upload permit; sidebar hidden; bottom bar Home, Ledger, Permits, Log out (each ≥ 44 px tall); Open menu drawer works; no sideways scroll | Pass |
| M8-3 | Every status change in the status change design board | Valid | Creates exactly one notification for the vendor and one audit row | Measured one by one: violation 1 (Warning), violation 2 (Final warning), dispute filed, dispute decided, suspended, permit approved, suspension lifted, permit rejected, proof accepted, proof rejected, unit reserved, reservation lapsed. Each gives the vendor exactly 1 notification and writes 1 audit row (the hold job adds its JOB_HOLDS run summary) | Pass |

**Evidence:** automated test file tests/e2e/m8.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.10 TS-10 Administration and dashboards

| ID | Test case and test data | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M9-1 | Vendors list | Valid | Each record labelled "Registered" or "Banned"; banned rows show ban date and blocked details; status filter includes Banned | Tenants & Vendors shows Registered/Banned badges, "Banned <date> , <fields> blocked" on banned rows; the Banned filter shows only banned accounts | Pass |
| M9-2 | Vendor profile V-104 | Valid | "Standing and registry" panel with the 3 violations, Suspension recommended, Registered | V-104 profile: "Standing and registry" with "3 of 4 active violations in 12 months", Suspension recommended, Registered | Pass |
| M9-3 | Create a user with an email of a deactivated staff account | Invalid | Blocked; admin must reactivate the original | Creating a user with a deactivated staff email is blocked with the exact message and audited USER_CREATE_BLOCKED | Pass |
| M9-4 | Change a setting (for example grace days) | Valid | Saved, logged with old and new value, and used by the next job run without a restart | Grace days 5 to 6 saved after password confirmation; SETTINGS_UPDATED audit has before 5 and after 6; the overdue job runs with the new value without a restart | Pass |

**Evidence:** automated test file tests/e2e/m9.spec.ts; full output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.11 Additional test cases from revisions

These cases cover workflow steps and features added after the group's review of the live system. They are part of the same automated run.

| ID | Test case | Type | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| AT-01 | Property Manager edits vendor V-104 details (mobile number) with a reason; then tries a TIN already used by V-103 | Valid and invalid | Change saved with "Details updated" and audited; the used TIN is refused with "Already registered to V-103." | As expected | Pass |
| AT-02 | Compliance Officer edits open application APP-2026-0144; Compliance calls the vendor details API | Valid and invalid | Application change saved and audited; vendor details API returns HTTP 403 for Compliance | As expected | Pass |
| AT-03 | Administrator issues a password link on screen; vendor sets a new password; the old link is opened again | Valid and invalid | New password works; the used link no longer works | As expected | Pass |
| AT-04 | Administrator creates a new staff user | Valid | Setup link is shown on screen after Create user | As expected | Pass |
| AT-05 | Applicant completes and submits the full application | Valid | Reference number issued, applicant logged in, status In review | As expected | Pass |
| AT-06 | Compliance rejects an application with a reason; the applicant applies again with the same login | Valid | Rejection saved with reason; a new application is allowed | As expected | Pass |
| AT-07 | Other roles and other applicants try to open applications and their files | Invalid | Only Compliance and Admin can open them; applicants see only their own | As expected | Pass |
| AT-08 | Compliance opens an application that matches an existing vendor | Valid | The applicant's submitted details are shown beside the matched vendor record | As expected | Pass |
| AT-09 | Each staff role opens its dashboard | Valid | Every role sees its KPI tiles | As expected | Pass |
| AT-10 | Administrator opens Reports and exports a CSV | Valid | Five tabs render; the CSV downloads and the export is logged | As expected | Pass |

**Evidence:** tests/e2e/m4.spec.ts and tests/e2e/m9.spec.ts; output in docs/test-evidence/e2e-run-2026-12-15.txt.

### 5.12 TS-11 Responsive layout

Each page passes when it loads without a server error, without a script error, and without sideways scrolling.

| ID | Page | Signed in as | Phone | Tablet | Desktop |
|---|---|---|---|---|---|
| RS-01 | /units | public | Pass | Pass | Pass |
| RS-02 | /login | public | Pass | Pass | Pass |
| RS-03 | /apply | public | Pass | Pass | Pass |
| RS-04 | /forgot-password | public | Pass | Pass | Pass |
| RS-05 | /portal | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-06 | /portal/ledger | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-07 | /portal/payments | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-08 | /portal/compliance | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-09 | /portal/standing | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-10 | /portal/notifications | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-11 | /portal/profile | juan@johnscoffee.demo | Pass | Pass | Pass |
| RS-12 | /apply/status | ana@bicolpili.demo | Pass | Pass | Pass |
| RS-13 | /admin | admin@renttrack.demo | Pass | Pass | Pass |
| RS-14 | /admin/users | admin@renttrack.demo | Pass | Pass | Pass |
| RS-15 | /admin/settings | admin@renttrack.demo | Pass | Pass | Pass |
| RS-16 | /admin/health | admin@renttrack.demo | Pass | Pass | Pass |
| RS-17 | /admin/reports | admin@renttrack.demo | Pass | Pass | Pass |
| RS-18 | /pm | pm@renttrack.demo | Pass | Pass | Pass |
| RS-19 | /admin/vendors | pm@renttrack.demo | Pass | Pass | Pass |
| RS-20 | /admin/vendors/V-104 | pm@renttrack.demo | Pass | Pass | Pass |
| RS-21 | /admin/violations | pm@renttrack.demo | Pass | Pass | Pass |
| RS-22 | /leasing | leasing@renttrack.demo | Pass | Pass | Pass |
| RS-23 | /admin/spaces | leasing@renttrack.demo | Pass | Pass | Pass |
| RS-24 | /admin/leases | leasing@renttrack.demo | Pass | Pass | Pass |
| RS-25 | /finance | finance@renttrack.demo | Pass | Pass | Pass |
| RS-26 | /admin/billing | finance@renttrack.demo | Pass | Pass | Pass |
| RS-27 | /admin/payments | finance@renttrack.demo | Pass | Pass | Pass |
| RS-28 | /finance/proofs | finance@renttrack.demo | Pass | Pass | Pass |
| RS-29 | /admin/ledger | finance@renttrack.demo | Pass | Pass | Pass |
| RS-30 | /compliance | compliance@renttrack.demo | Pass | Pass | Pass |
| RS-31 | /compliance/applications | compliance@renttrack.demo | Pass | Pass | Pass |
| RS-32 | /compliance/applications/APP-2026-0142 | compliance@renttrack.demo | Pass | Pass | Pass |
| RS-33 | /admin/compliance | compliance@renttrack.demo | Pass | Pass | Pass |
| RS-34 | /frontdesk | frontdesk@renttrack.demo | Pass | Pass | Pass |

**Evidence:** tests/e2e/responsive.spec.ts; a screenshot of every page at every size in docs/test-evidence/responsive/ (102 files); results in docs/test-evidence/responsive-results.jsonl.

### 5.13 TS-12 Live deployment

| ID | Test case | Expected result | Actual result | Status |
|---|---|---|---|---|
| LIVE-1 | Public pages load | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | admin@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | pm@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | finance@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | compliance@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | leasing@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | frontdesk@renttrack.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-2 | juan@johnscoffee.demo logs in and lands on its home page | Page loads or access is handled as designed | As expected | Pass |
| LIVE-3 | Wrong password is refused with a message | Page loads or access is handled as designed | As expected | Pass |
| LIVE-4 | Banned account cannot log in | Page loads or access is handled as designed | As expected | Pass |
| LIVE-5 | Vendor is denied staff pages and other vendors' data | Page loads or access is handled as designed | As expected | Pass |

**Evidence:** tests/live/smoke.spec.ts; output in docs/test-evidence/live-smoke-2026-12-15.txt.

## 6. Summary of Results

| Scenario | Test cases | Passed | Failed |
|---|---|---|---|
| TS-01 Foundation | 5 | 5 | 0 |
| TS-02 Authentication and access | 11 | 11 | 0 |
| TS-03 Units and leases | 4 | 4 | 0 |
| TS-04 Ledger and billing | 7 | 7 | 0 |
| TS-05 Applications and verification | 12 | 12 | 0 |
| TS-06 Permits | 8 | 8 | 0 |
| TS-07 Reservations and proof of payment | 7 | 7 | 0 |
| TS-08 Violations and standing | 15 | 15 | 0 |
| TS-09 Vendor portal and notifications | 3 | 3 | 0 |
| TS-10 Administration and dashboards | 4 | 4 | 0 |
| Additional cases from revisions | 10 | 10 | 0 |
| TS-11 Responsive layout | 102 page views | 102 | 0 |
| TS-12 Live deployment | 11 | 11 | 0 |
| **Total** | **199** | **199** | **0** |

Of the 76 acceptance test cases, 43 use valid input and 33 use invalid input. In the complete automated run of December 15, 2026, 22 unit tests and 134 end to end tests passed with no failures.

## 7. Defects Found and Resolved

| No. | Found by | Problem | Fix | Retest |
|---|---|---|---|---|
| 1 | Responsive check, phone 390x844 | Admin and Finance dashboards scrolled sideways: the summary tiles were forced into one row of 3 to 5 columns, so large peso amounts (₱89,330.00) did not fit. | components/Dashboard.tsx and app/rt.css: tiles use 2 columns below 900px and 1 column below 480px; lists stack in 1 column. | Pass |
| 2 | Responsive check, phone 390x844 | Finance, Proofs & Reservations scrolled sideways by 146px: the list and the proof detail stayed side by side. | app/finance/proofs/FinanceProofs.tsx and app/rt.css: the two panels and the detail fields stack on screens up to 700px; tables scroll inside their card. | Pass |
| 3 | Responsive check, phone 390x844 | Toast messages (for example "Logged in") were 380px wide plus a 24px margin, wider than a phone. | app/rt.css: on screens up to 700px toasts span the screen with 12px margins. | Pass |
| 4 | Responsive check, phone, once | Permit Review Queue logged one React hydration warning (#418) in one of 4 runs. It did not happen again in 3 repeated runs. | Not changed: no cause could be reproduced. Listed as an open observation. | Pass on retest |
| 5 | Full suite (earlier run) | Reports CSV export test failed once with "too many requests" when the whole suite ran back to back. | Not changed: the cause was not pinned down. It passed in the three full runs after it, including the final one. | Pass on retest |

## 8. Tests Not Executed

1. **M11 two-sided check** (confirming the staff screen and the vendor screen for each of 19 events) was not run, because milestones M10 and M11 were left out of scope by team decision on December 11, 2026.
2. **Manual run of the Functional Test Plan** by the three testers is recorded separately in that document.

## 9. Conclusion

All executed test cases passed. The application accepts valid input, refuses invalid input with the designed messages, protects each role's records, and works on phone, tablet and desktop screens. The defects found during testing were fixed and retested, and the two that could not be reproduced are recorded as observations.

## 10. Sign-off

| Tester | Test scenarios reviewed | Signature | Date |
|---|---|---|---|
| John Kent Molata | | | |
| Joshua Pielago | | | |

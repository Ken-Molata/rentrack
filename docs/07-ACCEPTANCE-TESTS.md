# 07. Acceptance tests

Run these after each milestone, on a fresh load of the seed. Each test names the account, the steps and the
exact expected result. Text in quotes must match exactly. Every demo password is `Demo@2026!`.
Where a test depends on today's date, it assumes the seed was loaded as is on 2026-12-10, or shifted to today
with `tools/shift_seed_dates.py`.

Automate as many as possible (end-to-end tests for screens, unit tests for rules). Report results as a table:
test id, pass or fail, note.

## M0. Foundation

| ID | Check | Expected |
|---|---|---|
| M0-1 | Load `seed/renttrack_demo_seed.sql` into an empty database | No errors. 20 tables, 3 views. Row counts match `06-DATABASE.md`. |
| M0-2 | Query each vendor's balance (charges minus payments) | V-104 ₱15,450.00 · V-103 ₱15,000.00 · V-108 ₱12,360.00 · V-205 ₱15,320.00 · V-066 ₱31,200.00 · all others ₱0.00 |
| M0-3 | Render a past timestamp with the live-time helper at several offsets | "just now", "N min ago", "N h ago", "Yesterday", "N days ago", then a date after 7 days (`03` 9.6) |
| M0-4 | Leave a screen with a "days late" label open across midnight (or fake the clock) | The label goes up by one without a page reload, within 30 seconds |
| M0-5 | Money formatting | `₱15,450.00` style everywhere |

## M1. Authentication and access

| ID | Check | Expected |
|---|---|---|
| M1-1 | Log in with each staff account in `01` 4.4 | Lands on its page: admin /admin, pm /pm, finance /finance, compliance /compliance, leasing /leasing. Toast "Logged in. Welcome back, [name]." |
| M1-2 | Log in as juan@johnscoffee.demo | Lands on /portal |
| M1-3 | Submit the login form empty | "Email is required." and "Password is required." under the fields; no request sent |
| M1-4 | Wrong password once | "Invalid email or password" plus attempts left; password field cleared; failed attempt counted in `system_counters` and logged |
| M1-5 | Wrong password 5 times within 15 minutes | HTTP 429, "Too many login attempts" with a countdown; Log in disabled; System Administrator notified |
| M1-6 | Log in as owner@oldkiosk.demo or dante@luckymobile-old.demo (banned) | HTTP 403, "This account is no longer active. Contact the property office." No reason shown. Attempt logged |
| M1-7 | Log in as mark@quickbites.demo (deactivated) | HTTP 403, "Account deactivated. Contact the property office to restore access." |
| M1-8 | As a vendor, request another vendor's ledger by URL or API | HTTP 403; access-denied counter goes up |
| M1-9 | As Property Manager open the ledger | Banner "Read-only view. Your role can view ledgers but not edit them." and no action buttons |
| M1-10 | Stay idle 15 minutes | Session ends; after logging in again the user returns to the page they were on |
| M1-11 | Forgot password for a banned email | Same general message as for any email; no link is created (`03` 10.10 step 3) |

## M2. Units and leases

| ID | Check | Expected |
|---|---|---|
| M2-1 | Open /units without logging in (on 2026-12-10) | 10 units. 106, 201, 202 Available; 107 Reserved; 101 and 108 "Available soon" (leases end 2026-12-31 and 2027-01-31, within 60 days); the rest Occupied. No tenant names or balances shown. |
| M2-2 | Assign a vendor to an occupied unit | Blocked; assignment-conflict counter goes up; unit listed as contested |
| M2-3 | Try to assign banned V-066 | Not in the vendor list; a direct request is blocked on the server |
| M2-4 | End V-108's assignment | Confirmation dialog first; lease ends; unit becomes Available; balance stays on the ledger; logged |

## M3. Ledger and billing

| ID | Check | Expected |
|---|---|---|
| M3-1 | Generate invoices for a period twice | Second run posts nothing new (idempotent) |
| M3-2 | Add the same charge type twice for one vendor and period | Second one blocked |
| M3-3 | Record a payment with a future date | Blocked: date cannot be in the future |
| M3-4 | Record a payment with reference OR-2026-1120 (already used) | "Duplicate payment blocked. Reference OR-2026-1120 was already recorded." (format from `03` 4.4); duplicate-payment counter goes up; Finance Officer alerted |
| M3-5 | Try to edit or delete a payment | No edit or delete exists; only a reversal adjustment with a required reason |
| M3-6 | Run the overdue job once (date 2026-12-11 or later, or shifted equivalent) | V-103 gets a 3% penalty of ₱450.00 for December, status Delinquent, and one late-payment violation. Running the job again the same day adds nothing. |
| M3-7 | `v_overdue` for V-104 | Two rows: November penalty ₱450.00 unpaid and December rent ₱15,000.00 unpaid, each with live days_late |

## M4. Applications and verification

| ID | Check | Expected |
|---|---|---|
| M4-1 | Open /apply | 4 steps: "1. Create your account", "2. Owner, business and unit", "3. Upload your documents", "4. Review and submit". No OTP, SMS or email code anywhere. (The "No codes to enter" box was removed by team decision 2026-12-11.) |
| M4-2 | Type an invalid mobile number | "Use an 11-digit number starting with 09, e.g. 0917 555 0143." Clicking Continue stays on the step and shows every message (counter removed by team decision 2026-12-11) |
| M4-3 | Step 2, TIN 100-200-304-000 | "This TIN is already registered to a vendor account. Log in instead, or visit the property office if you think this is a mistake." |
| M4-4 | Step 2, business name "John's Coffee" | "A vendor with this business name is already registered. If it's yours, log in. If not, use the exact name on your registration certificate, including any branch name." |
| M4-5 | Step 2, TIN 552-552-552-000 (banned V-066) | "We can't accept this online. Please visit the property office with your valid ID." on TIN, ID number and registration number; cannot continue; the word "banned" appears nowhere |
| M4-6 | Step 2 with fresh values (Carmen D. Rivera, Tinago Lutong Bahay, TIN 301-554-118-000) | Fields show "Valid TIN · not registered yet" and "Name available"; Continue enabled |
| M4-7 | Preferred unit list | Only units 106, 201, 202 (Available). Unit 107 is not listed (Reserved). |
| M4-8 | Upload a 7.2 MB file and a .heic file | Each document shows its own error and a retry; other documents keep their success state |
| M4-9 | Submit the same application again on the server with a banned TIN, skipping the browser | Server blocks it with the same generic message |
| M4-10 | Compliance opens the Applications queue | Registry check column shows "New · no match", "Banned · matches V-066 (TIN, ID)", "Possible duplicate · same name and birthdate as V-097", "Registered · now V-110", "Not registered · rejected" for the seeded applications |
| M4-11 | Send back APP-2026-0144 with a preset reason | Applicant (ana@bicolpili.demo) sees the document marked with the reason and a Re-upload button; after re-upload and resubmit, the queue shows it again |
| M4-12 | Verify an application | Vendor record created with label Registered; its TIN, ID number and registration number now count as registered for M4-3 style checks |

## M5. Permits

| ID | Check | Expected |
|---|---|---|
| M5-1 | As V-104 open the permit upload | Note "We only accept a permit issued to your verified business and owner"; Permit type select with New, Renewal, Amended, Special or temporary |
| M5-2 | Owner name "Maria Cruz" | "This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner." and no submit |
| M5-3 | Expiration date today or earlier | "This permit is already expired. Upload a current permit." |
| M5-4 | Upload 11 times in one hour | 11th blocked; upload counter at threshold (`03` 10.9) |
| M5-5 | Staff reject with "Permit is not issued to this business or owner" | Vendor sees Rejected with that reason and can upload again |
| M5-6 | Third rejected permit in a row for one vendor | Vendor flagged for an in-person check |
| M5-7 | Permit expiry job | V-108's permit shows Expired; reminders at 30, 7 and 1 days before expiry are created once each |
| M5-8 | Seeded permit vendors | 80 vendors V-1001 to V-1080, 20 per permit type |

## M6. Reservations and proof of payment

| ID | Check | Expected |
|---|---|---|
| M6-1 | Log in as mila@sarisariexpress.demo, open Payments | Unit 107 hold shows "Proof under review · hold paused"; one rejected proof with reason "Amount doesn't match the receipt" and note "The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00." |
| M6-2 | Proof form validation | Each field shows its own message ("Choose what this payment is for.", "Amount is required.", "The payment date can't be in the future.", "Use 4 to 30 letters, numbers or dashes.", "Attach a photo or scan of your receipt."); Submit disabled with "N items left to fix" |
| M6-3 | Reuse reference OR-RS-1210 as the same vendor | "You already submitted this reference. Use the number on your new receipt." |
| M6-4 | Finance opens Kusina Express's pending proof OR-2026-0915 | Flagged "Already recorded on Sep 15"; Accept disabled; reject with "Reference already used" |
| M6-5 | Finance accepts Sari-Sari Express's ₱10,000.00 proof | Payment posted with reference OR-RS-1210; reservation Confirmed; unit stays Reserved; leasing staff notified |
| M6-6 | Hold release job with a Holding reservation past its deadline | Reservation Lapsed, unit back to Available, vendor and leasing notified, audit row written. A reservation in "proof in review" is never released. |
| M6-7 | Reject a proof after the hold deadline passed | Vendor gets 24 hours from the rejection to submit a new proof |

## M7. Violations and standing

| ID | Check | Expected |
|---|---|---|
| M7-1 | Violations page as Property Manager | John's Coffee (V-104) with 3 active violations, "Suspension recommended" |
| M7-2 | Record a violation with a 5-character description | "Describe what happened in at least 10 characters." |
| M7-3 | Suspend V-104 with a reason | Vendor status Suspended; vendor can still log in, view the ledger and upload a permit; everything else disabled; Front Desk shows "Access: suspended" |
| M7-4 | Terminate as System Administrator | Must type TERMINATE and give a reason; lease ends; unit Available; login deactivated; ban record saved with ID number, TIN, registration number, owner name and birthdate, email and mobile; all sessions ended |
| M7-5 | After M7-4, apply with that vendor's TIN | Blocked with the generic message (M4-5) |
| M7-6 | Log in as bea@boutique7.demo | Standing page shows Boutique 7; the expired-permit violation is "Under dispute" and does not count |
| M7-7 | Property Manager removes the disputed violation | Kept in history as Removed; never counts; vendor notified |
| M7-8 | Dispute after 7 days | Dispute button gone; label "dispute window closed" |
| M7-9 | Vendor with 2 active violations logs in | Must click "I acknowledge" before using the portal; acknowledgment time logged |
| M7-10 | System Health | Counters for each type in `03` 10.9 with today's totals linking to audit rows |

## M8. Vendor portal and notifications

| ID | Check | Expected |
|---|---|---|
| M8-1 | V-104 dashboard | Balance ₱15,450.00, standing card "My standing: Final warning · 3 of 4 violations" linking to My Standing; no internal recommendation shown |
| M8-2 | Vendor portal at 390 px wide | Layout matches `ui/Vendor-Mobile.dc.html` |
| M8-3 | Every status change in `ui/HF-Mirror-States.dc.html` | Creates exactly one notification for the vendor and one audit row |

## M9. Admin modules

| ID | Check | Expected |
|---|---|---|
| M9-1 | Vendors list | Each record labelled "Registered" or "Banned"; banned rows show ban date and blocked details; status filter includes Banned |
| M9-2 | Vendor profile V-104 | "Standing and registry" panel with the 3 violations, Suspension recommended, Registered |
| M9-3 | Create a user with an email of a deactivated staff account | Blocked; admin must reactivate the original (`03` 10.10 step 7) |
| M9-4 | Change a setting (for example grace days) | Saved, logged with old and new value, and used by the next job run without a restart |

## M11. Two-sided check

For each of the 19 events on `ui/HF-Mirror-States.dc.html`, trigger the event and confirm the staff screen and the
vendor screen both show what the board shows. Record one row per event.

## M7 additions: acknowledge and dispute

| ID | Check | Expected |
|---|---|---|
| M7-11 | Vendor with a final warning opens My Standing | Final warning dialog lists each violation with how many days it can still be disputed; no Dispute buttons until I acknowledge is clicked |
| M7-12 | After acknowledging | Info banner explains where the Dispute button is and the 7-day limit; standing tile shows "Acknowledged" with the time |
| M7-13 | Send a dispute with 5 characters, or with a .heic file | "Write at least 10 characters." or the file error; nothing sent |
| M7-14 | Send a valid dispute | Toast "Dispute sent"; violation shows "Under dispute" and stops counting; View my dispute shows Dispute sent, Property Manager reviews (decision due 7 days later), Decision: Waiting; the vendor's text and proof file name |
| M7-15 | Property Manager decides | Vendor is notified; View my dispute shows Removed or Upheld with the Property Manager's reason; no second Dispute button for that violation |

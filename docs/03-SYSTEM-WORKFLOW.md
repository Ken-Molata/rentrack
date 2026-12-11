<!-- Exported from the RentTrack System Workflow doc on 2026-12-10. This is the authoritative behaviour spec. Screen letters (A, B, ... AT) and screen files are mapped in 05-SCREEN-MAP.md. Decisions in 08-KNOWN-GAPS-AND-DECISIONS.md override this file where they conflict. -->

# RentTrack System Workflow

Dec 10, 2026 · @Kenken

## 1. Overview

RentTrack is a web system that manages commercial space allocation, vendor ledgers, and business permit compliance for one property. This document describes, step by step, what each user does and what the system does in response, from login to logout. Every workflow below matches a screen in the RentTrack Wireframes and Hi-Fi UI/UX canvas, and screen letters (A, B, C...) refer to that canvas.

### 1.1 How to read the steps

- **User action** steps describe what the person clicks, types, or chooses.
- **System action** steps describe what the server checks, saves, logs, or sends back.
- **If / Else** lines describe the branch the system takes when a check passes or fails.
- Every write to the database also writes one row to the audit log with the actor, action, entity, timestamp, IP address, and result. This is stated once here and applies to every workflow.

### 1.2 Actors and roles

| Role | Phase | Lands on | Can change | Cannot see or change |
| --- | --- | --- | --- | --- |
| System Administrator | MVP | Admin Dashboard (/admin) | Users, roles, settings, all modules | Nothing is hidden |
| Property Manager | MVP | Property Overview (/pm) | Vendors, units, leases | Finance values are read-only |
| Leasing Officer | MVP | Leasing Dashboard (/leasing) | Unit assignments, lease renewals and ends | Payments |
| Finance Officer | MVP | Finance Dashboard (/finance) | Charges, invoices, payments, adjustments | Permit decisions, users |
| Compliance Officer | MVP | Compliance Dashboard (/compliance) | Vendor verification, permit approve and reject | Ledger edits, users |
| Vendor / Tenant | MVP | Vendor Portal (/portal) | Own permit uploads, own contact details, own password | Any other vendor's records, all admin screens |
| Property Owner | Phase 2 | Executive Summary (/executive) | Nothing (read-only) | Tenant contact data, per-entry ledger |
| Internal Auditor | Phase 2 | Audit Trail (/audit) | Nothing (read-only) | Cannot change any record |
| Facilities Officer | Phase 2 | Assigned Spaces (/facilities) | Nothing (read-only) | Balances, payments, permits |
| Security / Front Desk | Phase 2 | Vendor Lookup (/frontdesk) | Nothing (read-only) | Everything except identity and permit validity |

### 1.3 Core rules that apply everywhere

1. Role-based access control (RBAC) is checked on the server for every page and every API call, not only in the menu.
2. Vendors are scoped to their own unit, ledger, permits, and notifications. Any request for another vendor's record returns HTTP 403.
3. Charges and payments are append-only. Nothing in the ledger is edited or deleted. Mistakes are fixed with a reversal adjustment that requires a reason.
4. Destructive actions (reject, deactivate, end assignment, archive) always show a confirmation dialog first.
5. Every outcome shows one toast message that says what happened and, if it failed, what to do next.
6. The same validation schema runs in the browser and on the server, so a request that skips the browser is still checked.

## 2. Authentication, session and access workflow

Every user enters through the same login page (Screen A, /login). The system decides where they land by their role, and never reveals whether an email address has an account.

### 2.1 Log in

1. **User action:** Opens /login. The page shows Email, Password, a Remember me checkbox, a Forgot password? link, and the Log in button.
2. **User action:** Types the email and password, then clicks Log in.
3. **System action (browser):** Checks that both fields are filled.
   1. If Email is empty, shows "Email is required." under the field.
   2. If Password is empty, shows "Password is required." under the field.
   3. The request is not sent until both fields pass.
4. **System action (server):** Checks the CSRF token, then checks the rate limit for this email plus IP address.
   1. If there have been 5 failed attempts in the last 15 minutes, the system returns HTTP 429. The page shows "Too many login attempts" with a countdown (for example 14:32), disables the Log in button, and offers a "Reset your password instead" link. The lockout is written to the audit log and an "Account locked" alert is sent to the System Administrator's notifications.
5. **System action (server):** Looks up the account and compares the password with the stored bcrypt hash (cost 12).
   1. If the email does not exist or the password is wrong, the system returns the same message for both cases: "Invalid email or password", plus the number of attempts left before the 15-minute lockout. The Password field is cleared. The failed attempt is counted and logged.
   2. If the account is deactivated or banned, the system returns HTTP 403 and shows "Account deactivated. Contact the property office to restore access." with a Back to login button.
6. **System action (server):** On success, resets the failed-attempt counter, creates a session, and sets a JWT in an httpOnly, Secure, SameSite cookie. The idle timeout is 15 minutes and the absolute limit is 8 hours. The login is logged.
7. **System action (server):** Reads the user's role and redirects them (RBAC routing):
   1. System Administrator to /admin
   2. Property Manager to /pm
   3. Leasing Officer to /leasing
   4. Finance Officer to /finance
   5. Compliance Officer to /compliance
   6. Vendor to /portal
   7. Phase 2 read-only roles to /executive, /audit, /facilities, or /frontdesk
8. **System action (browser):** Shows the toast "Logged in. Welcome back, \[name\]." The sidebar shows only the modules allowed for that role.
9. If the user had been sent to login after a session expired, the system returns them to the page they were on instead of the default dashboard.

### 2.2 Forgot password (Screen AB, /forgot-password)

1. **User action:** Clicks Forgot password? on the login page.
2. **User action:** Enters the account email and clicks Send reset link.
3. **System action (server):** Checks the limit of 3 reset requests per email per hour.
4. **System action (server):** If the account exists and is active, creates a single-use reset token valid for 30 minutes and emails the link. If the account does not exist, it does nothing but still responds normally.
5. **System action (browser):** Shows the same message in both cases: "If an account exists for \[email\], we've sent a reset link. It expires in 30 minutes and works once." A resend timer (0:58) prevents repeat clicks.
6. The request is logged.

### 2.3 Reset password (Screen AC, /reset-password?token=...)

1. **User action:** Opens the link from the email.
2. **System action (server):** Validates the token.
   1. If it is expired or already used, shows "This link is no longer valid." with a Request a new link button that returns to Screen AB.
3. **User action:** Types a new password and confirms it.
4. **System action (browser):** Updates a live checklist and strength meter as the user types. The rules are: at least 10 characters, upper and lowercase letters, at least one number, at least one symbol. The Update password button stays disabled until all rules pass and both fields match.
5. **User action:** Clicks Update password.
6. **System action (server):** Re-checks the rules, hashes the new password, marks the token as used, and revokes all existing sessions for that account. The change is logged.
7. **System action (browser):** Redirects to /login with a success toast.

### 2.4 Change password while logged in (Screen U, /account; Screen AA for vendors)

1. **User action:** Opens My Profile and fills Current password, New password, and Confirm new password.
2. **System action:** Checks that the current password is correct, the new password differs from the current one, the confirmation matches, and the strength rules pass.
3. **System action:** Saves the new hash and logs out every other device. The active sessions list on the page updates. The change is logged.

### 2.5 Idle timeout and session expiry

1. **System action:** Tracks user activity. After 13 minutes with no activity, shows the dialog "Still there?" with a 2-minute countdown, a Log out now button, and a Stay signed in button.
2. If the user clicks Stay signed in, the session is refreshed and the timer restarts.
3. If the countdown reaches zero, the system revokes the session and shows the login page with "Session expired. Log in again to continue."
4. After 8 hours from login, the session ends regardless of activity.

### 2.6 Log out

1. **User action:** Opens the profile menu in the top bar and clicks Log out.
2. **System action:** Shows a confirmation: "Log out of RentTrack? Your session token will be revoked on this device. Unsaved form entries will be lost." with an optional Log out of all devices checkbox.
3. **User action:** Clicks Log out.
4. **System action:** Revokes the session token (and all other tokens if the checkbox was ticked), clears the cookie, logs the event, and shows the login page with the toast "You've been logged out. Your session ended securely."

### 2.7 Access denied and rate limits during use

1. If a user opens a page or calls an API their role does not allow, the server returns HTTP 403 and shows "You don't have access. Your role (\[role\]) can't open \[page\]. The attempt was logged." with a Go to my dashboard button. The attempt is logged as ACCESS\_DENIED.
2. If a user sends more than 100 requests per minute, the server returns HTTP 429 and the toast "Slow down a little. Too many requests. Try again in 30 seconds."

## 3. Space, unit and lease workflow

A unit is either Available or Occupied, and it can hold only one active lease at a time. Property Managers, Leasing Officers, and System Administrators run these steps.

### 3.1 Add a unit (Screen L, /admin/spaces/new)

1. **User action:** Clicks Add Unit on the Admin Dashboard or Space Allocation page.
2. **User action:** Fills the form: Unit code, Floor, Size (m²), Base rent (₱ per month), Location or description (optional), Status (default Available), and Unit type (for example Stall).
3. **User action:** Clicks Save Unit.
4. **System action:** Validates the form:
   1. Unit code is required and must be unique. If it exists, shows "Unit code "104" already exists."
   2. Size must be greater than 0.
   3. Base rent must be greater than 0 with at most 2 decimal places.
   4. Floor is required.
5. **System action:** Saves the unit, logs it, and shows a success toast. The new unit appears on the Space Allocation grid.

### 3.2 Edit or archive a unit (Screen K, /admin/spaces/:id)

1. **User action:** Opens a unit from the grid. The page shows size, base rent, status, current tenant, location, and the occupancy history table.
2. **User action:** Clicks Edit Unit, changes fields, and saves. The same rules as 3.1 apply. Each change is logged with before and after values.
3. **User action:** Clicks Archive to retire a unit.
4. **System action:** If the unit is Occupied, the system blocks the archive and explains that the assignment must end first. If it is Available, the system asks for confirmation and then archives it. Archived units disappear from the grid but keep their history.
5. Occupancy history is never overwritten. Each past tenant row keeps vendor, from date, to date, and reason (for example Lease ended or Non-payment).

### 3.3 View and toggle space status (Screen C, /admin/spaces)

1. **User action:** Opens Space Allocation. Units show as cards, grouped by floor, with a search box and a Floor filter.
2. Each card shows the unit code and its status badge. Available cards show an Assign Vendor button.
3. **User action:** Toggles a unit between Available and Occupied manually when needed (for example, a unit under repair).
4. **System action:** If the user tries to set a unit to Available while it has an active lease, the system blocks it and points to End Assignment (3.6). Every toggle is logged.

### 3.4 Assign a vendor to a unit (Space Allocation modal, or New Assignment on Screen M)

1. **User action:** Clicks Assign Vendor on an Available unit, or New Assignment on Leases & Assignments.
2. **System action:** Opens the Assign Vendor modal with the unit pre-filled.
3. **User action:** Selects the vendor from a searchable list (only Verified vendors appear, and Banned vendors are excluded), and enters the lease start date, end date, monthly rent, and deposit.
4. **System action:** Validates:
   1. Vendor is required.
   2. End date must be after start date.
   3. Rent must be greater than 0.
5. **User action:** Clicks Assign Vendor.
6. **System action (conflict check):** Re-reads the unit on the server inside a transaction.
   1. If another user assigned the unit in the meantime, the system stops and shows "Unit already occupied. Unit 103 was assigned to another vendor 2 minutes ago. Refresh and pick another unit."
   2. If the new lease dates overlap an existing lease on that unit, the system stops and names the overlapping lease.
7. **System action:** Creates the lease with status Active, sets the unit to Occupied, adds a row to the unit's occupancy history, logs the action, and shows a success toast.
8. **System action:** The vendor now sees the unit on their portal, and rent charges for this lease are included in the next invoice run (Section 4).

### 3.5 Manage leases (Screens M and N, /admin/leases)

1. **User action:** Opens Leases & Assignments. Tabs filter the list: Active, Ending in 60 days or less, and Ended. Search and Floor filters narrow it further.
2. **User action:** Opens a lease. Lease Detail shows vendor, unit, start, end, rent, deposit, a lease timeline (assigned, rent changed, ends), and links to the charges and payments for this lease.
3. **User action:** Clicks Renew to extend the lease. The system asks for the new end date and rent, runs the same overlap check, saves, adds a timeline entry, and logs it.
4. **System action:** 60 days before a lease ends, the lease moves to the Ending tab and a "Lease ending" notification is created for leasing staff.

### 3.6 End an assignment (Screen N2, confirmation modal)

1. **User action:** Clicks End Assignment on Lease Detail, or End on the Leasing Dashboard list.
2. **System action:** Opens the confirmation "End assignment for Unit 108?" It explains that the unit becomes Available on the effective date and that any outstanding balance stays on the ledger.
3. **User action:** Enters the Effective date and picks a Reason (for example Lease ended or Non-payment). Both are required.
4. **System action:** If the vendor has an unpaid balance, the modal warns "Balance ₱12,000.00 unpaid. Vendor stays Delinquent." The user can still continue.
5. **User action:** Clicks End Assignment.
6. **System action:** Sets the lease to Ended on the effective date, posts any final charge to the ledger, sets the unit to Available, closes the occupancy history row with the reason, logs the action, and shows a success toast.

## 4. Ledger, billing and payment workflow

Each vendor has one ledger. Its balance is always computed as total charges minus total payments and adjustments, and no entry is ever edited or deleted. Finance Officers and System Administrators run these steps. Property Managers see the values read-only.

### 4.1 Billing settings used by this workflow (Screen T, Billing tab)

- Rent due day: 5th of the month
- Late penalty: 3% of the overdue amount
- Grace days: 5

These values come from System Settings and can only be changed by a System Administrator (see 6.4).

### 4.2 Generate monthly invoices (Screen P, /admin/billing/generate)

1. **User action:** Clicks Generate Invoices on the Finance Dashboard or Rent & Dues.
2. **Step 1, Period:** The user picks the billing period (for example December 2026).
3. **Step 2, Review:** The system lists every vendor with an active lease in that period, with unit, base rent, and total (base rent plus recurring dues such as utilities). Each row has a checkbox.
   1. Leases that ended before the period are shown unchecked and marked as skipped (for example "Boutique 7 (ended)").
   2. The user can untick a vendor to leave them out of this run.
4. **Step 3, Confirm:** The footer shows the count and total (for example "36 invoices · ₱540,000.00 total"). The user clicks Generate 36 invoices.
5. **System action:** Posts one charge per selected vendor with type Base rent, the period, the due date (the rent due day of that month), and the amount.
6. **System action (idempotent):** If a charge of the same type already exists for that vendor and period, the system skips it instead of posting it twice. Running the same period again is safe.
7. **System action:** Logs the run, shows a success toast with the number posted, and creates a "Rent charge posted" notification for each vendor.

### 4.3 Add a single charge (Screen O, /admin/billing)

1. **User action:** Clicks Add Charge.
2. **User action:** Selects the vendor, charge type (Base rent, Utilities, Late penalty, or Other), amount, billing period, and due date.
3. **System action:** Validates that type, period, and due date are filled and that the amount is greater than 0.
4. **System action:** Blocks the same charge type twice for the same vendor and period.
5. **System action:** Appends the charge to the ledger, updates the balance, logs it, and shows "Charge added. Base rent ₱15,000.00 posted to V-104 for Dec 2026."

### 4.4 Record a payment (Ledger & Billing, Record Payment modal)

1. **User action:** Clicks Record Payment on the Ledger & Billing page or Finance Dashboard.
2. **User action:** Selects the vendor, then enters amount, payment date, and reference number.
3. **System action:** Validates:
   1. Amount must be greater than ₱0.00.
   2. Payment date cannot be in the future.
   3. Reference number is required and must be unique. If it was already used, the system shows "Duplicate payment blocked. Reference BT-2026-0915 was already recorded."
4. **User action:** Clicks Save.
5. **System action:** Appends the payment to the ledger, applies it to the oldest unpaid charges first, and recomputes the balance.
6. **System action:** Shows "Payment recorded. ₱15,000.00 credited to John's Coffee (V-104). New balance ₱450.00." and logs the action as PAYMENT\_RECORDED.
7. **System action:** If the balance reaches ₱0.00, the vendor's status changes from Delinquent or Pending Due to Up to date, and the delinquency banner disappears from their portal.

### 4.5 Correct a mistake with an adjustment (Screen Q, /admin/payments)

1. The Payments list has no Edit or Delete buttons. Rows are permanent.
2. **User action:** To fix a wrong entry, the user creates a reversal adjustment that references the original entry.
3. **System action:** Requires a reason, posts the adjustment as its own row (for example ADJ-0007, minus ₱500), and recomputes the balance.
4. The audit log stores the balance before and after the adjustment, which the Internal Auditor can view later (Section 8).

### 4.6 Flag unpaid dues and delinquency (nightly job plus manual review)

1. **System action (daily):** For each vendor, compares unpaid charges with their due dates.
   1. 3 days before a due date, sends a "Payment due" reminder.
   2. If a charge is unpaid after the due date, the vendor's status becomes Pending Due.
   3. If it is still unpaid after the grace period (5 days), the system posts a late penalty charge (3%) once per period and marks the vendor Delinquent.
   4. Overdue reminders are sent on day 1, day 7, and day 15 after the due date, by in-app notification and email.
2. **System action:** Delinquent vendors appear on the Admin Dashboard "Delinquent accounts" list, the Finance Dashboard aging buckets (1 to 15 days, 16 to 30 days, more than 30 days), and the Tenants & Vendors list. Their rows are shaded red in the ledger table.
3. **User action (Finance Officer):** Clicks Send notice beside a delinquent vendor to send a manual reminder. The notice is logged.
4. **User action (Admin):** Can also flag an account manually with a reason. The flag is logged and shown on the vendor's profile.

### 4.7 View the ledger

1. **User action:** Opens Ledger & Billing (Screen D). The table lists vendor, unit, balance, and status, with search and a Status filter.
2. **User action:** Opens a vendor to see every charge, payment, and adjustment in date order with a running balance.
3. Property Managers see the same page with a "Read-only view. Your role can view ledgers but not edit them." banner and no action buttons.

### 4.8 Reservation hold workflow

1. **User action (Leasing Officer):** After a vendor is Verified, opens an Available unit and clicks **Reserve for vendor**, choosing the verified vendor.
2. **System action:** Creates a reservation with fee = one month of the unit's base rent, hold\_until = now + 3 days (from Settings), status Holding. Sets the unit to Reserved, which removes it from assignment lists and shows it as Reserved on the public units page. Notifies the vendor with the fee, the deadline, and a link to upload proof.
3. **System action (browser):** The vendor's portal shows a live countdown (days, hours, minutes) to hold\_until, refreshed every 30 seconds.
4. **When a proof is submitted (4.9):** Sets the reservation to Proof in review. The hold does not expire while it stays in this status.
5. **When the proof is accepted:** Sets the reservation to Confirmed, posts the fee to the ledger, and notifies leasing staff to schedule the lease signing (3.4). The unit stays Reserved until the lease is created, then becomes Occupied.
6. **When the proof is rejected:** Sets the reservation back to Holding. The original deadline still applies. If the deadline already passed while the proof was in review, the system gives the vendor 24 hours from the rejection to submit a new proof.
7. **System action (job, every 5 minutes):** Finds reservations still Holding with hold\_until in the past (view v\_holds\_to\_release). Sets each to Lapsed, sets the unit back to Available, writes an audit log entry, and notifies the vendor and leasing staff. The vendor may request a new reservation if the unit is still free.

### 4.9 Proof of payment workflow

1. **User action (Vendor):** Opens **Payments & Proofs**, chooses Payment for (reservation fee, a month's rent, or other charge), and enters amount, date paid, and reference number, then attaches the receipt file.
2. **System action (browser and server):** Validates every field: purpose required; amount greater than 0 with at most 2 decimals, and equal to the fee for a reservation; date not in the future and not before the reservation or charge; reference 4 to 30 letters, numbers, or dashes and not already submitted by this vendor; file PDF, PNG, or JPEG up to 5 MB. **Submit for review** stays disabled until all pass, with an "N items left to fix" counter.
3. **System action:** Saves the proof as Pending, reads the receipt (OCR), and stores what it read. Shows the vendor a success message and adds the proof to their submissions list.
4. **User action (Finance Officer):** Opens **Payment Proofs & Reservations**. The queue lists vendor, purpose, amount, live time since sent, and status. Opening one shows the receipt preview, a typed-versus-receipt table (amount, date, reference, payer), and the balance before and after posting.
5. **System action:** Flags a proof and disables Accept if the reference already exists in payments or another proof, or if the amount or date on the receipt does not match.
6. **Accept and post to ledger:** Creates a payment row with the receipt reference (4.4 rules apply), links it to the proof, recomputes the balance, and updates the vendor's status. For a reservation fee, runs step 5 of 4.8. Notifies the vendor.
7. **Reject:** Requires one preset reason (Amount doesn't match the receipt; Receipt is blurry or cut off; Reference already used; Date doesn't match the receipt; Not a receipt from the property office or its bank account; Other with a note of at least 10 characters). Notifies the vendor, who can submit a new proof.
8. Every submission, acceptance, and rejection is written to the audit log.

## 5. Vendor application, identity verification and permit compliance workflow

A permit moves through these statuses: Missing, Pending Review, Approved, Expiring (30 days or less), Expired, or Rejected. The vendor uploads it, a Compliance Officer or System Administrator reviews it, and a nightly job watches the expiry date.

### 5.1 Vendor uploads a permit (Screen H, /portal/compliance)

1. **User action (Vendor):** Opens Permit Compliance from the portal sidebar or the "Manage compliance" link on the dashboard.
2. The page shows the current status, the upload area, the Expiration date field, and a Document history list (for example Permit\_2026.pdf Pending, Permit\_2025.pdf Expired).
3. **User action:** Clicks the upload area or drags a file onto it.
4. **System action (browser):** Checks the file type and size before uploading.
   1. Only PDF, PNG, or JPEG files are accepted.
   2. The file must be 5 MB or smaller.
   3. If either check fails, the drop zone turns red and shows the reason under it. Nothing is uploaded.
5. **User action:** Enters the permit Expiration date.
6. **System action (browser):** The date is required and must be in the future.
7. **User action:** Clicks Submit for Review.
8. **System action (server):**
   1. Checks the vendor's upload limit (10 uploads per hour).
   2. Re-checks type and size, and reads the real file type from its contents, not only from its name.
   3. Renames the file to a random UUID and stores it in a private storage bucket. Files are only opened through short-lived signed URLs.
   4. Saves a permit record with status Pending Review, the expiration date, and the upload time. The vendor's previous permit stays in history.
9. **System action:** Shows a success toast, changes the portal status card to Pending Review, sends the vendor a "Permit received" notification, and sends a "New permit submitted" notification to compliance staff.
10. If the upload drops midway, the system shows "Upload failed. Connection lost at 60%." with a Retry upload button.

### 5.2 Review a permit (Screen E, /admin/compliance)

1. **User action (Compliance Officer or Admin):** Opens Compliance Review, or clicks Open review queue on the Compliance Dashboard.
2. The list has tabs Pending (with count), Expired, and All. The queue is sorted oldest first and shows how long each item has waited (for example "Waiting 3 days").
3. **User action:** Selects a submission. A document preview opens beside the list through a signed URL.
4. **User action:** Checks the business name, permit number, and expiration date in the document against the vendor record and the date the vendor typed.

### 5.3 Approve

1. **User action:** Clicks Approve.
2. **System action:** Sets the permit to Approved, records the reviewer and time, logs it, and shows "Permit approved. Vendor V-851 notified by email."
3. **System action:** The vendor's permit status becomes Approved (or Expiring if the date is within 30 days). Any "Missing Permit" or "Flagged, Expired" flag is cleared.

### 5.4 Reject

1. **User action:** Clicks Reject.
2. **System action:** Opens the dialog "Reject this permit?" with a required Rejection reason field.
3. **System action:** The reason must be at least 10 characters and at most 500. If it is shorter, the field shows "Reason must be at least 10 characters".
4. **User action:** Clicks Reject Permit to confirm.
5. **System action:** Sets the permit to Rejected, stores the reason, logs it, and sends the vendor a "Permit rejected" notification and email that quotes the reason (for example "Document is blurry. Upload a clear scan.").
6. **User action (Vendor):** Uploads a corrected file, which starts 5.1 again.

### 5.5 Expiry monitoring (nightly check at 2:00 AM)

1. **System action:** Checks every approved permit's expiration date.
   1. 30, 7, and 1 days before expiry, sends the vendor a "Permit expiring" reminder and shows a warning banner on their portal.
   2. When the date passes, sets the permit to Expired and flags the vendor as "Flagged, Expired".
   3. Vendors with an active lease and no permit on file are flagged "Missing Permit".
2. **System action:** Posts "Nightly check complete. 2 permits flagged as expired." to staff notifications and adds a "Permit expired" item for each one.
3. Flagged vendors appear on the Compliance Dashboard counts (Pending, Expiring in 30 days, Expired, Missing), the expiry calendar, the Property Manager's "Vendors needing action" list, and the Tenants & Vendors table.

### 5.6 Vendor application (public page, Apply as a vendor)

1. **User action (Applicant):** Clicks **Apply as a vendor** on the public site.
2. **User action:** Enters an email address.
3. **System action:** Checks the email format, that the email typed twice matches, and that no account already uses it.
4. **User action:** Enters a mobile number.
5. **System action:** Checks the mobile number is 11 digits starting with 09, and that the password meets the rules in 2.3 and matches its confirmation. No verification link or SMS code is sent, because those need a paid email or SMS service; the Compliance Officer confirms the contact details during review (5.7) and may call the number.
6. **User action:** Fills the owner section (full name, birthdate, home address) and the business section (business name, business type, TIN, preferred space type).
7. **System action:** Validates the fields. TIN must follow the 9 or 12 digit format, birthdate must show the owner is at least 18, and all required fields must be filled.
8. **User action:** Uploads each required document:
   1. Government-issued ID (PhilSys National ID, passport, driver's license, UMID, or PRC ID), photographed in two steps with the device camera: front, then back; there is no file upload for it
   2. Selfie of the applicant (face only), taken with the device camera in the browser; there is no file upload for it
   3. DTI, SEC, or CDA registration, depending on the business type
   4. BIR Certificate of Registration (Form 2303), optional (team decision, see DECISIONS.md)
   5. Barangay Business Clearance, optional (team decision, see DECISIONS.md)
   6. Mayor's or Business Permit with its permit type and expiration date, or a note that the permit will follow a conditional assignment (5.11)
   7. Sanitary Permit, required only when the business type is food
9. **System action:** Checks each file the same way as 5.1 (PDF, PNG, or JPEG, 5 MB or less, real file type checked on the server, renamed and stored privately). A checklist shows which items are still missing.
10. **User action:** Reads the Data Privacy Act notice, ticks consent, and clicks **Submit application**.
11. **System action:** Blocks submission if any required item is missing. Otherwise saves the application with status Pending Verification, issues a reference number (for example APP-2026-0147), runs the duplicate and ban check (5.8), notifies the Compliance Officer, and emails the applicant a confirmation.

### 5.7 Verify an application (Compliance Officer, Applications page)

1. **User action:** Opens **Applications**. The queue is sorted oldest first and shows any duplicate or ban flags.
2. **User action:** Opens an application. Each document is shown beside a checklist:
   1. Name and birthdate on the ID match the application.
   2. The ID is not expired.
   3. The selfie matches the ID photo.
   4. Business name and owner match across the DTI or SEC registration, BIR form, and Mayor's Permit.
   5. Each document is current and its expiration date is entered.
3. **User action:** Picks one decision:
   1. **Request more info:** writes what to fix (at least 10 characters). The system sets status More Info Needed and notifies the applicant in the portal and by email. When the applicant re-uploads, the application returns to the queue.
   2. **Reject:** writes a reason (at least 10 characters) and confirms. The system sets status Rejected and notifies the applicant.
   3. **Verify:** allowed only when every checklist item is ticked.
4. **System action on Verify:**
   1. Creates the vendor record and assigns a Vendor ID.
   2. Converts the applicant login into a Vendor account.
   3. Sets identity status to Verified and saves each document with its expiration date.
   4. Creates the business permit record with status Approved.
   5. Writes a verification record for each document: reviewer, time, and result.
   6. Emails the vendor and notifies leasing staff that a new verified vendor is available for assignment.

### 5.8 Duplicate and ban check

1. **System action:** On submission and again on Verify, compares the TIN, ID number, owner name plus birthdate, email, and mobile number with all vendor and applicant records.
2. If any value matches an existing vendor, the application is flagged Possible duplicate and the matching record is shown to the reviewer.
3. If any value matches a Banned vendor (Section 10.6), the application is flagged Matches a banned vendor. It cannot be verified unless a System Administrator approves an override with a reason.

### 5.9 Re-verification and document expiry

1. **System action (nightly):** Checks the expiration date of every stored document (ID, Sanitary Permit, Barangay Clearance, and others), not only the business permit.
2. 30 days before a document expires, reminds the vendor to upload a new one.
3. When an ID or registration document expires, sets the vendor's identity status to Re-verification Needed and shows a banner on their portal.
4. If the vendor changes the owner, business name, or TIN, the system requires new documents and sets Re-verification Needed until the Compliance Officer verifies them using 5.7.
5. Re-verification Needed for more than 30 days counts as a violation (Section 10).

### 5.10 Identity data protection

1. Only the Compliance Officer and System Administrator can open ID images and selfies. Other roles see only the verification status.
2. ID numbers and TINs are masked on screen, showing only the last 4 characters.
3. Every time someone opens an identity document, the system writes an audit log entry.
4. Documents from rejected applications are deleted after the retention period set in Settings. Verified vendors' documents are kept for as long as they are vendors, then for the retention period.

### 5.11 Permit types and conditional assignment

1. **User action (Vendor or Applicant):** On every permit upload, selects a Permit type:
   1. New Business Permit (first registration, or first time at this property)
   2. Renewal Business Permit (same business, new period)
   3. Special or Temporary Permit (bazaar, seasonal, or event selling), with its start and end dates
   4. Amended Permit (change of business name, owner, or line of business)
2. **System action:** Applies the rules for the type:
   1. New and Renewal: the lease can be regular length. Renewal replaces the previous permit and restarts expiry reminders.
   2. Special or Temporary: the lease end date cannot be later than the permit end date. The assignment form blocks a longer lease.
   3. Amended: sets the vendor to Re-verification Needed (5.9).
3. **Conditional assignment:** If a Verified applicant has no permit for the property yet because the city requires a lease first, the Leasing Officer may tick **Conditional, permit to follow** when assigning a unit (3.4).
   1. The system creates the lease and reserves the unit, and sets the permit status to Awaiting Permit with a deadline 30 days later.
   2. Front Desk Vendor Lookup shows "Access: setup only" until a permit is approved.
   3. The vendor gets reminders 14, 7, and 1 days before the deadline.
   4. If the deadline passes with no approved permit, the system records a violation (10.1) and alerts the Property Manager.
4. **System action:** Required supporting clearances depend on the business type and Settings. Sanitary Permit is always required for food. The System Administrator can add others, such as a Fire Safety Inspection Certificate.

### 5.12 Permit validation procedure (Compliance Officer)

This replaces the simple check in 5.2 step 4. The review screen shows the permit beside the vendor record and an 8-item checklist. **Approve** stays disabled until every item is ticked.

1. **Type:** The selected permit type matches the document.
2. **Issuer:** Issued by the city where the property is located, with official seal and signature.
3. **Business identity:** Business name and owner match the DTI, SEC, or CDA registration and the verified ID.
4. **Location:** Business address is the property and the assigned unit. A special permit names the event or location.
5. **Line of business:** Matches the goods or services the vendor sells in the unit.
6. **Validity:** The officer types the permit number and expiration date as printed. The system compares them with what the vendor entered and highlights any difference. An expired date blocks approval.
7. **Authenticity:** Image is clear and unedited. If a QR code or verification number exists, the officer checks it with the city business permit office. If it cannot be confirmed yet, the officer clicks **Mark for city verification**, which keeps status Pending Review and adds a follow-up task.
8. **Uniqueness:** The system checks the permit number against all vendors. A match shows a warning with the other vendor's ID.

**System action on decision:** Saves the checklist results, the officer, the time, and the decision (Approve, Request more info, or Reject with reason), then notifies the vendor.

### 5.13 Live field validation on the application form

1. **System action (browser):** Validates each field when its value changes, using the same rules the server applies on submit.
2. **System action:** Shows a red message under an invalid field (what is wrong and how to fix it), a green message under a correct one, and marks required fields with an asterisk.
3. **System action:** While any field on the step is invalid, clicking **Continue** or **Submit application** does not move on; it shows every remaining message on the step and scrolls to the first one. (Team decision 2026-12-11: no "N items left to fix" counter.)
4. **System action (upload):** Checks type and size the moment a file is chosen. On failure, shows the file name, the reason, and a **Try again** button. On success, shows a green confirmation.
5. **System action (server, on submit):** Re-runs every rule. If anything fails, the submission is refused and the same messages are shown. Nothing is saved until all rules pass.

### 5.14 Automatic matching procedure

1. **System action (on each upload):** Runs text recognition (OCR) and QR decoding on the file and extracts the fields defined for that document type (for example name, birthdate, ID number, TIN, business name, permit number, expiration date, line of business, address).
2. **System action:** Normalizes each value: uppercase, remove punctuation and extra spaces, remove dashes from numbers, and convert dates to YYYY-MM-DD.
3. **System action:** Compares each extracted value with the applicant's typed value:
   1. Numbers (ID, TIN, registration, permit): exact match only.
   2. Names and addresses: similarity score. 90% or more is Match, 75 to 89% is Check, below 75% is Mismatch. A middle initial counts as matching a full middle name.
   3. Dates: exact match. A matching date that is already past is flagged Expired.
   4. A field that could not be extracted is Couldn't read.
4. **System action:** Also compares documents with each other (business name on DTI, BIR, clearance, and permit must agree) and checks the permit number against all vendors.
5. **System action:** Saves every result with its score, and shows the reviewer the table of field, typed, read, and result for each document.
6. **System action:** Blocks **Accept document** while any field is Mismatch or Couldn't read.

### 5.15 Per-document decisions, send back, and resubmission

1. **User action (Compliance Officer):** For each document, ticks the staff checks the system cannot do, then clicks **Accept document** or **Needs fix**.
2. **Needs fix:** The officer selects one or more preset reasons. Choosing Other requires a note of at least 10 characters. The reasons and note are saved on the document.
3. **System action:** Enables **Send back for fixes (N)** when no document is still undecided and at least one needs fixing. Enables **Verify applicant** only when every document is accepted.
4. **Send back:** Sets the application to More Info Needed, keeps accepted documents locked as accepted, and sends the applicant an in-app notice and an email listing each document, its reasons, and the note.
5. **User action (Applicant):** Opens **Track my application**, sees each document's result, and uploads a new file for each Needs fix item.
6. **System action:** Runs the upload checks and automatic matching on the new file at once. If it is still unreadable, shows the reason and **Try again**. If it passes, marks the item Ready to resubmit.
7. **System action:** Enables **Resubmit for review** only when every Needs fix item has a passing new file. On resubmit, returns the application to Pending Verification at the end of the queue and shows a success message.
8. **Reject application:** The officer chooses one preset reason (Documents appear fake or edited; Identity could not be confirmed; Business type not allowed in this property; Applicant withdrew; Other with a note). The applicant is notified and may start a new application, using the same login account. A banned match is the only reason that prevents reapplying online (10.10).

### 5.16 Public unit listing

1. **User action (anyone):** Opens **Available units** without logging in.
2. **System action:** Shows each floor as a plan. Units are colored Available (no active lease), Available soon (active lease ends within 60 days), or Occupied. Archived units are hidden.
3. **User action:** Filters by floor and unit type, or shows only units they can apply for, and clicks a unit.
4. **System action:** Shows unit code, type, floor, location, size, monthly rent, deposit, and availability date. It never shows the tenant's name, balance, or permit status.
5. **User action:** Clicks **Apply for this unit**, which opens the application with that unit preselected.

Scope: RentTrack serves a single property managed by one office. Multiple property companies are out of scope.

## 6. User management, vendor records, settings and audit workflow

Only the System Administrator can create, edit, deactivate, or delete user accounts and change system settings. Property Managers can manage vendor business records. Every action in this section is logged.

### 6.1 Create a user (Screen F, /admin/users)

1. **User action:** Clicks Add User.
2. **User action:** Enters full name, email, phone, and role (System Administrator, Property Manager, Leasing Officer, Finance Officer, Compliance Officer, or Vendor). For a Vendor, the admin also links the account to a vendor record.
3. **System action:** Validates that name and role are filled and that the email is valid and not already used.
4. **System action:** Creates the account without a password, sends a one-time setup link to the email, logs it, and shows "User created. Setup link sent to \[email\]."
5. **User action (new user):** Opens the link and sets a password using the same rules as 2.3. The account becomes Active.

### 6.2 Edit, deactivate, reactivate, or delete a user

1. **Edit:** The admin changes name, phone, or role and saves. A role change takes effect on the user's next request, because RBAC is checked on every call. Before and after values are logged.
2. **Deactivate:** The admin clicks Deactivate. The system shows "Deactivate J. Cruz? They'll be logged out everywhere and can't sign in. Their history stays in the audit log. You can reactivate later." The admin must type DEACTIVATE to confirm. The system revokes all of that user's sessions and sets the status to Deactivated. Their next login attempt sees the 403 message in 2.1.
3. **Reactivate:** The admin clicks Reactivate. The status returns to Active and the user can log in again.
4. **Delete:** The admin can delete an account that has no ledger, permit, or lease history. If history exists, the system offers Deactivate instead so records are kept.
5. **Unlock:** If an account is locked by too many failed logins, the admin sees an "Account locked" notification and can unlock it from the user's row.

### 6.3 Manage vendor records (Screens I and J, /admin/vendors)

1. **User action:** Opens Tenants & Vendors. The table shows vendor and ID, unit, permit status, balance, and account status. Search (by name, ID, or unit) waits 300 ms after typing before it runs. Status and Permit filters narrow the list.
2. **User action:** Clicks Add Vendor for a walk-in applicant. The system opens the same application form as 5.6, and the applicant must still pass verification (5.7) before the system assigns a Vendor ID (for example V-104).
3. **User action:** Opens a vendor row to see the Vendor Profile with tabs Overview, Lease, Permits, Ledger, and Activity. Summary cards show balance, permit status, and lease end date.
4. **User action:** Clicks Edit details when a vendor comes to the office to correct their details (business name, owner name, birthdate, ID type and number, registration number, TIN, email, mobile). Property Manager and System Admin only; a banned record cannot be edited. Every field stays required, a reason of at least 10 characters is required, and the same uniqueness and ban checks as the application run again ("Already registered to V-xxx."). The edit is logged with the old and new values and the reason, and the vendor is notified. If the business name or owner changed, the notice asks for an amended permit. Compliance can correct an open application's typed details the same way on the application review (5.7), and the automatic check runs again.
5. Contact details (email and phone) are masked for roles that do not need them.
6. **User action:** Clicks Deactivate to close a vendor record. The system asks for confirmation. A vendor with an active lease must have the assignment ended first (3.6).

### 6.4 Change system settings (Screen T, /admin/settings)

1. **User action:** Opens Settings. Tabs are General, Billing, Security, Notifications, and Backups.
2. **User action:** Changes values such as Max login attempts (5), Lockout minutes (15), Session idle timeout (15), Password minimum length (10), Rent due day (5), Late penalty (3%), and Grace days (5).
3. **System action:** Range-checks every value (for example, a lockout cannot be 0 minutes).
4. **User action:** Clicks Save changes.
5. **System action:** Asks the admin to enter their password again before saving.
6. **System action:** Saves the settings, logs each changed value with before and after, and applies the new values to the next login, next billing run, or next nightly check.

### 6.5 Audit log (Screen F, Audit log panel)

1. **System action:** Writes one entry for every login, logout, lockout, access denial, create, edit, deactivate, approval, rejection, charge, payment, adjustment, export, and settings change.
2. Each entry stores timestamp, actor, action (for example PAYMENT\_RECORDED or ACCESS\_DENIED), entity (for example V-101 or /admin/users), IP address, and result. Changes also store before and after values.
3. **User action (Admin):** Searches and filters the log by actor, action, entity, or date.
4. The audit log cannot be edited or deleted by anyone, including the System Administrator.

## 7. Vendor portal workflow

A vendor sees only their own unit, balance, permits, and notifications. The portal works on a phone (390 px wide) and on a desktop.

### 7.1 Vendor dashboard (Screen G, /portal)

1. **System action:** After login, loads the vendor's own data only, using the vendor ID stored in their session, not an ID from the page address.
2. The page shows:
   1. A greeting with business name and unit (for example "Welcome back, John's Coffee (Unit 104)").
   2. A Net outstanding card with the current balance and a View full ledger link.
   3. A Permit status card with the current status and a Manage compliance link.
   4. Recent notifications.
3. **System action:** Shows a red delinquent account banner with a View balance button only when the balance is above 0 and past its due date.
4. **System action:** Shows a yellow permit expiring banner when the permit expires in 30 days or less.

### 7.2 View my ledger (Vendor, My Ledger)

1. **User action:** Clicks View full ledger.
2. **System action:** Lists every charge, payment, and adjustment for this vendor in date order, with period, due date, amount, and running balance. Overdue charges are marked.
3. The vendor cannot add, edit, or delete anything here. Payments are recorded by the Finance Officer after the vendor pays the property office.

### 7.3 Upload or update my permit

The vendor follows 5.1. After submitting, the status card shows Pending Review until staff approve or reject it.

### 7.4 Notifications (Screen Z, /portal/notifications)

1. **User action:** Opens Notifications. Tabs are All, Unread (with count), Payments, and Permits.
2. Typical items: Payment overdue, Permit received, Permit rejected (with the reason), Rent charge posted, and Permit expiring.
3. **User action:** Clicks an item to open the related record, or clicks Mark all read.
4. **System action:** Overdue and rejected notices are also sent by email.

### 7.5 My profile and password (Screen AA, /portal/profile)

1. Business fields (business name, vendor ID, unit and floor, lease end) are read-only, with the note "Changes? Contact the property office."
2. **User action:** Edits Contact person and Phone (both required) and clicks Save. The change is logged.
3. **User action:** Changes their password as described in 2.4. Other devices are logged out.

### 7.6 What a vendor cannot do

1. Open any /admin page. The system returns the 403 page and logs ACCESS\_DENIED.
2. Change their balance, unit, lease dates, or business details.
3. See any other vendor's data, even by editing the page address.

## 8. Role dashboards, reports and read-only roles

Each staff role lands on its own dashboard, and the sidebar shows only that role's modules. Data a role cannot change is shown without action buttons.

### 8.1 System Administrator (Screen B, /admin)

1. **System action:** Loads four counts: Total units, Available, Pending permits, and Delinquent.
2. The page shows the space allocation grid, the pending compliance list, delinquent accounts, and recent audit activity.
3. **User action:** Starts any workflow from here using Add Unit or Generate Invoice, or by opening a list item.

### 8.2 Property Manager (Screen V, /pm)

1. **System action:** Loads Occupancy %, Leases ending, Non-compliant vendors, and Overdue total.
2. The page shows occupancy by floor, a compliance overview (Approved, Pending, Expired, Missing), quick reports, and "Vendors needing action" (expired permit plus overdue balance).
3. **User action:** Manages vendors, units, and leases (Sections 3 and 6.3). Finance figures are read-only.
4. **User action:** Clicks Export report to run a report (8.6).

### 8.3 Leasing Officer (Screen W, /leasing)

1. **System action:** Loads Available units, Assigned this month, and Ending in 60 days or less.
2. The page shows an availability map by floor and an Upcoming lease ends table with Renew and End buttons.
3. **User action:** Clicks New Assignment (3.4), Renew (3.5), or End (3.6). The conflict check runs on every assignment.
4. The Leasing Officer has no access to payments.

### 8.4 Finance Officer (Screen X, /finance)

1. **System action:** Loads Billed, Collected, and Outstanding for the current month, and the Delinquent count.
2. The page shows collections against billed for 6 months, aging buckets, and a table of vendors with balance, days overdue, and a Send notice button.
3. **User action:** Clicks Generate Invoices (4.2), Record Payment (4.4), or Send notice (4.6). Ledger changes happen only through charges, payments, and adjustments.

### 8.5 Compliance Officer (Screen Y, /compliance)

1. **System action:** Loads Pending, Expiring in 30 days, Expired, and Missing counts.
2. The page shows the review queue (oldest first, with waiting time) and an expiry calendar for the next three months.
3. **User action:** Clicks Review or Open review queue to run 5.2 to 5.4. This role can only approve or reject.

### 8.6 Reports (Screen R, /admin/reports)

1. **User action:** Opens Reports and picks a tab: Occupancy, Compliance, Outstanding balances, Transactions, or Lease expiries.
2. **User action:** Sets the date range and optional floor filter, then clicks Run.
3. **System action:** Returns only data the user's role may see, as a chart and a table (for example occupancy % by month and by floor).
4. **User action:** Clicks Export PDF or Export CSV.
5. **System action:** Allows 10 exports per hour per user. Each export is logged.

### 8.7 Phase 2 read-only roles

These accounts show a "Read-only" banner and have no edit controls. Every lookup and export is logged.

1. **Property Owner (Screen AD, /executive):** Sees occupancy, collection rate, compliance rate, outstanding total, revenue by month, occupancy trend, and top risks. Can Export PDF. Does not see tenant contact data or individual ledger entries.
2. **Internal Auditor (Screen AE, /audit):** Searches the full audit trail by actor, entity, reference, action, and date. Opening an entry shows the balance before and after the change. Can Export CSV, and each export is watermarked with the auditor's name and time. Cannot change any record.
3. **Facilities Officer (Screen AF, /facilities):** Sees units, floors, occupants, status, size, location, and utilities. Does not see balances, payments, or permits.
4. **Security / Front Desk (Screen AG, /frontdesk):**
   1. **User action:** Scans or types a vendor ID or unit and clicks Verify.
   2. **System action:** Shows business name, vendor ID, unit and floor, permit validity date, and "Access: allowed".
   3. If the vendor is not found or the permit is expired, shows "Not authorized. Contact the property office."
   4. Lookups are limited to 30 per minute and every lookup is logged.

## 9. Notifications, scheduled jobs and system states

The system sends reminders on a fixed schedule, and every screen handles empty, loading, offline, and error cases the same way.

### 9.1 Staff notifications (Screen S, /admin/notifications)

1. Tabs are All, Unread (with count), Permits, Payments, and Security.
2. Typical items: Permit expired (auto-flagged by the nightly check), New permit submitted, Account locked (5 failed logins), Payment logged, and Lease ending (in 60 days).
3. **User action:** Clicks an item to open its record, or clicks Mark all read.
4. Security alerts cannot be muted.

### 9.2 Scheduled jobs

| Job | When it runs | What it does |
| --- | --- | --- |
| Permit expiry check | Nightly, 2:00 AM | Sets expired permits to Expired, flags vendors, flags missing permits, posts a summary notification |
| Permit reminders | Nightly | Sends reminders 30, 7, and 1 days before a permit expires |
| Payment due reminder | Daily | Sends a reminder 3 days before each due date |
| Overdue and penalty check | Daily | Marks Pending Due after the due date, posts the 3% penalty and marks Delinquent after 5 grace days, sends overdue notices on day 1, 7, and 15 |
| Lease ending check | Daily | Moves leases ending in 60 days or less to the Ending tab and notifies leasing staff |
| Session cleanup | Continuous | Ends sessions after 15 minutes idle or 8 hours total |

Each job run is written to the audit log with its result.

### 9.3 Messages and feedback

1. **Toasts** appear at the bottom right, one per outcome. Success and info toasts close after 5 seconds. Error toasts stay until dismissed. Screen readers announce them (role="status" or role="alert").
2. **Inline field errors** appear under the field with an icon and say how to fix the value (for example "Enter a valid email, e.g. name@company.com").
3. **Unsaved changes:** If the user tries to leave a form with unsaved entries, the system asks "Leave this page? Your entries will be lost."
4. Message rule: say what happened, why, and what to do next. Never blame the user, never show technical error details, and never reveal whether an account exists.

### 9.4 Empty, loading and offline states

1. **Loading:** Tables and cards show grey skeleton bars until data arrives.
2. **Empty list:** Shows a short reason and one next step, for example "No units yet. Add your first commercial space to start assigning vendors." with an Add Unit button, or "All caught up. No permits waiting for review."
3. **No search results:** Shows "No results for "Unit 999". Check the unit number or clear filters." with a Clear filters button.
4. **Offline:** Shows the banner "You're offline. Changes can't be saved until you reconnect." Save buttons are disabled until the connection returns.

### 9.5 Error pages

| Code | When | Page shows | Next step |
| --- | --- | --- | --- |
| 403 | Role is not allowed to open the page or action | "You don't have access." The attempt was logged. | Go to my dashboard |
| 404 | Unit, vendor, or page was moved or archived | "Page not found." | Back to dashboard |
| 429 | More than 100 actions per minute, or login lockout | "Too many requests." with a countdown | Retry when the timer ends |
| 500 | Server error | "Something went wrong. Your data is safe." with a reference ID (for example RT-8F2A-91C4) | Try again, or quote the reference ID to the property office |

### 9.6 Live dates, day counts and elapsed time

1. **Rule:** RentTrack stores only fixed dates and timestamps (due date, recorded at, submitted at, lease end). It never stores a count such as "31 days late".
2. **System action (server):** Every count is computed when the data is read, using the current date in the Asia/Manila time zone. Example: days late = today minus the charge's due date, in calendar days. The database view v\_overdue does this for every unpaid charge.
3. **System action (browser):** Each screen recomputes its labels every 30 seconds while it is open, so a label that said "4 days late" yesterday says "5 days late" today without a refresh, and "Locked · 12 min left" counts down.
4. **Label formats:**
   1. Past events: just now, N min ago, N h ago, Yesterday, N days ago, then the date (for example Dec 1) after 7 days. Audit and login times show Today 8:01 AM, Yesterday 8:01 AM, or Dec 1, 8:01 AM.
   2. Overdue: N days late (1 day, 2 days). Badge color: orange for 1 to 15 days, red for more than 15.
   3. Deadlines: Ends in N days, Expiring in N days, Due in N days. When the date passes, the label changes to Ended, Expired, or Overdue by N days.
   4. Waiting time: Waiting N days for applications and permit reviews, with "overdue for review" after 3 days.
   5. Header date: the full current date, for example Thursday, December 10, 2026.
5. **System action (nightly job):** Status changes that depend on time (Pending Due, Delinquent, late penalties, Expired permits, Available soon units, closed dispute windows) are applied by the nightly job, so they are correct even when no one has the screen open.

## 10. Violations, penalties, suspension and error counters workflow

Each vendor has a violation counter covering the last 12 months. RentTrack records violations, recommends warnings, suspension, or termination as the count rises, and requires a staff member to confirm any suspension or ban. All thresholds below are defaults that the System Administrator can change in Settings, Violations tab.

### 10.1 Record a violation automatically

1. **System action (daily job):** Checks every vendor for these conditions:
   1. A charge is still unpaid after the 5 grace days and the late penalty was posted (counted once per vendor per billing month).
   2. A permit has been Expired for 7 days with no new upload.
   3. A vendor with an active lease has had no permit on file for 7 days.
2. **System action:** For each match, creates a violation record with type, date, related charge or permit, and status Active.
3. **System action:** Adds 1 to the vendor's violation counter, then runs the escalation check (10.4).

### 10.2 Record a violation manually

1. **User action (Property Manager or Compliance Officer):** Opens the Vendor Profile, Violations tab, and clicks **Record violation**.
2. **User action:** Chooses the type (for example Space misuse, Subleasing, or Safety rule), writes a description (required, at least 10 characters), and attaches a photo if available.
3. **System action:** Validates the form, saves the violation, adds 1 to the counter, logs the action, and runs the escalation check (10.4).

### 10.3 Escalating late payment penalties

1. **System action:** After the 5 grace days, posts a 3% penalty of the overdue amount.
2. **System action:** Every 30 days the balance stays unpaid, posts another 3% penalty on the remaining overdue amount.
3. **System action:** Each penalty is its own ledger line with the period and reason.
4. **User action (Finance Officer):** To waive a penalty, posts an adjustment that references it and gives a reason. The waiver is logged.

### 10.4 Escalation check

1. **System action:** Reads the vendor's active violation count (last 12 months, not counting violations under dispute).
2. **If the count is 1 (Warning):** Sends a written warning by notification and email.
3. **If the count is 2 (Final warning):** Sends a final warning. On the vendor's next login, the portal shows the warning with an **I acknowledge** button. The vendor cannot use the portal until they click it. The acknowledgment and its time are logged.
4. **If the count is 3 (Suspension recommended):** Sends a "Suspension recommended" alert to the Property Manager. Nothing changes for the vendor until a staff member confirms (10.5).
5. **If the count is 4, or any balance has been unpaid for 90 days (Termination recommended):** Sends a "Termination recommended" alert to the System Administrator (10.6).

### 10.5 Suspend a vendor

1. **User action (Property Manager):** Opens the alert or the Vendor Profile and clicks **Suspend**.
2. **System action:** Shows a confirmation that lists the violations and asks for a reason.
3. **User action:** Enters the reason and confirms.
4. **System action:** Sets the vendor status to Suspended. The vendor can still log in to view their ledger and upload a permit, but every other action is disabled. Front Desk Vendor Lookup now shows "Access: suspended". The vendor is notified by email. The action is logged.

### 10.6 Terminate and ban a vendor

1. **User action (System Administrator):** Opens the alert and clicks **Terminate**.
2. **System action:** Shows a confirmation listing the violations, the outstanding balance, and the lease that will end. The admin must type TERMINATE and give a reason.
3. **System action:** Ends the lease (same steps as 3.6), sets the unit to Available, deactivates the vendor's login, and marks the vendor Banned. The balance stays on the ledger.
4. **System action:** If anyone later tries to assign a Banned vendor to a unit, the system blocks it unless a System Administrator approves an override with a reason.

### 10.7 Lift a suspension

1. **System action:** When a suspended vendor's balance reaches ₱0.00 or a new permit is approved, shows a **Lift suspension** button to the Property Manager.
2. **User action:** Clicks it and confirms.
3. **System action:** Restores the vendor to Active, notifies them, and logs it. The violation counter is not reset.

### 10.8 Dispute a violation

1. **User action (Vendor):** Within 7 days, clicks **Dispute** on the violation in their portal (My Standing) and writes an explanation of at least 10 characters. They may attach proof (PDF, PNG or JPEG, up to 5 MB). If the vendor has a final warning, they must click I acknowledge first; acknowledging means they read the notice, not that they agree. Each violation can be disputed once, and the Dispute button disappears 7 days after the violation was recorded.
2. **System action:** Sets the violation to Under dispute, removes it from the active count while it is reviewed, and notifies the Property Manager.
3. **User action (Property Manager):** Chooses Uphold or Remove and writes a reason. The Property Manager is asked to decide within 7 days of the dispute; after that the Violations page shows the dispute as overdue for a decision.
4. **System action:** If upheld, the violation counts again and the escalation check runs. If removed, it is kept in history as Removed and never counts. The vendor is notified either way, and My Standing shows the decision and the Property Manager's reason under View my dispute.

### 10.9 Error and conflict counters

1. **System action:** Every blocked conflict and every error adds 1 to a counter and writes an audit log entry.

| Counter | Threshold | System action at the threshold |
| --- | --- | --- |
| Failed logins per email and IP | 5 in 15 minutes | Locks the account for 15 minutes and alerts the System Administrator |
| Rejected permits per vendor | 3 in a row | Flags the vendor for an in-person check at the office |
| Permit uploads per vendor | 10 in 1 hour | Blocks uploads for the rest of the hour |
| Duplicate payment attempts | Each attempt | Blocks the entry and alerts the Finance Officer |
| Unit assignment conflicts | Each attempt | Blocks the assignment and lists the unit as contested |
| Access denied (403) per user | 5 in 1 day | Sends a security alert to the System Administrator |
| Server errors (500) | More than 10 in 1 hour | Sends a security alert to the System Administrator |

2. **System action:** Shows today's totals on the Admin Dashboard **System health** card. Each number links to the matching audit log entries.
3. Counters for failed logins and uploads reset after their time window. All other counters keep their history for reports.

### 10.10 Ban enforcement

1. **System action on ban (10.6):** Revokes every session and token for the vendor's login, sets the account to Banned, and saves a ban record with the ID number, TIN, registration number, owner name and birthdate, email, and mobile number.
2. **Login attempt:** Returns HTTP 403 with "This account is no longer active. Contact the property office." The reason is not shown. The attempt is logged and counted.
3. **Password reset request:** No link is sent. The screen shows the same general message as for any email (2.2).
4. **New application (5.8):**
   1. A match on ID number, TIN, or DTI, SEC, or CDA registration number blocks the application. Its status becomes Blocked, Matches a banned vendor, and only a System Administrator override can reopen it.
   2. A match on owner name plus birthdate, email, or mobile number flags the application for manual review only, because common names can belong to different people.
5. **Unit assignment:** Banned vendors are excluded from the vendor list in 3.4 and blocked on the server if sent directly.
6. **Lift a ban:** Only the System Administrator can lift it, with a reason. The person must apply and pass verification again. The action is logged.
7. **Staff accounts:** A deactivated staff email cannot be reused for a new account. The System Administrator must reactivate the original account instead.

### 10.11 Registry check on application (one registration per business)

1. In step 2 of the application, each time the applicant leaves the business name, TIN, ID number or registration number field, the system normalizes the value (lower case, spaces, dashes, dots and apostrophes removed).
2. It compares the value against two lists: registered vendors and banned vendors.
3. If the value matches a banned vendor, the system shows the generic message "We can't accept this online. Please visit the property office with your valid ID." under the TIN, ID number and registration number fields, marks the application as blocked and disables Continue. The word banned is not shown to the applicant.
4. If the value matches a registered vendor, the field shows that the detail is already registered and tells the applicant to log in instead. Continue stays disabled until the field is changed.
5. If there is no match, the field shows "Not registered yet" (or "Name available" for the business name).
6. On submit, the server runs the same check again, so the result does not depend on the browser.
7. The Applications queue shows the result in the Registry check column: New, no match; Possible duplicate (same name and birthdate as an existing record, for staff to decide); Banned, matches the vendor ID; Registered, with the new vendor ID once verified; Not registered, rejected.
8. When an application is verified, the vendor record is created with the Registered label and its TIN, ID number and registration number are locked to that record. When a vendor is terminated, the label changes to Banned and the same details move to the banned list.

### 10.12 Permit ownership check

1. On the permit upload form the vendor chooses the permit type (new, renewal, amended, special) and types the business name and owner name exactly as printed on the permit.
2. The form compares both names with the verified account after normalizing them. A mismatch shows an error under that field and the form does not submit.
3. The form shows a note at the top: the office only accepts a permit issued to the verified business and owner.
4. When reviewing, staff confirm that the names on the scan match the account (checklist item) before approving. If not, they reject with the reason "Permit is not issued to this business or owner".
5. If the business name or owner legally changed, staff update the account first, then the vendor uploads an amended permit.

### 10.13 What each side sees

1. Every status change writes one audit entry and sends one notification to the vendor.
2. The staff side always shows the internal reason and the record labels (Registered, Banned, standing level).
3. The vendor side shows the result, the reason chosen from the preset list, and the next action available (re-upload, resubmit, acknowledge, dispute, upload proof).
4. Internal details stay on the staff side: banned matches, duplicate suspicions and staff notes are never shown to applicants or vendors.
5. The design canvas board "Staff view vs vendor view" pairs both screens for all 19 events: application submitted, already registered, banned match, documents sent back, verified, rejected, permit approved, permit rejected for wrong owner, permit expiring and expired, violations 1 to 3, suspended, suspension lifted, terminated and banned, dispute filed, proof accepted, proof rejected and reservation lapsed.

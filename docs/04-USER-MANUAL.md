<!-- Exported from the RentTrack User Manual doc on 2026-12-10. Explains the purpose of each feature. For exact behaviour use 03-SYSTEM-WORKFLOW.md. -->

# RentTrack User Manual

Dec 10, 2026 · @Kenken

## 1. About RentTrack

RentTrack is a web application that helps a property office manage its commercial spaces, the vendors who rent them, what each vendor owes, and whether each vendor's business permit is valid. It replaces paper logbooks and spreadsheets with one shared system that every staff member and vendor can open from a computer or phone.

RentTrack is built for one property and the one office that manages it, such as a single commercial center or public market. It is not a listing site for many landlords. Every unit, vendor, and staff account belongs to that one property.

### 1.1 What RentTrack does

- **Space allocation:** Shows which units are available or occupied and lets staff assign a vendor to a unit.
- **Ledger and billing:** Keeps a record of every rent charge, due, and payment for each vendor, and shows who is behind on payments.
- **Permit compliance:** Lets vendors upload their business permit, lets staff approve or reject it, and warns everyone before a permit expires.
- **User and security management:** Controls who can log in and what each person can see or change, and records every action in an audit log.

### 1.2 Who uses RentTrack

| User | What they use RentTrack for |
| --- | --- |
| System Administrator | Manages user accounts, system settings, and has access to every feature |
| Property Manager | Oversees vendors, units, and leases for the whole property |
| Leasing Officer | Assigns vendors to units and handles lease renewals and endings |
| Finance Officer | Posts charges, generates monthly invoices, and records payments |
| Compliance Officer | Verifies vendor applications and identity documents, and approves or rejects business permits |
| Vendor / Tenant | Views their own balance, uploads their permit, and reads notices from the office |
| Property Owner (Phase 2) | Views a read-only summary of occupancy, collections, and compliance |
| Internal Auditor (Phase 2) | Views the full history of changes without being able to edit anything |
| Facilities Officer (Phase 2) | Views unit and occupant information for maintenance work |
| Security / Front Desk (Phase 2) | Checks if a vendor is registered and has a valid permit |

### 1.3 Things to know before you start

- You only see the menus and buttons your role is allowed to use. If something is missing, your role does not have access to it.
- Vendors can only see their own records.
- Payment and charge records are never deleted. If a mistake is made, it is corrected with a separate adjustment entry.
- Important actions such as rejecting a permit or deactivating a user always ask you to confirm first.
- Every action is recorded with your name and the time it happened.

## 2. Getting started

### 2.1 Logging in

**Purpose:** Confirms who you are and opens the dashboard for your role.

1. Open the RentTrack website.
2. Enter your email address and password.
3. Tick **Remember me** if you are on your own device.
4. Click **Log in**. You are taken to your role's home page.

If you type the wrong password 5 times within 15 minutes, your account is paused for 15 minutes to protect it. You can wait, or reset your password instead.

### 2.2 Forgot password

**Purpose:** Lets you set a new password if you cannot remember yours.

1. Click **Forgot password?** on the login page.
2. Enter your email and click **Send reset link**.
3. Open the email and click the link within 30 minutes. The link works only once.
4. Enter a new password and confirm it.

A password must have at least 10 characters, upper and lowercase letters, a number, and a symbol. The page shows a checklist so you can see which rules are met.

### 2.3 My Profile

**Purpose:** Lets you update your own contact details and change your password.

- Change your name or phone number and click **Save**.
- Change your password by entering your current password and the new one twice. After the change, you are logged out on all other devices.
- **Active sessions** shows where you are logged in. Click **Log out all** if you used a shared or lost device.

### 2.4 Automatic logout

**Purpose:** Protects your account if you leave the computer unattended.

After 13 minutes without activity, RentTrack asks "Still there?" Click **Stay signed in** to continue. If you do nothing for 2 more minutes, you are logged out. You are also logged out 8 hours after logging in.

### 2.5 Logging out

**Purpose:** Ends your session so no one else can use your account on that device.

1. Click your name in the top right corner.
2. Click **Log out**, then confirm.
3. Tick **Log out of all devices** if you want to end every session.

## 3. Admin features: spaces, leases and vendors

### 3.1 Admin Dashboard

**Purpose:** Gives a quick picture of the property the moment you log in.

The top cards show the total number of units, how many are available, how many permits are waiting for review, and how many vendors are behind on payments. Below them you will see the space grid, the list of permits to review, delinquent accounts, and recent activity. Use **Add Unit** or **Generate Invoice** to start common tasks.

### 3.2 Space Allocation

**Purpose:** Shows every unit as a card so you can see at a glance which spaces are free and which are taken.

- Green cards are **Available**. Red cards are **Occupied**.
- Use the **Floor** filter or the search box to find a unit.
- Click **Assign Vendor** on an available unit to rent it out.
- If two people try to assign the same unit at the same time, RentTrack only accepts the first and tells the second person to pick another unit.

### 3.3 Add or Edit Unit

**Purpose:** Creates or updates the record of a rentable space.

Each unit has a unit code, floor, size in square meters, monthly base rent, location, status, and type (for example a stall). The unit code must be unique, and the size and rent must be more than zero.

### 3.4 Unit Detail

**Purpose:** Shows everything about one space, including who has rented it before.

The page lists the size, rent, status, current tenant, and location, plus an **Occupancy history** of past tenants with their dates and why they left. History is never erased. A unit can only be **archived** (removed from the grid) when no one is renting it.

### 3.5 Leases and Assignments

**Purpose:** Keeps track of which vendor rents which unit, and for how long.

- The tabs show **Active** leases, leases **Ending in 60 days or less**, and **Ended** leases.
- Open a lease to see the vendor, unit, start and end dates, rent, deposit, and a timeline of changes.
- Click **Renew** to extend a lease.
- A unit can only have one active lease at a time, and lease dates cannot overlap.

### 3.6 End Assignment

**Purpose:** Closes a lease when a vendor leaves and frees the unit for someone else.

You choose the date the lease ends and the reason (for example Lease ended or Non-payment). The unit becomes available on that date. Any unpaid balance stays on the vendor's ledger, and RentTrack warns you if there is one.

### 3.7 Tenants and Vendors

**Purpose:** Lists every vendor with their unit, permit status, balance, and account status in one table.

- Search by name, vendor ID, or unit, and filter by status or permit.
- Click **Add Vendor** to register a walk-in applicant. Most vendors apply online instead (see 5.4). Either way, the same identity and business documents must be uploaded and verified before RentTrack gives the vendor an ID such as V-104 and allows a unit to be assigned.
- Click a row to open the **Vendor Profile**, which has tabs for Overview, Lease, Permits, Ledger, and Activity.
- Contact details are partly hidden from roles that do not need them.

## 4. Billing features: charges, payments and reports

### 4.1 Ledger and Billing

**Purpose:** Shows how much each vendor owes and whether they are up to date.

The table lists every vendor with their unit, balance, and status: **Up to date**, **Pending Due**, or **Delinquent**. Delinquent rows are shaded red. Open a vendor to see every charge, payment, and adjustment in date order with a running balance. Roles that can only view the ledger see a "Read-only view" banner and no action buttons.

### 4.2 Rent and Dues

**Purpose:** Shows all charges for one billing month and lets you add a charge.

- Use the arrows to switch the billing period.
- The top cards show the total billed, collected, and outstanding for that month.
- Click **Add Charge** to post a one-time charge such as utilities or a late penalty. You choose the vendor, charge type, amount, period, and due date.
- RentTrack blocks the same type of charge from being added twice to the same vendor in the same month.

### 4.3 Generate Invoices

**Purpose:** Posts the monthly rent for every active vendor in one step instead of one by one.

1. Choose the billing month.
2. Review the list of vendors and their totals. Untick anyone you want to leave out. Vendors whose lease has ended are skipped automatically.
3. Confirm to post the invoices.

If you run the same month again by mistake, RentTrack skips any vendor who was already billed, so no one is charged twice.

### 4.4 Record Payment

**Purpose:** Records money a vendor has paid to the property office so their balance goes down.

Select the vendor, then enter the amount, the date paid, and the reference number from the receipt. The amount must be more than zero, the date cannot be in the future, and each reference number can only be used once. After saving, RentTrack shows the vendor's new balance. When a balance reaches zero, the vendor's status changes to **Up to date**.

### 4.5 Payments

**Purpose:** Lists every payment and adjustment that has been recorded, for checking and exporting.

Search by vendor or reference number and filter by date. Payments cannot be edited or deleted. To fix a mistake, post a **reversal adjustment** with a reason. The original entry and the correction both stay on record.

### 4.6 Late payments and penalties

**Purpose:** Reminds vendors to pay and marks overdue accounts automatically, so staff do not have to track due dates by hand.

- Rent is due on the 5th of each month.
- Vendors get a reminder 3 days before the due date.
- After the due date, the vendor is marked **Pending Due**.
- After 5 grace days, a 3% late penalty is added and the vendor is marked **Delinquent**.
- Overdue reminders are sent on the 1st, 7th, and 15th day late.

These amounts and dates can be changed in System Settings.

### 4.7 Reports

**Purpose:** Turns RentTrack's records into summaries you can share or print.

Choose a report (Occupancy, Compliance, Outstanding balances, Transactions, or Lease expiries), set the date range and floor, and click **Run**. Click **Export PDF** or **Export CSV** to download it. Each person can export up to 10 reports per hour, and you only see data your role is allowed to see.

### 4.8 Unit reservations (holds)

**Purpose:** Holds a unit for a newly verified vendor for a short time, and frees it for someone else if they don't pay.

- After a vendor is verified and picks a unit, the Leasing Officer reserves it. The unit shows as **Reserved** on the public units page, and no one else can be assigned to it.
- The vendor has **3 days** to pay the reservation fee (one month of rent, later credited to the deposit) and upload proof of payment. Their portal shows a live countdown.
- If staff accept the proof, the reservation is **Confirmed** and the lease signing is scheduled.
- While a proof is waiting for review, the hold is **paused**, so the vendor doesn't lose the unit because staff haven't checked it yet.
- If the time runs out with no accepted proof, the hold is **released** automatically. The unit becomes Available again, and the vendor and leasing staff are notified. The vendor can ask for a new reservation if the unit is still free.

### 4.9 Proof of payment

**Purpose:** RentTrack does not process payments online. Vendors pay at the property office or by bank deposit, then upload the receipt so staff can confirm it and post it to the ledger.

**Vendor side (Payments & Proofs):**

1. Choose what the payment is for (reservation fee, a month's rent, or another charge).
2. Enter the amount, the date paid, and the receipt or deposit reference number exactly as printed.
3. Attach a photo or scan of the receipt (PDF, PNG, or JPEG, 5 MB or less).
4. Every field is checked as you type, and **Submit for review** unlocks only when all of them are correct. For example, a reservation fee must be exactly the required amount, the date can't be in the future, and a reference you already sent is refused.
5. Your submissions list shows each proof as **Pending review**, **Accepted**, or **Rejected** with the reason. If one is rejected, fix the problem and submit a new proof.

**Staff side (Payment Proofs & Reservations):**

1. The Finance Officer opens the queue. Each proof shows the vendor, what it's for, the amount, when it was sent, and the receipt preview.
2. RentTrack reads the receipt and compares the amount, date, reference, and payer with what the vendor typed. It also checks that the reference has never been posted before.
3. **Accept and post to ledger** records the payment with the receipt's reference and updates the balance. For a reservation fee, it also confirms the reservation.
4. **Reject** requires a preset reason: Amount doesn't match the receipt; Receipt is blurry or cut off; Reference already used; Date doesn't match the receipt; Not a receipt from the property office or its bank account; or Other with a note.
5. The **Unit holds** table shows each reserved unit, when the hold ends, the time left, and whether it is waiting, paused for review, confirmed, or released.

## 5. Compliance features: vendor verification and business permits

### 5.1 Permit statuses

**Purpose:** Tells everyone at a glance where each vendor's permit stands.

| Status | Meaning |
| --- | --- |
| Missing | The vendor has no permit on file |
| Pending Review | The vendor uploaded a permit and staff have not checked it yet |
| Approved | Staff checked the permit and it is valid |
| Expiring | The approved permit expires in 30 days or less |
| Expired | The permit's expiration date has passed |
| Rejected | Staff found a problem and the vendor must upload a new file |

### 5.2 Compliance Review

**Purpose:** Lets staff check uploaded permits and decide whether to accept them.

- The **Pending** tab lists permits waiting for review, oldest first, with how long each has waited.
- Click a permit to open a preview of the document beside the list.
- Compare the business name and expiration date on the document with the vendor's record.
- Click **Approve** if everything matches. The vendor is notified by email.
- Click **Reject** if the file is unclear or wrong. You must write a reason of at least 10 characters, which is sent to the vendor so they know what to fix.

### 5.3 Expiry tracking

**Purpose:** Catches permits before and when they expire, without anyone checking dates by hand.

Every night RentTrack checks all permit dates. It reminds vendors 30, 7, and 1 days before their permit expires. When a permit expires, the vendor is flagged automatically and appears on the Compliance Dashboard and the Property Manager's "Vendors needing action" list. Vendors renting a unit with no permit on file are flagged as **Missing Permit**.

### 5.4 Applying to become a vendor

**Purpose:** Makes sure every business renting a space is a real, registered business run by a real, identified person before it is given a unit.

1. The applicant opens the RentTrack website and clicks **Apply as a vendor**.
2. They create an account: email (typed twice), mobile number, and a password that meets the password rules.
3. RentTrack checks the format of each field as they type. It does not send a verification link or SMS code, since those need a paid service. The compliance officer confirms the contact details during review.
4. They fill in the owner's full name, birthdate, and home address, and the business name, business type, TIN, and the kind of space they want.
5. They upload the required documents (table below).
6. They read the privacy notice and tick the consent box.
7. They click **Submit application**. RentTrack gives them a reference number, such as APP-2026-0147, to track their application.

| Requirement | Who submits it | What staff check |
| --- | --- | --- |
| Valid government-issued ID, photographed with the camera in two steps: front, then back (for example PhilSys National ID, passport, driver's license, UMID, or PRC ID) | Business owner | Clear photo, name and birthdate match the application, not expired |
| Selfie (face only), taken with the camera in the browser | Business owner | The face matches the ID photo |
| DTI Certificate of Business Name Registration (sole proprietor), SEC registration (partnership or corporation), or CDA registration (cooperative) | All applicants | Business name and owner match the application |
| BIR Certificate of Registration (Form 2303) | Optional | TIN and business name match |
| Barangay Business Clearance | Optional | Issued for the current year |
| Mayor's or Business Permit | All applicants | Business name matches, not expired, expiration date recorded. A new business that cannot get a permit until it has a lease may upload it within 30 days of a conditional assignment (see 5.10) |
| Sanitary Permit | Food businesses only | Not expired |

Each file must be a PDF, PNG, or JPEG no larger than 5 MB. RentTrack shows a checklist so the applicant can see which documents are still missing. Only the business owner can apply; a representative cannot apply on the owner's behalf.

### 5.5 Verification statuses

| Status | Meaning |
| --- | --- |
| Pending Verification | The application was submitted and is waiting for review |
| More Info Needed | Staff asked the applicant to fix or add a document |
| Verified | Identity and business documents were checked and accepted. The applicant is now a vendor and can be assigned a unit |
| Rejected | The application was turned down. The reason is shown to the applicant |
| Re-verification Needed | An ID or registration document expired, or the owner or business details changed |
| Banned | The person or business was terminated before and cannot be verified again without administrator approval |

### 5.6 Reviewing an application

**Purpose:** Lets the Compliance Officer confirm each document before the vendor gets access to a space.

- Open **Applications** from the sidebar. Applications are listed oldest first.
- Open one to see each uploaded document next to a checklist. Tick each item as you confirm it, for example "Name on ID matches DTI certificate" or "Selfie matches ID photo".
- Click **Request more info** if a document is unclear or missing, and say what to fix. The applicant is notified and can upload a replacement.
- Click **Reject** if the documents are fake, do not match, or the business is not eligible. A reason is required.
- Click **Verify** when every item is checked. RentTrack turns the application into a vendor record with a vendor ID, marks the identity as **Verified**, records the business permit as **Approved**, and emails the vendor.

### 5.7 Duplicate and ban check

**Purpose:** Stops the same person or business from registering twice, and stops banned vendors from coming back under a new account.

When an application is submitted, RentTrack compares the TIN, ID number, owner name and birthdate, email, and mobile number with every existing and banned vendor. If anything matches, the application is marked **Possible duplicate** or **Matches a banned vendor**, and the reviewer sees the matching record before deciding.

### 5.8 Keeping identity records up to date

**Purpose:** Keeps every vendor's identity and registration valid for as long as they rent a space, not only on the day they applied.

- RentTrack stores the expiration date of every document, not only the business permit.
- 30 days before an ID, Sanitary Permit, or Barangay Clearance expires, the vendor is reminded to upload a new one.
- If the owner, business name, or TIN changes, the vendor must submit updated documents, and their status becomes **Re-verification Needed** until staff approve them.
- Each vendor's **Verification history** shows who checked each document, when, and what was decided.

### 5.9 Privacy of identity documents

**Purpose:** Protects vendors' personal information as required by the Data Privacy Act of 2012.

- Only the Compliance Officer and System Administrator can open ID images and selfies. Other staff see only the verification status.
- ID numbers and TINs are partly hidden on screen (for example •••• •••• 4421).
- Documents are stored privately and every time someone opens one, it is recorded in the audit log.
- Documents from rejected applications are deleted after a set retention period. The System Administrator sets this period in Settings.

### 5.10 Kinds of business permits

**Purpose:** Vendors do not all hold the same kind of permit, so RentTrack asks which kind they are submitting and checks it against the right rules.

When uploading a permit, the vendor picks one of these from a **Permit type** list:

| Permit type | When it is used | How RentTrack treats it |
| --- | --- | --- |
| New Business Permit | The business is registering with the city for the first time, or at this property for the first time | Accepted for a regular lease. The business address on the permit must be the property and unit |
| Renewal Business Permit | The business already had a permit and renewed it for the new year | Replaces the old permit. The new expiration date restarts the expiry reminders |
| Special or Temporary Permit | Short-term selling such as a bazaar, a seasonal stall, or an event | Allowed only for short-term leases. The lease cannot run past the permit's end date |
| Amended Permit | The business name, owner, or line of business changed | Triggers re-verification of the vendor's documents |

**Awaiting permit:** Many city offices ask for a contract of lease before they issue a permit for a new location. So a verified new vendor can be given a **conditional assignment**. The lease is signed and the unit is reserved, but the vendor's permit status shows **Awaiting Permit** and they have 30 days to upload a New Business Permit for that unit. Until then, Front Desk Vendor Lookup shows "Access: setup only" and the vendor cannot open for business. If 30 days pass with no permit, it counts as a violation.

Some businesses also need supporting clearances. Food businesses must upload a Sanitary Permit, and the System Administrator can mark other clearances as required in Settings, for example a Fire Safety Inspection Certificate.

### 5.11 How staff validate a business permit

**Purpose:** Gives the Compliance Officer the same checks to follow every time, so permits are judged fairly and fakes are caught.

RentTrack shows the uploaded permit next to the vendor's record and this checklist. Every item must be ticked before **Approve** works:

1. **Right type:** The permit type the vendor picked matches what the document says (new, renewal, special, or amended).
2. **Right issuer:** The permit is issued by the city where the property is, and shows the official seal and signature.
3. **Right business:** The business name and owner match the vendor's DTI, SEC, or CDA registration and their verified ID.
4. **Right place:** The business address on the permit is the property and the vendor's unit. A special permit must name the event or location.
5. **Right line of business:** What the permit allows (for example food service or retail) matches what the vendor sells in the unit.
6. **Still valid:** The permit is for the current period and is not expired. The Compliance Officer types the permit number and the expiration date exactly as printed. If the date differs from what the vendor entered, RentTrack highlights it.
7. **Real document:** The image is clear and shows no signs of editing. If the permit has a QR code or verification number, the officer checks it with the city's business permit office. If they cannot confirm it yet, they click **Mark for city verification**, which keeps the permit Pending Review.
8. **Not reused:** RentTrack warns if the same permit number is already on file for another vendor.

The decision is then **Approve**, **Request more info**, or **Reject**, each with a reason when it is not an approval. RentTrack saves the checklist, the officer's name, and the time, so anyone can see later why a permit was accepted.

### 5.12 Field checks while applying

**Purpose:** Catches mistakes while the applicant is typing, so applications arrive complete and correct.

- Every required field is marked with a red asterisk.
- Each field is checked as soon as the applicant types in it. A red message under the field says what is wrong and how to fix it. A green message confirms the field is correct.
- The **Continue** and **Submit application** buttons stay locked until every field on that step is correct. Next to the button, RentTrack shows how many items are left, with a **Show me** link that highlights them.
- Each uploaded file is checked right away for type (PDF, PNG, or JPEG) and size (5 MB or less). A failed upload shows the reason and a **Try again** button.

| Field | Rule | Example message |
| --- | --- | --- |
| Email | Valid format, typed twice, not already registered | Enter a valid email, e.g. name@business.ph |
| Mobile | 11 digits starting with 09 | Use an 11-digit number starting with 09 |
| Full name | First and last name, letters only | Enter at least your first and last name |
| Birthdate | Owner must be 18 or older | The business owner must be at least 18 years old |
| Address | Street, barangay, and city | Include street, barangay and city |
| ID number, registration number | Required, typed as printed | That looks too short. Type it exactly as printed |
| TIN | 9 or 12 digits | TIN must be 9 or 12 digits, e.g. 123-456-789-000 |
| Preferred unit | One available unit | Choose the unit you want to rent |
| Permit number and expiration | Required unless the permit will follow; date must be in the future | This permit is expired. Upload a current permit |
| Uploads | PDF, PNG, or JPEG, 5 MB or less | BIR\_2303\_scan.pdf is 7.2 MB. The limit is 5 MB |
| Consent | Must be ticked | Tick the box to give consent |

### 5.13 Automatic matching

**Purpose:** Saves staff from comparing every document by hand, and shows them exactly where the details disagree.

When a file is uploaded, RentTrack reads the text on it, and any QR code, and pulls out names, numbers, and dates. It compares each one with what the applicant typed and shows the reviewer a table: field, what the applicant typed, what the document says, and the result.

| Result | Meaning | Can the document be accepted? |
| --- | --- | --- |
| Match | Same value. Names score 90% or more similar after ignoring case, punctuation, and a middle initial versus a full middle name | Yes |
| Check | Partly the same (75 to 89% similar), for example an address missing the zone number | Yes, after the reviewer looks |
| Mismatch | Different value, or a number that is not exactly the same | No |
| Couldn't read | The text was blurry, dark, or cut off | No |

ID numbers, TINs, registration numbers, and permit numbers must match exactly, ignoring spaces and dashes. Dates must be equal, and an expired date is flagged even when it matches. Automatic matching only helps the reviewer: a staff member still decides every document, and things the system cannot judge (such as whether the selfie matches the ID photo, or whether a seal looks genuine) stay as staff checks.

### 5.14 Results for each document, and resubmitting

**Purpose:** Lets an applicant fix only what is wrong, instead of starting over.

1. The reviewer decides each document: **Accept document**, or **Needs fix** with one or more preset reasons. Accept is locked if a field is a mismatch or could not be read.
2. Preset reasons: Photo is blurry or too dark; Part of the document is cut off; Document is expired; Name doesn't match your ID; Business name doesn't match your registration; Number doesn't match what you typed; Wrong document uploaded; Selfie doesn't match the ID photo; Document appears edited; Other (a note is then required).
3. When every document is decided, the reviewer clicks **Send back for fixes**, or **Verify applicant** if every document is accepted.
4. The applicant gets an in-app notice and an email, and the **Track my application** page shows each document as Accepted (with a green confirmation) or Needs fix (with the reasons and the staff note).
5. The applicant uploads a new file for each item that needs fixing. RentTrack reads it right away and tells them if it still cannot be read, so they can try again before resubmitting.
6. **Resubmit for review** unlocks only when every item marked Needs fix has a new file. Accepted documents stay accepted.
7. If the whole application is rejected, the reviewer picks a preset reason (for example Documents appear fake or edited, or Identity could not be confirmed). The applicant sees the reason and can start a new application. Their confirmed email and mobile number are kept. Only a banned match stops them from applying again online.

### 5.15 Viewing available units

**Purpose:** Lets anyone see which spaces are open before applying.

The public **Available units** page shows a floor plan for each floor. Each unit is colored by status: green for Available, amber for Available soon (the current lease ends within 60 days), and gray for Occupied. Clicking a unit shows its size, monthly rent, deposit, location, and when it becomes available, with an **Apply for this unit** button. Tenants' names and balances are never shown to the public.

## 6. Users, settings and audit log

These features are for the System Administrator only.

### 6.1 User Management

**Purpose:** Controls who can log in to RentTrack and what role they have.

- Click **Add User**, enter the person's name, email, and role, and save. RentTrack emails them a link to set their own password.
- Click a user to change their details or role. A role change applies immediately.
- Click **Deactivate** to stop someone from logging in, for example when they leave. You must type DEACTIVATE to confirm. Their history is kept, and you can reactivate them later.
- If an account is locked after too many wrong passwords, you can unlock it from here.

### 6.2 System Settings

**Purpose:** Lets the administrator adjust the rules RentTrack follows without changing the program.

| Tab | What you can set |
| --- | --- |
| Security | Login attempts before lockout, lockout length, idle timeout, minimum password length |
| Billing | Rent due day, late penalty percentage, grace days |
| Notifications | When reminders are sent |
| General and Backups | Property details and backup schedule |

RentTrack asks for your password again before saving, and every change is recorded.

### 6.3 Audit Log

**Purpose:** Keeps a permanent record of who did what and when, so any change can be traced.

Each entry shows the time, the person, the action, the record affected, and the result. You can search by person, action, record, or date. No one can edit or delete the audit log.

## 7. Vendor portal

The vendor portal is the part of RentTrack that vendors use. It works on a phone or a computer, and it only shows the vendor's own information.

### 7.1 Vendor Dashboard

**Purpose:** Shows a vendor what they owe and whether their permit is in order, as soon as they log in.

- **Net outstanding** shows your current balance. Click **View full ledger** for the details.
- **Permit status** shows whether your permit is pending, approved, expiring, or expired. Click **Manage compliance** to upload a new one.
- A red banner appears if you have an overdue balance. A yellow banner appears if your permit expires within 30 days.

### 7.2 My Ledger

**Purpose:** Lets vendors check every rent charge and payment on their account.

You can see each charge, the month it is for, when it is due, each payment the office recorded, and your running balance. You cannot change anything here. If something looks wrong, contact the property office.

### 7.3 Permit Compliance

**Purpose:** Lets vendors send their business permit to the office without visiting in person.

1. Click the upload area or drag your file onto it. Use a PDF, PNG, or JPEG file no larger than 5 MB.
2. Enter the permit's expiration date. It must be a future date.
3. Click **Submit for Review**.

Your status changes to **Pending Review** until staff check it. If it is rejected, you will see the reason and can upload a clearer or correct file. Your older permits stay listed under **Document history**.

### 7.4 Notifications

**Purpose:** Keeps vendors informed about charges, payments, and their permit.

You will see messages such as Rent charge posted, Payment overdue, Permit received, Permit rejected, and Permit expiring. Overdue and rejection notices are also sent by email. Click **Mark all read** to clear the unread count.

### 7.5 My Profile

**Purpose:** Lets vendors keep their contact details current and change their password.

You can update the contact person and phone number. Your business name, vendor ID, unit, and lease dates can only be changed by the property office. To correct your business name, owner name, birthdate, ID, registration number, TIN, email or mobile, visit the office with your valid ID and documents; staff use Edit details, record the reason, and you get a notice when it is done.

## 8. Role dashboards and read-only views

**Purpose:** Each staff member lands on a home page built around their own job, showing only the information and buttons they need.

| Dashboard | Who uses it | What it helps with |
| --- | --- | --- |
| Property Overview | Property Manager | Occupancy by floor, leases ending, vendors with expired permits or overdue balances, quick reports |
| Leasing Dashboard | Leasing Officer | Available units, new assignments this month, leases ending soon with Renew and End buttons |
| Finance Dashboard | Finance Officer | Amount billed, collected, and outstanding, collections over 6 months, overdue vendors by age, Send notice button |
| Compliance Dashboard | Compliance Officer | Permits pending, expiring, expired, and missing, the review queue, an expiry calendar |
| Executive Summary (Phase 2) | Property Owner | Read-only totals for occupancy, collection rate, compliance rate, and revenue, with a PDF export |
| Audit Trail (Phase 2) | Internal Auditor | Read-only search of every change, showing the balance before and after, with a CSV export |
| Assigned Spaces (Phase 2) | Facilities Officer | Read-only list of units, occupants, size, location, and utilities for maintenance |
| Vendor Lookup (Phase 2) | Security / Front Desk | Type or scan a vendor ID to confirm the vendor is registered and their permit is valid |

Read-only views show a lock banner at the top and have no edit buttons.

## 9. Notifications, messages and troubleshooting

### 9.1 Staff Notifications

**Purpose:** Brings items that need attention to staff instead of making them search for them.

The bell icon in the top bar shows a red dot when there is something new. Messages include new permits to review, expired permits, locked accounts, recorded payments, and leases ending within 60 days. Click a message to open the related record. Security alerts cannot be turned off.

### 9.2 On-screen messages

**Purpose:** Tells you right away whether an action worked.

- **Green messages** confirm that something was saved.
- **Red messages** explain what went wrong and what to do next. They stay on screen until you close them.
- **Yellow messages** are warnings, such as a permit about to expire or a session about to time out.
- **Blue messages** are general information.
- Red text under a form field explains how to fix that field.

### 9.3 Troubleshooting

| What you see | What it means | What to do |
| --- | --- | --- |
| "Invalid email or password" | The email or password is wrong | Check your typing, or use Forgot password |
| "Too many login attempts" | 5 wrong passwords in 15 minutes | Wait for the timer to finish, or reset your password |
| "Account deactivated" | An administrator turned off your account | Contact the property office |
| "This link is no longer valid" | The reset link expired or was already used | Request a new link |
| "You don't have access" | Your role cannot open that page | Click Go to my dashboard |
| "Unit already occupied" | Someone else assigned the unit first | Refresh and choose another unit |
| "Duplicate payment blocked" | That reference number was already recorded | Check the receipt, or look up the earlier payment |
| File rejected under the upload area | The file is not PDF, PNG, or JPEG, or is over 5 MB | Save it in an allowed format or make it smaller |
| "Too many requests" | Too many actions in one minute | Wait for the countdown, then try again |
| "You're offline" | Your internet connection dropped | Reconnect. Nothing is saved until you do |
| "Something went wrong" with a reference ID | A problem on the server side | Try again. If it continues, give the reference ID to the property office |

### 9.4 Dates and day counts update by themselves

**Purpose:** Every "how long" number on screen is always current, so staff and vendors never act on an old count.

Labels such as **39 days late**, **Waiting 5 days**, **Ends in 21 days**, **2 h ago**, and **Locked · 12 min left** are worked out from the real date each time the screen shows them, and they refresh every 30 seconds while the page is open. If a payment was 4 days late yesterday, today it shows 5 days late, with no need to reload. When a deadline passes, the label changes on its own (for example Expiring in 1 day becomes Expired 1 day ago). All times use Philippine time.

## 10. Violations, penalties and account suspension

**Purpose:** Gives the property office a fair, consistent way to handle vendors who break the rules. Each violation is counted, and RentTrack moves the vendor through warnings, suspension, and termination as the count goes up.

### 10.1 What counts as a violation

| Violation | How it is recorded |
| --- | --- |
| Late payment | Automatically, when a charge is still unpaid after the 5 grace days and the late penalty is added |
| Expired permit not renewed | Automatically, when a permit has been expired for 7 days and no new permit has been uploaded |
| Operating without a permit | Automatically, when a vendor with an active lease has had no permit on file for 7 days |
| Rule violation | Manually, by a Property Manager or Compliance Officer (for example using space outside the unit, subleasing, or ignoring safety rules). A description is required and a photo can be attached |

Only one late payment violation is counted per vendor per billing month.

### 10.2 Late payment penalties

**Purpose:** Encourages vendors to pay on time and makes the cost of paying late clear.

- A 3% penalty of the overdue amount is added after the 5 grace days.
- If the balance is still unpaid after another 30 days, another 3% penalty is added. This repeats each month until the balance is paid.
- Each penalty appears as its own line in the vendor's ledger, so the vendor can see exactly why their balance went up.
- Staff can waive a penalty only by posting an adjustment with a reason. The waiver is recorded in the audit log.

### 10.3 Violation counter and what happens at each level

**Purpose:** Makes sure every vendor is treated the same way for the same number of violations.

Every vendor has a violation counter, shown as a badge on the Vendor Profile, the Tenants and Vendors list, and the vendor's own dashboard (for example **Violations: 2 of 4**). The counter includes violations from the last 12 months. Older violations stay in the history but no longer count.

| Count | Level | What happens |
| --- | --- | --- |
| 1 | Warning | The vendor receives a written warning by notification and email |
| 2 | Final warning | The vendor must click **I acknowledge** on their dashboard before they can use the portal |
| 3 | Suspension | RentTrack recommends suspension and a Property Manager confirms it. The vendor can still log in to view their ledger, pay, and upload a permit, but Front Desk Vendor Lookup shows "Access: suspended" |
| 4, or any balance unpaid for 90 days | Termination | RentTrack recommends termination and a System Administrator confirms it by typing TERMINATE. The lease is ended, the account is deactivated, and the vendor is marked **Banned** so they cannot be assigned a unit again without administrator approval |

RentTrack never suspends or bans a vendor on its own. It recommends the action, and a staff member must confirm it.

### 10.4 Lifting a suspension

**Purpose:** Lets a vendor return to good standing once the problem is fixed.

When the vendor pays their balance or gets a valid permit approved, RentTrack shows a **Lift suspension** button to the Property Manager. Lifting it restores normal access. The violation count does not reset, so another violation can still lead to termination.

### 10.5 Disputing a violation

**Purpose:** Gives vendors a way to correct a violation recorded by mistake.

A vendor can click **Dispute** on a violation within 7 days and explain why, on the My Standing page. A vendor with a final warning first clicks I acknowledge, which only confirms they read the notice; it does not mean they agree. The explanation needs at least 10 characters, and proof such as a receipt can be attached. Each violation can be disputed once. After sending, View my dispute shows three steps: Dispute sent, Property Manager reviews (with the date a decision is due, 7 days after the dispute), and Decision. The violation is marked **Under dispute** and does not count toward suspension while it is reviewed. A Property Manager either upholds it or removes it, and must give a reason either way. The vendor is notified of the decision.

### 10.6 Error and conflict counters

**Purpose:** Shows staff where problems keep happening, so they can fix the cause instead of each case one at a time.

RentTrack counts every error and every conflict it blocks:

| Counter | Where it shows | What happens when it gets high |
| --- | --- | --- |
| Failed logins per account | User Management | 5 in 15 minutes locks the account for 15 minutes |
| Rejected permits per vendor | Vendor Profile, Permits tab | 3 rejections in a row flags the vendor for an in-person check at the office |
| Failed uploads per vendor | Vendor Profile, Permits tab | 10 uploads in one hour blocks further uploads for that hour |
| Duplicate payments blocked | Payments page | Each one alerts the Finance Officer to check the receipt |
| Assignment conflicts blocked | Space Allocation | Each one is listed so the Leasing Officer can see which units are contested |
| Access denied (403) per user | Audit Log | 5 in one day sends a security alert to the System Administrator |
| Server errors (500) | Admin Dashboard, System health card | More than 10 in one hour sends a security alert to the System Administrator |

The Admin Dashboard has a **System health** card with today's totals for errors and conflicts. Each counter links to the matching entries in the audit log.

### 10.7 Settings for violations

The System Administrator can change these numbers in **System Settings**, on the **Violations** tab: the penalty percentage, the grace days, the counts for warning, suspension, and termination, how many months a violation counts, and the dispute window. Every change is recorded.

### 10.8 What a ban does

**Purpose:** Makes sure a terminated vendor stays out, and cannot come back by logging in again or by making a new account.

- **No login:** All of the vendor's sessions are ended at once. If they try to log in, they see "This account is no longer active. Contact the property office." The message does not say why, and the attempt is recorded.
- **No password reset:** Forgot password does not send a link to a banned account. The screen shows the same general message as for any email, so no one can use it to check whether an account is banned.
- **No new account:** A new application is compared with every banned vendor using the ID number, TIN, owner name and birthdate, email, mobile number, and DTI or SEC registration number. A match on the ID number, TIN, or registration number blocks the application. A match on name and birthdate, email, or mobile only flags it for review, because different people can share a common name.
- **No new unit:** A banned vendor cannot be assigned a unit, even by staff.
- **Lifting a ban:** Only the System Administrator can lift a ban, and must give a reason. The vendor must then apply and be verified again like a new applicant. Lifting the ban is recorded in the audit log.

Staff accounts work the same way. A deactivated staff member cannot log in, reset their password, or be added again with the same email without the System Administrator reactivating the original account.

### 10.9 One registration per business

Each business can hold only one vendor account. The business name, TIN, ID number and DTI, SEC or CDA registration number can belong to one record only. The system checks these while the applicant types, in step 2 of the application.

- **No match:** the field shows "Not registered yet" or "Name available" and the applicant can continue.
- **Matches a registered vendor:** the field says the detail is already registered and asks the applicant to log in instead, or to visit the office if they think it is a mistake.
- **Matches a banned vendor:** the applicant only sees "We can't accept this online. Please visit the property office with your valid ID." The word banned is never shown to the applicant. The application cannot continue online.

On the staff side, every vendor record carries a registry label: **Registered** for verified vendors and **Banned** for terminated vendors, with the ban date and the blocked details. The Applications queue has a Registry check column with one of these labels: New, no match; Possible duplicate; Banned, matches V-066; Registered, now V-110; Not registered, rejected.

### 10.10 Permit ownership rule

The office only accepts a business permit issued to the verified business and the verified owner on the account. When a vendor uploads a permit, they choose the permit type (new, renewal, amended or special) and type the business name and owner name exactly as printed. If either does not match the verified account, the form shows the error under that field and will not submit. Staff also check the names on the scanned permit before approving. A permit in another person's or business's name is rejected even if it is valid. If the business details changed, the vendor asks the office to update the account first, then uploads an amended permit.

### 10.11 What staff and vendors each see

The board "Staff view vs vendor view" on the design canvas shows all 19 events side by side. The main ones:

| Event | Staff sees | Vendor sees |
| --- | --- | --- |
| Application submitted | New row in Applications with auto-match results and registry check | "Submitted" with the date and what happens next |
| Already registered | Nothing new; no application is created | Field error asking them to log in instead |
| Matches a banned vendor | Blocked row labelled Banned, matches V-066 | Generic message to visit the office |
| Documents sent back | Document marked Needs fix with the chosen reason | Each document shows Accepted or Needs fix with the reason and a Re-upload button |
| Verified | Vendor record created and labelled Registered | "You're verified" and access to the portal |
| Permit rejected for wrong owner | Rejection logged with the reason | Rejected status with the reason and an Upload again button |
| Late payment, violation 1 | Violation recorded, penalty added | Warning banner and the penalty on the ledger |
| Final warning, violation 2 | Standing shows Final warning | Final warning card on the dashboard with Acknowledge and Dispute |
| Suspended | Standing shows Suspended, with Lift | Limited access: can view and pay, cannot reserve or apply for units |
| Terminated and banned | Record labelled Banned, details blocked | Login shows "This account is no longer active. Contact the property office."; cannot register again |
| Proof of payment accepted | Posted to the ledger | Balance updates and the proof shows Accepted |
| Reservation lapsed | Hold released, unit back to Available | Notice that the hold ended and the unit was released |

## 11. Example scenario: a new vendor's first two months

This example follows one vendor, Kusina ni Rosa, from signing up to paying a late bill, so you can see how the features connect. The names, dates, and amounts are sample data. Each step names who does it and what RentTrack does in response.

### Step 1. The vendor applies online (November 18, 2026)

1. **Rosa** opens RentTrack and clicks **Apply as a vendor**. She creates her account with her email, mobile number, and a password.
2. She fills in her full name, birthdate, and address, and her business details: Kusina ni Rosa, a food business, with her TIN.
3. She uploads her PhilSys National ID (front and back), a selfie holding the ID, her DTI certificate, BIR Form 2303, Barangay Business Clearance, Mayor's Permit (valid to December 31, 2027), and Sanitary Permit, because she sells food.
4. She ticks the privacy consent box and clicks **Submit application**.
5. **RentTrack** checks every file's type and size, then compares her TIN, ID number, name, birthdate, email, and mobile number with all existing and banned vendors. No match is found. Her application gets the reference APP-2026-0147 and the status **Pending Verification**, and the Compliance Officer is notified.

### Step 2. Her identity and documents are verified (November 19 to 20)

1. **Compliance Officer** opens **Applications** and opens APP-2026-0147. They tick the checklist: the name and birthdate on the ID match the application, the selfie matches the ID photo, the business name matches on the DTI certificate, BIR form, and Mayor's Permit, and the clearance is for 2026.
2. The Sanitary Permit photo is too dark to read the expiration date. They click **Request more info** and write: "Sanitary Permit photo is too dark. Please upload a clear scan."
3. **RentTrack** sets the status to **More Info Needed** and notifies Rosa in her portal and by email.
4. **Rosa** uploads a clear PDF scan the next day.
5. **Compliance Officer** confirms the new file and clicks **Verify**.
6. **RentTrack** creates the vendor record V-103, marks her identity **Verified**, records her Mayor's Permit as **Approved** with its expiration date, and turns her applicant login into a vendor login. Her Verification history shows who checked each document and when.

### Step 3. The vendor is assigned a unit (November 21)

1. **Leasing Officer** opens **Space Allocation**, sees that Unit 103 on Floor 1 is green (**Available**), and clicks **Assign Vendor**. Only Verified vendors appear in the vendor list, so Kusina ni Rosa can be selected.
2. They set the lease from December 1, 2026 to November 30, 2027, rent of ₱15,000 per month, and a deposit of ₱30,000.
3. **RentTrack** checks that no one else took Unit 103 and that the dates do not overlap another lease. It saves the lease, turns Unit 103 red (**Occupied**), and adds Rosa to the unit's occupancy history.

### Step 4. The vendor logs in to her portal (November 22)

1. **Rosa** logs in and lands on the **Vendor Dashboard**. It shows Unit 103, a balance of ₱0.00, permit status **Approved**, and an **Identity verified** badge.
2. On **My Profile**, her ID number and TIN are partly hidden. Her business name and unit can only be changed by the property office.
3. **Front Desk** can now find V-103 in **Vendor Lookup**, with her verified photo and permit validity.

### Step 5. December rent is billed (December 1)

1. **Finance Officer** opens **Generate Invoices**, chooses December 2026, and sees 37 vendors including Kusina ni Rosa at ₱15,000.00.
2. They confirm. **RentTrack** posts a ₱15,000.00 Base rent charge to Rosa's ledger with a due date of December 5.
3. **Rosa** sees "Rent charge posted" in her notifications, and her balance shows ₱15,000.00.

### Step 6. The payment is late (December 2 to 11)

1. **December 2:** RentTrack sends Rosa a reminder that rent is due in 3 days.
2. **December 6:** The due date has passed with no payment. RentTrack marks her **Pending Due** and sends the first overdue notice.
3. **December 11:** The 5 grace days are over. RentTrack adds a 3% late penalty of ₱450.00, so her balance becomes ₱15,450.00. She is marked **Delinquent**, a red banner appears on her dashboard, and she appears on the Finance Dashboard's overdue list. RentTrack also records her first violation, so her counter shows Violations: 1 of 4 and she receives a written warning.
4. **Finance Officer** clicks **Send notice** beside her name as an extra reminder.

### Step 7. The vendor pays (December 12)

1. **Rosa** pays ₱15,450.00 at the property office and receives an official receipt numbered OR-2026-1212.
2. **Finance Officer** clicks **Record Payment**, selects Kusina ni Rosa, and enters ₱15,450.00, the date December 12, and the reference OR-2026-1212.
3. **RentTrack** checks that the reference number has not been used before, saves the payment, and shows "Payment recorded. New balance ₱0.00."
4. Rosa's status changes to **Up to date**, and the red banner disappears from her dashboard.

### Step 8. A mistake is corrected (December 13)

1. The **Finance Officer** notices that on December 12 they also recorded a second payment of ₱500.00 for Rosa by mistake, which made her balance show minus ₱500.00 (a credit she did not pay).
2. Payments cannot be edited or deleted, so they post a **reversal adjustment** of minus ₱500.00 with the reason "Duplicate entry, wrong amount."
3. **RentTrack** keeps both entries, returns the balance to ₱0.00, and records the before and after balance in the audit log.

### Step 9. Everyday checks (January 2027)

1. **Security / Front Desk** types V-103 into **Vendor Lookup** when Rosa arrives early to set up. RentTrack shows her business name, Unit 103, and "Permit valid to Dec 31, 2027. Access: allowed."
2. **Property Manager** runs the **Occupancy** report for December and sees Unit 103 counted as occupied.
3. **System Administrator** opens the **Audit Log** and can see every step above: who created Rosa's account, who assigned the unit, who verified her identity and documents, and who recorded each payment, with the time of each.

### What happens next

On December 1, 2027, 30 days before her permit expires, RentTrack will remind Rosa to upload a renewed permit, and she uploads the renewed permit through Permit Compliance for review. Her lease ends on November 30, 2027, so it will appear on the Leasing Dashboard's "Ending in 60 days" list from October 1, 2027, when the Leasing Officer can renew or end it.

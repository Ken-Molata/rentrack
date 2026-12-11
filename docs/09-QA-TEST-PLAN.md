# RentTrack QA test plan (manual, live site)

**Site:** https://renttrack-qqmq.onrender.com
**Password for every demo account:** `Demo@2026!`
**Testers:** Justen, Khirt, Pielago
**Based on:** `07-ACCEPTANCE-TESTS.md` (M0 to M9, M11) plus the team additions in `DECISIONS.md`.

The automated suite (105 tests) already passes on a local copy. This plan checks the same features by hand on the
live site, the way a real user would, on a real browser and a real phone.

## 1. Rules for testers

1. **Everyone shares one live database.** Follow the order in section 5. Never change a vendor that is assigned to
   another tester until your turn.
2. **The free server sleeps after 15 minutes idle.** The first page can take up to a minute to load. That is not a bug.
3. Test on a laptop (Chrome or Edge) **and** on your phone for every page marked 📱.
4. Write the result in the **Result** column: `Pass`, `Fail` or `Blocked`. For each Fail, add a bug in section 6.
5. Copy messages exactly. A different word in a message is a Fail.
6. Do not use real names, real IDs or real permit numbers. Use the demo values given, or invent values with `DEMO`.
7. Times are Philippine time. Labels like "3 days late" must change by themselves within 30 seconds without a refresh.
8. Some checks need a scheduled job (penalties, permit expiry, hold release). Jobs run at 2:00 AM (daily) and every
   hour (holds). To run one now: GitHub repo → **Actions** → the jobs workflow → **Run workflow**.

### Demo accounts

| Who | Email | Lands on |
|---|---|---|
| System Administrator | admin@renttrack.demo | /admin |
| Property Manager | pm@renttrack.demo | /pm |
| Leasing Officer | leasing@renttrack.demo | /leasing |
| Finance Officer | finance@renttrack.demo | /finance |
| Compliance Officer | compliance@renttrack.demo | /compliance |
| Front Desk | frontdesk@renttrack.demo | /frontdesk |
| Vendor John's Coffee (V-104, 3 violations, delinquent) | juan@johnscoffee.demo | /portal |
| Vendor Boutique 7 (V-108, dispute) | bea@boutique7.demo | /portal |
| Vendor Sari-Sari Express (V-111, reservation) | mila@sarisariexpress.demo | /portal |
| Vendor Kusina Express (V-205) | lito@kusinaexpress.demo | /portal |
| Vendor Kusina ni Rosa (V-103) | rosa@kusinanirosa.demo | /portal |
| Applicant (sent back) | ana@bicolpili.demo | /apply/status |
| Banned | dante@luckymobile-old.demo | blocked |
| Deactivated | mark@quickbites.demo | blocked |

## 2. Who tests what

| Tester | Area | Sections |
|---|---|---|
| **Justen** | Public site, sign-in and accounts, applications, permits, Front Desk | 3.1 to 3.4 |
| **Khirt** | Units and leases, rent and ledger, payments, reservations and proofs, reports, dashboards | 3.5 to 3.8 |
| **Pielago** | Vendor portal and phone layout, violations and standing, admin users and settings, two-sided check | 3.9 to 3.12 |

---

## 3. Test cases

### 3.1 Public site 📱 (Justen)

| ID | Steps | Expected | Result |
|---|---|---|---|
| P-1 | Open the site address with no login | Goes to **Commercial spaces for rent** (/units) | |
| P-2 | On /units, look at Floor 1 and Floor 2 | 10 units. 106, 201, 202 Available; 107 Reserved; 101 and 108 Available soon; the rest Occupied. No tenant names anywhere | |
| P-3 | Click a unit, then **Apply for Unit 106** | Detail card shows size, rent, deposit, utilities; button opens /apply with the unit chosen | |
| P-4 | Tick **Show only units I can apply for**, change type | Only Available and Available soon units stay | |
| P-5 | Open /login | Footer: "Looking for a stall or shop? See available units and apply online." Both links work. No "HTTPS · 5 attempts" line | |
| P-6 | Open the site on a phone | Logo and **Log in** on the top row, links under it; tiles 2 per row; nothing cut off, no sideways scrolling | |

### 3.2 Sign-in and accounts (Justen)

| ID | Steps | Expected | Result |
|---|---|---|---|
| A-1 | Log in with each staff account in the table | Lands on its page; toast "Logged in. Welcome back, [name]." | |
| A-2 | Log in as juan@johnscoffee.demo | Lands on /portal | |
| A-3 | Click Log in with empty fields | "Email is required." and "Password is required." | |
| A-4 | Wrong password once | "Invalid email or password" with attempts left; password field cleared | |
| A-5 | Wrong password 5 times (use frontdesk@renttrack.demo) | "Too many login attempts" with a countdown; Log in disabled. Admin gets a security notification | |
| A-6 | Log in as dante@luckymobile-old.demo | "This account is no longer active. Contact the property office." (the word "banned" never appears) | |
| A-7 | Log in as mark@quickbites.demo | "Account deactivated. Contact the property office to restore access." | |
| A-8 | As juan, type /admin/vendors or another vendor's page in the address bar | Access denied (403). Never another vendor's data | |
| A-9 | As pm, open Ledger | Banner "Read-only view. Your role can view ledgers but not edit them." and no action buttons | |
| A-10 | Stay idle 15 minutes on any page | Logged out; after logging in again you return to the same page | |
| A-11 | Forgot password with any email | Same message for every email: "If an account exists for [email], we've sent a reset link…" plus the line "No email after a few minutes? Visit the property office…" | |
| A-12 | **Office password link:** as admin, Users & Audit → search `rosa` → **Password link** | Box shows a one-time link and the yellow note "RentTrack does not send this link…" | |
| A-13 | Click **Copy link**, paste the link into a message to yourself (SMS, Viber or Messenger), open it on your phone, set a new password | Button changes to "Copied. Paste it in your message app". Phone opens the reset page; after saving, rosa logs in with the new password | |
| A-14 | Open the same link again; also make a second link and try the first one | "This link is no longer valid" both times | |
| A-15 | As admin, change your own password from the account page and log back in | Works; tell the team the new password, or set it back to `Demo@2026!` | |

### 3.3 Applications 📱 (Justen)

| ID | Steps | Expected | Result |
|---|---|---|---|
| AP-1 | Open /apply | Steps: Account, Owner and business, Documents, Review, Submitted. Info box "No codes to enter". No SMS or email code anywhere | |
| AP-2 | Mobile `12345` | "Use an 11-digit number starting with 09, e.g. 0917 555 0143." Continue disabled with "N items left to fix" | |
| AP-3 | TIN `100-200-304-000` | "This TIN is already registered to a vendor account. Log in instead, or visit the property office if you think this is a mistake." | |
| AP-4 | Business name `John's Coffee` | "A vendor with this business name is already registered…" | |
| AP-5 | TIN `552-552-552-000` | "We can't accept this online. Please visit the property office with your valid ID." Cannot continue. No word "banned" | |
| AP-6 | Fresh values: Carmen D. Rivera, Tinago Lutong Bahay, TIN `301-554-118-000` | "Valid TIN · not registered yet" and "Name available" | |
| AP-7 | Preferred unit list | Only 106, 201, 202 | |
| AP-8 | Business type Food → Sanitary Permit is required. Change to a non-food type | Sanitary Permit disappears | |
| AP-9 | Tick "Someone else is applying on the owner's behalf" | "Authorization letter and representative's ID" becomes required; untick and it goes away | |
| AP-10 | Upload a file over 5 MB and a .heic or .docx file | Each shows its own error and a retry; other uploads stay done | |
| AP-11 | Finish and submit with demo files | Reference like APP-2026-0xxx; Compliance gets a notification | |
| AP-12 | As compliance, open **Applications** | Registry check column shows New, Banned match, Possible duplicate, Registered | |
| AP-13 | Send back APP-2026-0144 with a reason; log in as ana@bicolpili.demo | Ana sees the document marked with the reason and a Re-upload button; after re-upload it returns to the queue | |
| AP-14 | Verify the application from AP-11 | Vendor record created, labelled Registered. Applying again with its TIN is blocked as already registered | |

### 3.4 Permits and Front Desk (Justen)

| ID | Steps | Expected | Result |
|---|---|---|---|
| PM-1 | As juan, Permit Compliance | Note "We only accept a permit issued to your verified business and owner"; types New, Renewal, Amended, Special or temporary | |
| PM-2 | Owner name `Maria Cruz` | "This doesn't match the verified owner (Juan Dela Cruz). We only accept a permit issued to the account owner." | |
| PM-3 | Expiration date today | "This permit is already expired. Upload a current permit." | |
| PM-4 | Upload a correct permit (number with DEMO) | Shows Pending Review; Compliance queue has it | |
| PM-5 | As compliance, reject it with "Permit is not issued to this business or owner" | juan sees Rejected with that reason and can upload again; one notification | |
| PM-6 | As compliance, approve a pending permit | Vendor sees Approved; one notification | |
| PM-7 | As frontdesk, look up `V-104` | Shows business, unit, permit status and access. No balance or amounts. Read-only | |

### 3.5 Units and leases (Khirt)

| ID | Steps | Expected | Result |
|---|---|---|---|
| U-1 | As leasing, Space Allocation, assign a vendor to an occupied unit | Blocked; System Health conflict counter goes up | |
| U-2 | Look for V-066 in the vendor list when assigning | Not listed | |
| U-3 | As admin, Add Unit then Edit it | Saved and listed; shows on /units | |
| U-4 | **After Pielago finishes 3.10**, end V-108's lease | Confirmation first; unit becomes Available; balance stays on the ledger | |

### 3.6 Rent, ledger and payments (Khirt)

| ID | Steps | Expected | Result |
|---|---|---|---|
| L-1 | As finance, Rent & Dues → Generate Invoices for this month, twice | Second run posts nothing new | |
| L-2 | Add the same charge type twice for one vendor and month | Second one blocked | |
| L-3 | Record Payment with tomorrow's date | Blocked: the date cannot be in the future | |
| L-4 | Record Payment with reference `OR-2026-1120` | "Duplicate payment blocked. Reference OR-2026-1120 was already recorded." | |
| L-5 | Try to edit or delete a payment | Not possible; only a reversal with a required reason | |
| L-6 | Post a reversal with a reason | New line added; balance changes; original kept | |
| L-7 | Ledger amounts and balances | `₱15,450.00` style; V-104 balance ₱15,450.00 before any change | |

### 3.7 Reservations and proofs (Khirt)

| ID | Steps | Expected | Result |
|---|---|---|---|
| R-1 | As mila, Payments & Proofs | Unit 107 hold "Proof under review · hold paused"; a rejected proof with reason "Amount doesn't match the receipt" | |
| R-2 | Submit the proof form empty | Each field shows its own message | |
| R-3 | Reuse reference `OR-RS-1210` | "You already submitted this reference. Use the number on your new receipt." | |
| R-4 | As finance, open Kusina Express's proof OR-2026-0915 | Flagged already recorded; Accept disabled; reject with "Reference already used" | |
| R-5 | Accept Sari-Sari Express's ₱10,000.00 proof | Payment posted OR-RS-1210; reservation Confirmed; leasing notified; mila gets one notification | |

### 3.8 Reports and dashboards (Khirt)

| ID | Steps | Expected | Result |
|---|---|---|---|
| D-1 | Log in as admin, pm, leasing, finance, compliance | Each dashboard shows number tiles and lists; clicking a tile opens the right page | |
| D-2 | Reports: open each tab | Occupancy, Compliance, Outstanding balances, Transactions, Lease expiries all show data | |
| D-3 | Export CSV | File downloads and opens in Excel/Sheets | |
| D-4 | Export 11 times within an hour | 11th refused: "You can export up to 10 reports per hour. Try again later." | |
| D-5 | Tenants & Vendors → Export | CSV of the filtered list | |

### 3.9 Vendor portal 📱 (Pielago)

| ID | Steps | Expected | Result |
|---|---|---|---|
| V-1 | As juan, dashboard | Balance ₱15,450.00; Delinquent warning; standing card "My standing: Final warning · 3 of 4 violations". The word "recommend" never shows | |
| V-2 | Same on a phone | "Hi, John's Coffee"; bottom bar Home, Ledger, Permits, Log out; menu button opens the drawer; no sideways scrolling | |
| V-3 | My Ledger, Download statement | Matches the balance; statement opens | |
| V-4 | Notifications: open one, Mark all read | Opens the related page; unread count goes to 0 | |
| V-5 | My Profile: change mobile number, save | Saved; toast shown | |

### 3.10 Violations and standing (Pielago)

| ID | Steps | Expected | Result |
|---|---|---|---|
| S-1 | As pm, Violations | John's Coffee with 3 active violations, "Suspension recommended" | |
| S-2 | Record a violation with 5 characters | "Describe what happened in at least 10 characters." | |
| S-3 | As bea, My Standing | Expired-permit violation "Under dispute", not counted | |
| S-4 | As pm, remove that disputed violation | Kept in history as Removed; bea notified once | |
| S-5 | As juan, My Standing | Must click **I acknowledge** first; dialog lists days left to dispute | |
| S-6 | Send a dispute with 5 characters | "Write at least 10 characters." | |
| S-7 | Send a valid dispute | Toast "Dispute sent"; violation "Under dispute" | |
| S-8 | As pm, decide the dispute | juan notified; shows Removed or Upheld with the reason | |
| S-9 | Suspend V-104 with a reason, then lift it | While suspended: juan sees the reason, can view ledger and upload a permit, the rest disabled; Front Desk shows "Access: suspended". After lifting: full access | |

### 3.11 Admin (Pielago)

| ID | Steps | Expected | Result |
|---|---|---|---|
| AD-1 | Tenants & Vendors | Each row Registered or Banned; banned rows show ban date and blocked details; Banned filter works | |
| AD-2 | Open V-104 | "Standing and registry" with 3 violations, Suspension recommended, Registered | |
| AD-3 | Add user with email `mark@quickbites.demo` | "This email belongs to a deactivated account (Mark T. Lim). Reactivate that account instead of creating a new one." | |
| AD-4 | Add a Front Desk user with a new `.demo` email | Setup link box appears with the "RentTrack does not send this link" note | |
| AD-5 | Deactivate that user (type DEACTIVATE), then Reactivate | Status changes both ways; they can't log in while deactivated | |
| AD-6 | Settings → Violations: change Grace days 5 → 6 with your password | Toast "Settings saved"; Audit Logs show before 5, after 6. Set it back to 5 | |
| AD-7 | Settings → Billing and Security | Values save with the password; wrong password refused | |
| AD-8 | System Health | Counters with today's totals; each links to audit rows | |
| AD-9 | Audit Logs: search, filter, Next page | Works; every action you did today is listed | |
| AD-10 | Click quickly through 20 sidebar pages in under a minute | Never shows "Too many requests" | |

### 3.12 Two-sided check (Pielago, with one other tester)

One person acts and the other watches the other side. Every change must show on both sides with exactly **one**
notification to the vendor.

| ID | Action (staff side) | Must show on the vendor side | Result |
|---|---|---|---|
| T-1 | Record a violation for V-104 | Notification + My Standing updated | |
| T-2 | Approve / reject a permit | Notification + Permit Compliance status | |
| T-3 | Accept / reject a proof | Notification + Payments & Proofs status + ledger | |
| T-4 | Suspend / lift | Banner appears / disappears | |
| T-5 | Vendor sends a dispute / uploads a permit / uploads a proof | Shows in the staff queue (Violations / Compliance / Proofs) with a staff notification | |

---

## 4. Last test (run only after everyone is done)

| ID | Steps | Expected | Result |
|---|---|---|---|
| X-1 | As admin, terminate V-205 Kusina Express: type TERMINATE, give a reason | Lease ends; unit Available; login blocked; ban record saved | |
| X-2 | Apply with V-205's TIN | Blocked with "We can't accept this online. Please visit the property office with your valid ID." | |

## 5. Order

1. **Day 1 morning:** Justen 3.1 to 3.3, Khirt 3.6 and 3.8, Pielago 3.9 and 3.11.
2. **Day 1 afternoon:** Justen 3.4, Khirt 3.7, Pielago 3.10 and 3.12.
3. **After 3.10 is done:** Khirt U-1 to U-4.
4. **Last:** section 4.

To restore the original demo data after QA, ask the developer to reload the seed on the live database.

## 6. Bug log

| # | Test ID | Tester | What happened | Expected | Screenshot | Fixed? |
|---|---|---|---|---|---|---|
| 1 | | | | | | |

## 7. Sign-off

| Tester | Sections | Pass | Fail | Blocked | Date | Signature |
|---|---|---|---|---|---|---|
| Justen | 3.1 to 3.4 | | | | | |
| Khirt | 3.5 to 3.8 | | | | | |
| Pielago | 3.9 to 3.12, 4 | | | | | |

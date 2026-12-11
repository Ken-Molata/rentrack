# 08. Known gaps and decisions

This file overrides every other source where they conflict (see `CLAUDE.md` section 1). It lists every
conflict found while preparing the handover, how it was settled, and what is still open. Add to it; do not
delete entries.

## A. Decisions (follow these)

| # | Topic | Decision |
|---|---|---|
| D1 | Stack | Not fixed by the team. Claude Code chooses within `01-SETUP-GUIDE.md` section 2 and records it in `docs/DECISIONS.md`. |
| D2 | Data versus sample values in screens | The seed is the only source of demo data. Names, amounts and dates inside `.dc.html` files are illustrations of layout. Known differences are listed in section C; build the layout and copy the text, then fill it from the database. |
| D3 | Login form validation | On the login form the browser only checks that email and password are filled and that the email looks valid (`03` 2.1). Password length rules apply only when creating or changing a password (`03` 2.3). The old "at least 8 characters" check was removed from `ui/Login.dc.html`. |
| D4 | Refused login messages | Deactivated account: "Account deactivated. Contact the property office to restore access." (`03` 2.1 step 5.2). Banned account: "This account is no longer active. Contact the property office." with no reason shown (`03` 10.10 step 2). Both return HTTP 403, are logged and are counted. |
| D5 | Email and phone | No verification codes or links, ever. `users.email_verified` and `users.mobile_verified` mean "contact details confirmed by staff during application review", not code verification. Email notices are optional and use free SMTP or the console; in-app notifications are always sent. |
| D6 | OCR | Optional and local only (`01` section 2). When OCR is off or cannot read a field, the auto-match result is "Couldn't read" (`unread` in `document_matches.result`) and staff compare by eye. |
| D7 | Reservation hold length | `03` 4.8 says the 3-day hold comes from Settings, but the seed has no such key and no Settings screen shows it. Add `reservation_hold_days = 3` to `settings`. Show it read-only on the Settings Billing tab until a design exists. |
| D8 | Routes | Routes not named in `03` are assigned in `05-SCREEN-MAP.md` (marked "assigned"). |
| D9 | Applicant role | The seed has role `applicant` but `03` 2.1 step 7 has no landing page for it. Applicants land on `/apply/status` (screen AQ) and can see only their own application. |
| D10 | "Reserve for vendor" action | `03` 4.8 step 1 describes it but no screen shows the button. Put a primary button "Reserve for vendor" on Unit Detail (K) when the unit is Available, opening a modal styled like the Assign Vendor modal on screen C. The vendor list contains only Verified vendors with no active lease who are not Suspended or Banned. |
| D11 | Overdue calculation | Payments are applied to the oldest charges first. The seed's `v_overdue` view was rewritten to do this and returns the `unpaid` part of each charge. Use it, or the same logic in code. |
| D12 | Session revocation | `03` 2.1 mentions both a session and a JWT cookie. Whatever is used, a ban (`03` 10.10 step 1) and a password reset (`03` 2.3 step 6) must end every session of that user at once. So keep sessions server-side, or keep a revocation list checked on every request. |
| D13 | What vendors see about escalation | Vendors see their standing and count ("Final warning · 3 of 4 violations") but never the internal recommendation (suspension or termination recommended), never the word "banned" during applications, and never staff notes marked internal. See `ui/HF-Mirror-States.dc.html`. |
| D14 | Seed snapshot date | The seed is the state on 2026-12-10 (Asia/Manila) and contains no events after that day. Kusina ni Rosa's December penalty and violation are created by the overdue job on its first run after 2026-12-10, not by the seed. Use `tools/shift_seed_dates.py` before a demo. |
| D15 | Wireframes | `ui/Wireframes*.dc.html` are early sketches. They still show things that were later removed (for example a GCash payment method column). Never build from them. |
| D16 | Permit ownership | The permit form asks for permit type, business name on the permit and owner name on the permit. Names are compared with the verified account after lower-casing and removing spaces and punctuation. Staff confirm on the scan before approving; reject reason code `permit_not_owner`. |
| D17 | Registry check | Business name, TIN, ID number and registration number are normalized (lower case; spaces, dashes, dots and apostrophes removed) and compared with registered and banned vendors while the applicant types and again on the server at submit (`03` 10.11). |
| D18 | Acknowledge and dispute | Acknowledging a final warning only confirms the vendor read it. Dispute buttons appear after acknowledging, for 7 days from the day each violation was recorded. One dispute per violation; explanation at least 10 characters; optional proof (PDF, PNG or JPEG, up to 5 MB). The Property Manager is asked to decide within 7 days of the dispute. The vendor sees the steps and the decision with its reason under View my dispute (`ui/HF-Vendor-Standing.dc.html`). |

## B. Fixes already made to the handover files

- Seed: removed three rows dated after the snapshot (V-103 penalty, payment and violation) and set V-103 standing to `good` (D14).
- Seed: the 80 synthetic permit vendors no longer have upload or review times after the snapshot.
- Seed: `v_overdue` applies payments oldest first (D11).
- Seed: added V-205's September charges and payment `OR-2026-0915` so the "Reference already used" demo on screen AS works. V-205's balance is unchanged (₱15,320.00).
- Seed: added rejection reason `permit_not_owner`.
- Screens: login prototype accounts now match the seed; staff sample emails use `.demo`; stale "verified email" wording removed; John's Coffee standing on Vendor-Portal and HF-Vendor-Profile now matches the seed (3 active violations).

## C. Known differences between screen samples and the seed (build from the seed)

| Screen | What the sample shows | What the seed has |
|---|---|---|
| Vendor-Ledger, Vendor-Portal (recent transactions) | A September to October story for John's Coffee (CHG-0901, OR 0004512) | Charges from October to December; payments OR-2026-1012 and OR-2026-1120; balance ₱15,450.00 (same balance) |
| HF-Vendors | Owner names such as "Liza M." for Tech Haven, Print Hub V-852, Bakery Co. V-851 | Tech Haven owner is Ramon Tan; V-851 and V-852 do not exist |
| HF-Violations | A Kusina ni Rosa row "December rent paid Dec 12" | Not in the seed (D14); created by the job |
| HF-Vendor-Standing | Shows Boutique 7 (V-108) | Matches V-108 in the seed; use it as the vendor-side demo of a dispute |
| Many staff screens | Header date and "today" values | Always computed live, never fixed text |

## D. Open questions (ask the team, do not guess)

1. Final application deadline is still to be announced.
2. Should email notices be sent at all in the demo, or only shown in-app?
3. Phase 2 read-only roles (AD to AG): build them, or show the designs only?
4. Who may edit `reservation_hold_days` once a Settings design exists (D7)?

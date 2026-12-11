# RentTrack: instructions for Claude Code

RentTrack is a web app for ONE property office that rents commercial units (stalls, kiosks, shops) to vendors.
It covers unit allocation, vendor ledgers, business permit compliance, vendor verification, violations and
proof-of-payment review. It is a class project (AI-Driven Software Engineering, BSCS-4A, Naga College Foundation).
All data is synthetic.

This file is the entry point. Read it fully before writing code, then read the files it points to.

## 1. Source of truth (in this order)

When two sources disagree, the higher one wins. Never resolve a conflict by guessing: check
`docs/08-KNOWN-GAPS-AND-DECISIONS.md` first, and if it is not settled there, stop and ask.

1. `docs/08-KNOWN-GAPS-AND-DECISIONS.md`: decisions that override everything below.
2. `docs/03-SYSTEM-WORKFLOW.md`: the behaviour. Every rule, threshold, message and branch.
3. `ui/*.dc.html` and `docs/02-SCREEN-INVENTORY.md`: the screens. Layout, fields, labels, columns, buttons,
   badges and exact message text. The inventory is generated from the HTML, so the HTML wins if they differ.
4. `seed/renttrack_demo_seed.sql` and `docs/06-DATABASE.md`: the data model and demo data.
5. `docs/04-USER-MANUAL.md`: the purpose of each feature, in plain language.
6. `docs/05-SCREEN-MAP.md`: which screen, route, role, workflow section and table belong together.

Sample names and numbers that appear inside the screen files are illustrations. The demo DATA comes from the
seed. Labels, messages, field rules and layout come from the screens.

## 2. Hard scope rules (never break these)

- **No paid services or paid APIs.** No SMS, no email or phone verification codes, no payment gateway,
  no identity verification service (no Didit or similar). Staff verify identity and permits by hand.
- **No payment processing.** Vendors pay the office outside the app, then upload a proof of payment
  (receipt photo plus reference number). Finance staff accept or reject it. Do not add a payment method field.
- **Single property, single office.** No multi-landlord or marketplace features.
- **Synthetic data only.** Never add real names, real permit numbers, real TINs or real IDs. Demo values use
  `DEMO` in their numbers and `.demo` email domains.
- **Ledger is append-only.** Charges and payments are never edited or deleted. Fix mistakes with a reversal
  adjustment that has a reason.
- **One registration per business.** Business name, TIN, ID number and DTI/SEC/CDA registration number can each
  belong to only one vendor record. A match with a banned record blocks the application, and the applicant only
  sees the generic message "We can't accept this online. Please visit the property office with your valid ID."
  The word "banned" is never shown to applicants or vendors.
- **Permit ownership.** A permit is accepted only if it is issued to the vendor's verified business name and
  verified owner.
- **Time is computed, never stored as a count.** Store dates and timestamps only. Labels such as "5 days late",
  "Waiting 3 days" and countdowns are computed at read time in `Asia/Manila`, and screens refresh them every
  30 seconds.
- **RBAC on the server** for every page and API call. Vendors only ever see their own records (403 otherwise).
- **Every write is audited** (actor, action, entity, timestamp, IP, result).

## 3. How to work without inventing things

1. Before building a screen, open its `.dc.html` file and its section in `docs/02-SCREEN-INVENTORY.md`, and
   the workflow sections listed for it in `docs/05-SCREEN-MAP.md`.
2. Copy user-facing text exactly (labels, placeholders, error messages, toasts, badge names). Do not reword.
3. If a behaviour is not written in the workflow doc or visible in a screen, do not add it. Write it in
   `docs/DECISIONS.md` under "Open questions" and ask the team.
4. If something you need is missing (an endpoint name, a column), pick the plainest option, record it in
   `docs/DECISIONS.md` with the reason, and keep going.
5. After each milestone, run the checks in `docs/07-ACCEPTANCE-TESTS.md` for that milestone and report which
   passed and which failed. Do not mark a milestone done with failing checks.
6. Never change the seed's meaning to make a test pass. If the seed looks wrong, report it.

## 4. Stack

Not fixed by the team. Before the first line of code, choose the stack and record it in `docs/DECISIONS.md`
following the constraints in `docs/01-SETUP-GUIDE.md` section 2 (PostgreSQL is required because the seed is
PostgreSQL; everything must run free and locally).

## 5. What to build, in order

Follow the milestones in `docs/01-SETUP-GUIDE.md` section 7. Each milestone lists its screens, workflow
sections and acceptance tests.

## 6. Folder map

```
CLAUDE.md                         this file
docs/01-SETUP-GUIDE.md            environment, stack rules, database, env vars, milestones
docs/02-SCREEN-INVENTORY.md       generated: every label, field, column, badge, message per screen
docs/03-SYSTEM-WORKFLOW.md        step-by-step behaviour (authoritative)
docs/04-USER-MANUAL.md            purpose of each feature, example scenario
docs/05-SCREEN-MAP.md             screen to route, role, workflow section, tables
docs/06-DATABASE.md               schema reference, enums, settings, demo accounts and records
docs/07-ACCEPTANCE-TESTS.md       testable checks per milestone, with expected messages
docs/08-KNOWN-GAPS-AND-DECISIONS.md   conflicts already resolved, things still open
docs/DECISIONS.md                 Claude Code's own log: stack, assumptions, migrations, questions
ui/                               the designed screens (.dc.html), canvas.json, rt.css
seed/renttrack_demo_seed.sql      PostgreSQL schema plus demo data (snapshot of 2026-12-10)
seed/renttrack_demo_permits.csv   the 80 synthetic permit records, 20 per permit type
tools/extract_screens.py          regenerates docs/02-SCREEN-INVENTORY.md from ui/
tools/shift_seed_dates.py         moves every seed date so the snapshot day becomes today
```

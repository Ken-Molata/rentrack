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

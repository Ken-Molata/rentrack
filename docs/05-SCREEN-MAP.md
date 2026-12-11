# 05. Screen map

One row per designed screen. "Route" values marked **(doc)** are written in `03-SYSTEM-WORKFLOW.md`. Routes marked
**(assigned)** were not named in the workflow doc and are assigned here so every screen has one; keep them unless
`docs/DECISIONS.md` says otherwise. "Tables" are the seed tables the screen reads or writes.

The visual reference for every row is `ui/<file>`. Exact labels and messages are in `02-SCREEN-INVENTORY.md`.

## Public and authentication

| Letter | File | Route | Who | Workflow | Tables |
|---|---|---|---|---|---|
| A | Login.dc.html | /login (doc) | Everyone | 2.1, 2.7, 10.10 | users, system_counters, audit_log |
| - | Auth-States.dc.html | states of /login, /logout, session expiry | Everyone | 2.1, 2.5, 2.6 | users, audit_log |
| AB, AC | HF-Password-Recovery.dc.html | /forgot-password, /reset-password?token=... (doc) | Everyone | 2.2, 2.3, 10.10 step 3 | users, audit_log |
| AP | HF-Units.dc.html | /units (assigned) | Public | 5.16 | units, leases, reservations |
| AH | HF-Apply.dc.html | /apply (assigned) | Public, creates an applicant login | 5.6, 5.8, 5.11, 5.13, 10.11 | users, applications, documents, vendors, bans, units |
| AQ | HF-Application-Status.dc.html | /apply/status (assigned) | Applicant | 5.15 | applications, documents, rejection_reasons, notifications |

## Admin and staff

| Letter | File | Route | Who | Workflow | Tables |
|---|---|---|---|---|---|
| B | Admin-Dashboard.dc.html | /admin (doc) | System Administrator | 8.1, 4.6, 10.9 | most tables (summaries) |
| C | Space-Allocation.dc.html | /admin/spaces (doc) | Admin, PM, Leasing | 3.3, 3.4 | units, leases, vendors |
| K | HF-Unit-Detail.dc.html | /admin/spaces/:id (doc) | Admin, PM, Leasing | 3.2 | units, leases |
| L | HF-Unit-Form.dc.html | /admin/spaces/new (doc) | Admin, PM | 3.1 | units |
| M | HF-Leases.dc.html | /admin/leases (doc) | Admin, PM, Leasing | 3.5 | leases |
| N | HF-Lease-Detail.dc.html | /admin/leases/:id (assigned), with the End Assignment modal N2 | Admin, PM, Leasing | 3.5, 3.6 | leases, units, charges |
| D | Ledger-Billing.dc.html | /admin/ledger (assigned) | Admin, Finance; PM read-only | 4.4, 4.7 | charges, payments, vendors |
| O | HF-Rent-Dues.dc.html | /admin/billing (doc) | Admin, Finance | 4.3 | charges |
| P | HF-Invoices.dc.html | /admin/billing/generate (doc) | Admin, Finance | 4.2 | charges, leases, notifications |
| Q | HF-Payments.dc.html | /admin/payments (doc) | Admin, Finance | 4.5 | payments |
| AS | HF-Payment-Proofs.dc.html | /finance/proofs (assigned) | Finance | 4.8, 4.9 | payment_proofs, reservations, payments, units |
| E | Compliance-Review.dc.html | /admin/compliance (doc) | Compliance | 5.2 to 5.4, 5.12, 10.12 | permits, vendors, rejection_reasons |
| AI | HF-Applications.dc.html | /compliance/applications (assigned) | Compliance | 5.7, 5.8, 10.11 | applications |
| AJ | HF-Application-Review.dc.html | /compliance/applications/:id (assigned) | Compliance | 5.7, 5.12, 5.14, 5.15 | applications, documents, document_matches, rejection_reasons, vendors |
| AK | HF-Violations.dc.html | /admin/violations (assigned) | PM, Compliance, Admin (terminate) | 10.1 to 10.8 | violations, disputes, vendors, bans, leases |
| I | HF-Vendors.dc.html | /admin/vendors (doc) | Admin, PM | 6.3, 10.11 (registry labels) | vendors, units, permits, charges, payments |
| J | HF-Vendor-Profile.dc.html | /admin/vendors/:id (assigned) | Admin, PM, Compliance | 6.3, 10.2, 10.5 | vendors, violations, permits, leases, audit_log |
| F | Users-Audit.dc.html | /admin/users (doc), audit log panel | System Administrator | 6.1, 6.2, 6.5 | users, audit_log |
| R | HF-Reports.dc.html | /admin/reports (doc) | Admin, PM, Finance | 8.6 | all (read) |
| S | HF-Notifications.dc.html | /admin/notifications (doc) | All staff | 9.1 | notifications |
| T | HF-Settings.dc.html | /admin/settings (doc) | System Administrator | 4.1, 6.4 | settings |
| AN | HF-Settings-Violations.dc.html | /admin/settings?tab=violations (assigned) | System Administrator | 10 intro, 10.9 | settings |
| AM | HF-System-Health.dc.html | /admin/health (assigned) | System Administrator | 10.9 | system_counters, audit_log |
| U | HF-Profile.dc.html | /account (doc) | All staff | 2.4 | users |

## Role dashboards

| Letter | File | Route | Who | Workflow |
|---|---|---|---|---|
| V | HF-PM-Dash.dc.html | /pm (doc) | Property Manager | 8.2 |
| W | HF-Leasing-Dash.dc.html | /leasing (doc) | Leasing Officer | 8.3 |
| X | HF-Finance-Dash.dc.html | /finance (doc) | Finance Officer | 8.4 |
| Y | HF-Compliance-Dash.dc.html | /compliance (doc) | Compliance Officer | 8.5 |
| AD | HF-Exec.dc.html | /executive (doc) | Property Owner, Phase 2 | 8.7 |
| AE | HF-Auditor.dc.html | /audit (doc) | Internal Auditor, Phase 2 | 8.7 |
| AF | HF-Facilities.dc.html | /facilities (doc) | Facilities, Phase 2 | 8.7 |
| AG | HF-FrontDesk.dc.html | /frontdesk (doc) | Front Desk, Phase 2 | 8.7 |

## Vendor portal

| Letter | File | Route | Workflow | Tables |
|---|---|---|---|---|
| G | Vendor-Portal.dc.html | /portal (doc) | 7.1 | vendors, charges, payments, permits, notifications, violations |
| - | Vendor-Mobile.dc.html | /portal at 390 px wide (same page, responsive) | 7.1 | same as G |
| - | Vendor-Ledger.dc.html | /portal/ledger (assigned) | 7.2 | charges, payments |
| H | Permit-Upload.dc.html | /portal/compliance (doc) | 5.1, 7.3, 10.12 | permits |
| AR | HF-Vendor-Payments.dc.html | /portal/payments (assigned) | 4.8, 4.9 | reservations, payment_proofs |
| AL | HF-Vendor-Standing.dc.html | /portal/standing (assigned) | 10.4, 10.8 | violations, disputes, vendors |
| Z | HF-Vendor-Notifications.dc.html | /portal/notifications (doc) | 7.4 | notifications |
| AA | HF-Vendor-Account.dc.html | /portal/profile (doc) | 7.5, 2.4 | users, vendors |

## Reference boards (not pages)

| File | What it is |
|---|---|
| Main.dc.html | Design system: tokens, components, icons. Build shared components from it. |
| Feedback-States.dc.html | Toasts, alerts, empty, loading, offline, 403, 404, 429, 500. |
| HF-Verify-States.dc.html | Ban, permit and counter states: banned login, blocked applicant, admin override and more. |
| HF-Mirror-States.dc.html | 19 events, each showing the staff screen beside what the vendor sees. Use it as the checklist for M11. |
| Wireframes*.dc.html | Early low-fidelity sketches. Superseded by the Hi-Fi screens. Do not build from them. |

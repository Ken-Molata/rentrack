# RentTrack: A Web-Based Vendor and Unit Management System for a Single Property Office

**Project Proposal**

**Course:** AI-Driven Software Engineering, BSCS-4A
**Institution:** Naga College Foundation
**Proponents:** John Kent Molata, Joshua Pielago, Francis Rian Padua, Mary Jane Hinayas
**Adviser:** [Name of the instructor]
**Date:** December 2026

## Chapter 1. Introduction

### 1.1 Background of the Study

Commercial properties such as public markets, malls and commercial centers rent small units, including stalls,
kiosks and shops, to many vendors. In many of these properties the office still keeps records in paper logbooks and
separate spreadsheets. Staff write down which vendor occupies which unit, what each vendor owes, and when each
business permit expires. Vendors must visit the office to ask about their balance, and staff must search several
records to answer them.

This way of working causes several problems. Records are easily lost or duplicated, payments are hard to trace,
expired permits go unnoticed, and there is no record of who changed what. A single vendor can also register more
than once under slightly different details, which makes collection and enforcement difficult.

RentTrack is proposed as a web application that brings these records into one shared system for one property
office. Staff and vendors can use it from a computer, tablet or phone.

### 1.2 Statement of the Problem

The study aims to answer the following questions:

1. How can a property office keep one accurate record of its units, vendors and leases?
2. How can the office track charges and payments in a way that cannot be altered without a trace?
3. How can the office make sure that every vendor holds a valid business permit issued to the verified business and
   owner?
4. How can the office verify the identity of new vendors and prevent the same business from registering twice,
   without paid verification services?
5. How can vendors view their own balance, permits and notices without visiting the office?

### 1.3 Objectives of the Study

**General objective.** To develop a responsive web-based system that manages unit allocation, vendor ledgers,
permit compliance, vendor verification, violations and proof of payment review for a single property office.

**Specific objectives.** The study aims to:

1. Provide a public list of available units and an online application form for prospective vendors.
2. Allow compliance staff to verify each applicant's identity and documents by hand, with an automatic check for
   duplicate businesses.
3. Allow leasing staff to assign units and manage leases without double booking a unit.
4. Keep an append-only ledger of charges and payments for each vendor, where mistakes are corrected only by a
   reversal entry with a reason.
5. Allow vendors to upload a proof of payment made at the office, for finance staff to accept or reject.
6. Track business permits, warn before they expire and record violations with a fair dispute process.
7. Enforce role-based access on the server and record every change in an audit log.
8. Make every screen usable on mobile phones, tablets and desktop computers.

### 1.4 Significance of the Study

**Property office staff.** The system reduces manual record keeping and shows at a glance which vendors are
overdue, which permits are expiring and which applications are waiting.

**Vendors.** Vendors can apply online, view their own balance and permit status, and receive notices without
visiting the office.

**Property management.** Managers gain accurate reports on occupancy, collections and compliance, and a full audit
trail of every action.

**Students and future researchers.** The project documents how AI tools can be used in software development under
clear rules, review and testing.

### 1.5 Scope and Limitations

**Scope.** The system covers one property and one office. It includes the following modules: public units and
online application, authentication and password reset, units and leases, ledger and billing, applications and
vendor verification, business permits, reservations and proof of payment, violations and vendor standing, the
vendor portal with notifications, and administration with dashboards, reports, settings and the audit log.

**Limitations.**

1. The system does not process payments. Vendors pay at the office and upload a receipt photo and reference number
   as proof.
2. The system uses no paid services. There is no SMS, no verification code by email or phone, no payment gateway
   and no identity verification service. Staff verify identities and permits by hand.
3. The system serves a single property. It is not a marketplace for many landlords.
4. All data used in development and demonstration is synthetic.
5. Roles for the property owner, internal auditor and facilities officer are planned for a later phase.

### 1.6 Definition of Terms

| Term | Meaning |
|---|---|
| Unit | A stall, kiosk or shop that the property rents out |
| Vendor | A business that rents or applies to rent a unit |
| Ledger | The record of all charges and payments of a vendor |
| Reversal | A new ledger entry that cancels a wrong entry, used instead of editing or deleting |
| Proof of payment | A receipt photo and reference number uploaded by a vendor after paying at the office |
| Reservation | A short hold on an available unit while the vendor pays the reservation fee |
| Standing | The compliance status of a vendor, which may lead to a warning or suspension after violations |
| RBAC | Role-based access control: each user sees and does only what the role allows |

## Chapter 2. Proposed System

### 2.1 Users of the System

| User | Main tasks |
|---|---|
| System Administrator | Manages user accounts and settings; has access to every feature |
| Property Manager | Oversees vendors, units and leases; corrects vendor details |
| Leasing Officer | Assigns units and handles lease renewals and endings |
| Finance Officer | Posts charges, records payments and reviews proofs of payment |
| Compliance Officer | Verifies applications and identity documents; reviews permits and violations |
| Front Desk | Checks whether a vendor is registered and has a valid permit |
| Vendor | Applies online; views own balance, lease, permits and notices; uploads proof of payment |

### 2.2 Main Features

1. **Public units and online application.** Visitors browse available units and apply with business details, a
   government ID taken in front and back steps, a selfie taken by camera, and business registration documents.
2. **Verification and duplicate check.** The system compares the business name, TIN, ID number and registration
   number against existing records. A match with a blocked record shows only a generic message asking the applicant
   to visit the office.
3. **Units and leases.** Staff assign vendors to units, renew leases and end them, with a check against double
   booking.
4. **Ledger and billing.** Charges, payments and reversals are recorded for each vendor. Overdue amounts and late
   days are computed when the page is read.
5. **Proof of payment.** Vendors upload a receipt and reference number. Finance staff accept or reject it with a
   reason.
6. **Permits.** Vendors upload permits. Compliance staff accept a permit only if it is issued to the verified
   business and owner. The system sends reminders before expiry.
7. **Violations and standing.** Staff record violations, vendors may dispute them, and repeated violations affect
   the vendor's standing.
8. **Vendor portal and notifications.** Vendors see their own records only, with in-app notifications.
9. **Administration.** Dashboards per role, reports with CSV export, settings and an audit log of every write.

### 2.3 Security Features

1. Passwords are stored as hashes, and accounts are paused after repeated failed logins.
2. Every page and API call checks the user's role on the server. A vendor who requests another vendor's record
   receives an access denied response.
3. All input is validated on the server, and all database queries use parameters to prevent SQL injection.
4. Every write is recorded in the audit log with the actor, action, entity, time, IP address and result.
5. A request limit protects the system from excessive requests.

## Chapter 3. Methodology

### 3.1 Development Approach

The group will use an incremental approach with ten milestones, from M0 (foundation) to M9 (administration and
dashboards). Each milestone has written acceptance tests. A milestone is complete only when all of its tests pass.

The group will prepare the requirements before development: the screen designs, the system workflow, the database
schema with synthetic demo data, the acceptance tests and a set of project rules. An AI coding assistant (Claude
Code) will generate code from these documents under the group's direction. The group will review every output on
the running system, require corrections where needed, and record each decision. The use of AI is documented in
the AI Usage and Prompting Documentation.

### 3.2 Tools and Technologies

| Component | Technology |
|---|---|
| Framework | Next.js 15 with React 19 and TypeScript |
| Database | PostgreSQL |
| Validation | Zod |
| Testing | Vitest for unit tests; Playwright for end to end and responsive tests |
| Hosting | Render (web application) and Neon (PostgreSQL), free tiers |
| Scheduled jobs | GitHub Actions |
| Version control | Git and GitHub |
| AI assistant | Claude Code |

### 3.3 Testing Plan

1. Unit tests for business rules such as ledger totals, permit rules and time labels.
2. End to end tests for every acceptance test, using valid and invalid inputs.
3. Responsive tests on phone, tablet and desktop screen sizes.
4. A smoke test of the live site.
5. Quality assurance by two testers (John Kent Molata and Joshua Pielago) using the Functional Test Plan, with every case executed by automated browser tests.

### 3.4 Project Schedule

| Phase | Activities | Target date |
|---|---|---|
| Planning and design | Requirements, screen designs, workflow, database schema, acceptance tests | December 10, 2026 |
| Development | Milestones M0 to M9 | December 11, 2026 |
| Deployment | Live web application and scheduled jobs | December 11, 2026 |
| Revisions | Corrections from review of the live system | December 11 to 15, 2026 |
| Testing and documentation | Automated and manual testing, testing report, ERD, AI documentation, user guide | December 15, 2026 |
| Submission | Final application and deliverables | December 15, 2026 |

## Chapter 4. Expected Output

The group expects to deliver:

1. A working, responsive RentTrack web application deployed online.
2. The source code in a GitHub repository.
3. The database schema, an Entity Relationship Diagram and a description of tables and relationships.
4. An installation guide.
5. A testing report with evidence.
6. The AI Usage and Prompting Documentation.
7. A user guide for every role and a functional test plan.

# RentTrack: Entity Relationship Diagram and Database Description

**Course:** AI-Driven Software Engineering, BSCS-4A, Naga College Foundation
**Database:** PostgreSQL (local development) and Neon PostgreSQL (live deployment)
**Source of the schema:** `seed/renttrack_demo_seed.sql` and the migrations in `db/migrations/`

## 1. Overview

The RentTrack database stores everything a single property office needs to rent units to vendors: user accounts,
vendor records, applications, uploaded documents, leases, the ledger, permits, reservations, proofs of payment,
violations and the audit trail. It has 24 base tables and 3 views. All data is synthetic.

The diagram is saved as an image in `docs/erd.png`. The same diagram is written below in Mermaid notation so that it
can be regenerated from text. Only the key columns of each table are shown in the diagram. The full column list is
in `docs/06-DATABASE.md`.

![RentTrack ERD](erd.png)

```mermaid
erDiagram
    users ||--o| vendors : "owns account of"
    users ||--o{ applications : "submits"
    users ||--o{ sessions : "signs in with"
    users ||--o{ notifications : "receives"
    users ||--o{ password_reset_tokens : "requests"
    users ||--o{ audit_log : "performs"
    vendors |o--o{ applications : "is created from"
    applications ||--o{ documents : "has"
    vendors ||--o{ documents : "has"
    documents ||--o{ document_matches : "is checked by"
    vendors ||--o{ leases : "holds"
    units ||--o{ leases : "is rented through"
    vendors ||--o{ reservations : "places"
    units ||--o{ reservations : "is held by"
    vendors ||--o{ charges : "is billed"
    vendors ||--o{ payments : "pays"
    charges |o--o{ payments : "is reversed by"
    payments |o--o{ payments : "is reversed by"
    vendors ||--o{ payment_proofs : "uploads"
    reservations |o--o{ payment_proofs : "is paid by"
    rejection_reasons |o--o{ payment_proofs : "explains rejection of"
    vendors ||--o{ permits : "submits"
    vendors ||--o{ violations : "receives"
    violations ||--o{ disputes : "is contested by"
    vendors |o--o{ bans : "is blocked by"
    stored_files |o--o{ permits : "stores file of"
    stored_files |o--o{ violations : "stores photo of"
    stored_files |o--o{ disputes : "stores file of"

    users { int id PK
        text email UK
        text role
        text status
        text password_hash }
    vendors { text id PK
        int user_id FK
        text business_name UK
        text tin UK
        text id_number UK
        text registration_no UK
        text identity_status
        text standing }
    applications { text id PK
        int user_id FK
        text vendor_id FK
        text status
        text check_result
        int decided_by FK }
    documents { int id PK
        text application_id FK
        text vendor_id FK
        text doc_type
        text review_status }
    document_matches { int id PK
        int document_id FK
        text field
        text result }
    units { text code PK
        text unit_type
        numeric base_rent
        text status }
    leases { int id PK
        text vendor_id FK
        text unit_code FK
        date start_date
        date end_date
        text status }
    reservations { int id PK
        text vendor_id FK
        text unit_code FK
        timestamptz hold_until
        text status }
    charges { int id PK
        text vendor_id FK
        text charge_type
        date due_date
        numeric amount }
    payments { int id PK
        text vendor_id FK
        text kind
        numeric amount
        int adjusts_payment_id FK
        int adjusts_charge_id FK }
    payment_proofs { int id PK
        text vendor_id FK
        int reservation_id FK
        text reference
        text status
        text reject_reason FK }
    rejection_reasons { text code PK
        text scope
        text label }
    permits { int id PK
        text vendor_id FK
        text permit_type
        text permit_no
        date expires_on
        text status }
    violations { int id PK
        text vendor_id FK
        text vtype
        text status }
    disputes { int id PK
        int violation_id FK
        text decision }
    bans { int id PK
        text vendor_id FK
        text tin
        text id_number
        timestamp lifted_at }
    stored_files { text key PK
        text mime
        bytea data }
    sessions { text id PK
        int user_id FK
        timestamp revoked_at }
    notifications { int id PK
        int user_id FK
        boolean is_read }
    password_reset_tokens { int id PK
        int user_id FK
        text token_hash
        timestamp expires_at }
    audit_log { int id PK
        int actor_id FK
        text action
        text entity
        text result }
```

Legend: `||` means exactly one, `|o` means zero or one, `o{` means zero or many. PK is the primary key, FK is a
foreign key, and UK is a unique column.

## 2. Description of the Tables

The tables are grouped by the part of the system that uses them.

### 2.1 Accounts and access

| Table | Purpose |
|---|---|
| users | One row per login account. Stores the name, email, mobile number, role (vendor, admin, property manager, leasing, finance, compliance, front desk), account status and the hashed password. Passwords are never stored in plain text. |
| sessions | One row per sign in. The server checks the session on every page and API call, which is how role based access control is enforced. A session can be revoked when a password is reset or an account is locked. |
| password_reset_tokens | Holds a hash of each password reset token with its expiry time and the time it was used, so a token works only once. |
| notifications | Messages shown in the bell menu of each user, such as an approved application or a rejected proof of payment. |
| audit_log | Records every write in the system: the actor, the action, the entity, the IP address, the result and the values before and after the change. |

### 2.2 Vendors and onboarding

| Table | Purpose |
|---|---|
| applications | An online application to become a vendor. It holds the business details typed by the applicant, the result of the automatic duplicate check and the staff decision. |
| documents | Files attached to an application or a vendor, such as the government ID (front and back), the selfie and the business registration. Each document has its own review status. |
| document_matches | The result of comparing a typed value (for example the business name) with the value read from the document, shown to staff side by side. |
| vendors | The approved vendor record. Business name, TIN, ID number and registration number are unique, which enforces the rule of one registration per business. |
| bans | Identity details of vendors that may no longer apply. A new application that matches a ban is blocked with a generic message that never uses the word "banned". |

### 2.3 Units, leases and reservations

| Table | Purpose |
|---|---|
| units | The stalls, kiosks and shops of the property, with floor, size, base rent and current status. |
| leases | The rental agreement between a vendor and a unit, with start and end dates, monthly rent and deposit. |
| reservations | A short hold placed on a unit by a vendor. The hold ends at `hold_until`, which is a timestamp. The remaining time is computed when the page is read, never stored as a count. |

### 2.4 Ledger and payments

| Table | Purpose |
|---|---|
| charges | Amounts billed to a vendor, such as monthly rent or a penalty. Rows are never edited or deleted. |
| payments | Amounts received from a vendor. A mistake is corrected by a reversal row that points to the original charge or payment through `adjusts_charge_id` or `adjusts_payment_id`, which keeps the ledger append only. |
| payment_proofs | A receipt photo and reference number uploaded by a vendor after paying at the office. Finance staff accept or reject it. There is no payment method field, since the system does not process payments. |
| rejection_reasons | The fixed list of reasons a proof, permit or document may be rejected. |

### 2.5 Compliance

| Table | Purpose |
|---|---|
| permits | Business permits submitted by vendors, with type, number, validity dates and review status. A permit is accepted only when it is issued to the verified business name and owner. |
| violations | Rule violations recorded by staff against a vendor, optionally with a photo. |
| disputes | A vendor's written explanation contesting a violation, and the staff decision on it. |

### 2.6 Support tables

| Table | Purpose |
|---|---|
| stored_files | The binary content of every uploaded file, referenced by key from permits, violations, disputes and documents. Storing files in the database keeps the project free of paid storage services. |
| settings | Configurable values of the office, such as grace periods and hold lengths. |
| system_counters | Records of scheduled job runs and similar counters. |
| schema_migrations | The list of migration files that have already been applied. |

### 2.7 Views

| View | Purpose |
|---|---|
| v_overdue | Charges past their due date that are not yet covered by payments. |
| v_holds_to_release | Reservations whose hold time has ended and must be released by the scheduled job. |
| v_permit_status | The current permit status of each vendor, computed from expiry dates. |

## 3. Relationships

1. **users to vendors (one to zero or one).** A vendor account has one vendor record. Staff accounts have none.
2. **users to applications (one to many).** One account can submit an application, and submit again after a
   rejection.
3. **applications to vendors (many to zero or one).** When an application is approved, the new vendor record is
   linked back through `applications.vendor_id`.
4. **applications and vendors to documents (one to many).** Documents belong to the application during review and
   to the vendor afterwards.
5. **documents to document_matches (one to many).** Each document may have several field checks.
6. **vendors and units to leases (one to many each).** A lease joins one vendor and one unit. The same unit can
   have many leases over time, but only one active lease at a time.
7. **vendors and units to reservations (one to many each).** A reservation joins one vendor and one unit for a
   limited hold period.
8. **reservations to payment_proofs (one to many).** A reservation fee is paid through an uploaded proof. A
   rejected proof can be followed by a new one.
9. **vendors to charges and payments (one to many each).** Together these form the vendor ledger. The balance is
   the total of charges minus the total of payments.
10. **payments to charges and payments (self reference).** A reversal row points to the row it corrects.
11. **vendors to permits, violations and bans (one to many each).**
12. **violations to disputes (one to many).** A vendor may contest a violation once it is recorded.
13. **users to sessions, notifications, password_reset_tokens and audit_log (one to many each).**
14. **users as staff reviewers.** Columns such as `decided_by`, `reviewed_by`, `recorded_by`, `posted_by` and
    `verified_by` also point to `users`, so every decision can be traced to the staff member who made it.

## 4. Data Storage and Retrieval

1. The server connects to PostgreSQL through the `pg` library using the `DATABASE_URL` setting. The connection
   string is kept in the environment and is never committed to the repository.
2. Every query uses parameters (`$1`, `$2`) instead of joining user input into SQL text, which prevents SQL
   injection.
3. Input is validated on the server with Zod schemas before any write.
4. Most writes and their audit rows are saved in the same transaction, so a failed write leaves no partial record.
5. Dates and timestamps are stored, and labels such as "5 days late" are computed when the page is read in the
   `Asia/Manila` time zone.
6. The command `npm run db:reset` rebuilds the schema and loads the demo data, and the scheduled jobs on GitHub
   Actions release expired holds, end expired sessions, mark overdue charges and send lease, payment and permit
   reminders on the live database.

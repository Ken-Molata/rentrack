# 06. Database reference

Generated from `seed/renttrack_demo_seed.sql`. The seed is the schema; this file only makes it easier to read.
If this file and the seed ever differ, the seed wins.

## Rules

- Money is `NUMERIC(12,2)` in pesos. Show it as `₱15,450.00`.
- Balance of a vendor = sum of `charges.amount` minus sum of `payments.amount` (reversals are negative payments).
- Payments are applied to the oldest charges first. `v_overdue` shows the unpaid part of each past-due charge and its live `days_late`.
- Day counts are never stored. Views and screens compute them from `now() AT TIME ZONE 'Asia/Manila'`.
- `charges` and `payments` are append-only: no UPDATE or DELETE from the app.
- `audit_log` gets one row for every write, job run, login and blocked action.

## Tables and views

### settings

```sql
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  description TEXT
);
```

### users

```sql
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  mobile        TEXT,
  role          TEXT NOT NULL CHECK (role IN ('system_admin','property_manager','leasing_officer','finance_officer','compliance_officer','vendor','applicant','owner','auditor','facilities','front_desk')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','deactivated','banned')),
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  mobile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  failed_logins INT NOT NULL DEFAULT 0,
  last_login    TIMESTAMP,
  created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);
```

### vendors

```sql
CREATE TABLE vendors (
  id              TEXT PRIMARY KEY,                -- e.g. V-103
  user_id         INT REFERENCES users(id),
  business_name   TEXT NOT NULL,
  owner_name      TEXT NOT NULL,
  owner_birthdate DATE NOT NULL,
  business_type   TEXT NOT NULL CHECK (business_type IN ('food','retail','services')),
  registration    TEXT NOT NULL CHECK (registration IN ('DTI','SEC','CDA')),
  registration_no TEXT NOT NULL,
  tin             TEXT NOT NULL,
  id_type         TEXT NOT NULL,
  id_number       TEXT NOT NULL,
  identity_status TEXT NOT NULL CHECK (identity_status IN ('verified','reverification_needed','banned')),
  standing        TEXT NOT NULL DEFAULT 'good' CHECK (standing IN ('good','warning','final_warning','suspension_recommended','suspended','termination_recommended','banned')),
  final_warning_ack TIMESTAMP,
  verified_by     INT REFERENCES users(id),
  verified_at     TIMESTAMP,
  created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);
```

### applications

```sql
CREATE TABLE applications (
  id              TEXT PRIMARY KEY,                -- e.g. APP-2026-0147
  user_id         INT REFERENCES users(id),
  business_name   TEXT NOT NULL,
  owner_name      TEXT NOT NULL,
  owner_birthdate DATE NOT NULL,
  business_type   TEXT NOT NULL,
  registration    TEXT NOT NULL,
  registration_no TEXT,
  tin             TEXT NOT NULL,
  id_type         TEXT,
  id_number       TEXT,
  preferred_unit  TEXT,
  status          TEXT NOT NULL CHECK (status IN ('pending_verification','more_info_needed','verified','rejected','blocked')),
  check_result    TEXT NOT NULL DEFAULT 'no_match' CHECK (check_result IN ('no_match','possible_duplicate','matches_banned')),
  check_detail    TEXT,
  consent_at      TIMESTAMP,
  submitted_at    TIMESTAMP NOT NULL,
  decided_by      INT REFERENCES users(id),
  decided_at      TIMESTAMP,
  decision_reason TEXT,
  vendor_id       TEXT REFERENCES vendors(id)
);
```

### documents

```sql
CREATE TABLE documents (
  id             SERIAL PRIMARY KEY,
  application_id TEXT REFERENCES applications(id),
  vendor_id      TEXT REFERENCES vendors(id),
  doc_type       TEXT NOT NULL CHECK (doc_type IN ('government_id','selfie_with_id','dti','sec','cda','bir_2303','barangay_clearance','business_permit','sanitary_permit','fsic','authorization_letter')),
  file_key       TEXT NOT NULL,                    -- random storage name, never the original file name
  expires_on     DATE,
  review_status  TEXT NOT NULL CHECK (review_status IN ('pending','accepted','more_info_needed','rejected','replaced')),
  checklist      JSONB,
  fix_reasons    TEXT[],                           -- preset reason codes chosen by the reviewer
  staff_note     TEXT,                            -- which checks the reviewer ticked
  reviewed_by    INT REFERENCES users(id),
  reviewed_at    TIMESTAMP,
  uploaded_at    TIMESTAMP NOT NULL
);
```

### rejection_reasons

```sql
CREATE TABLE rejection_reasons (
  code      TEXT PRIMARY KEY,
  scope     TEXT NOT NULL CHECK (scope IN ('document','application','payment_proof')),
  label     TEXT NOT NULL,                         -- shown to the applicant word for word
  needs_note BOOLEAN NOT NULL DEFAULT FALSE
);
```

### document_matches

```sql
CREATE TABLE document_matches (
  id           SERIAL PRIMARY KEY,
  document_id  INT NOT NULL REFERENCES documents(id),
  field        TEXT NOT NULL,
  typed_value  TEXT,
  read_value   TEXT,                             -- NULL when OCR could not read it
  result       TEXT NOT NULL CHECK (result IN ('match','check','mismatch','unread','expired')),
  score        INT CHECK (score BETWEEN 0 AND 100),
  checked_at   TIMESTAMP NOT NULL
);
```

### units

```sql
CREATE TABLE units (
  code       TEXT PRIMARY KEY,                     -- e.g. 103
  floor      INT NOT NULL,
  size_m2    NUMERIC(6,2) NOT NULL CHECK (size_m2 > 0),
  base_rent  NUMERIC(10,2) NOT NULL CHECK (base_rent > 0),
  unit_type  TEXT NOT NULL,
  location   TEXT,
  status     TEXT NOT NULL CHECK (status IN ('available','occupied','reserved','archived'))
);
```

### leases

```sql
CREATE TABLE leases (
  id            SERIAL PRIMARY KEY,
  vendor_id     TEXT NOT NULL REFERENCES vendors(id),
  unit_code     TEXT NOT NULL REFERENCES units(code),
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL CHECK (end_date > start_date),
  monthly_rent  NUMERIC(10,2) NOT NULL,
  deposit       NUMERIC(10,2) NOT NULL DEFAULT 0,
  status        TEXT NOT NULL CHECK (status IN ('active','conditional','ending','ended','terminated')),
  permit_due    DATE,                              -- only for conditional assignments
  end_reason    TEXT
);
```

### permits

```sql
CREATE TABLE permits (
  id           SERIAL PRIMARY KEY,
  vendor_id    TEXT NOT NULL REFERENCES vendors(id),
  permit_type  TEXT NOT NULL CHECK (permit_type IN ('new','renewal','special','amended')),
  permit_no    TEXT NOT NULL,
  valid_from   DATE,
  expires_on   DATE NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('pending_review','approved','expiring','expired','rejected','city_verification')),
  checklist    JSONB,
  reviewed_by  INT REFERENCES users(id),
  reviewed_at  TIMESTAMP,
  reject_reason TEXT,                             -- rejection_reasons.code or free text
  uploaded_at  TIMESTAMP NOT NULL,
  line_of_business  TEXT,
  address_on_permit TEXT,
  issuer       TEXT,
  event_name   TEXT,                              -- special / temporary permits only
  amendment_note TEXT,                            -- amended permits only: what changed
  review_note  TEXT                               -- message shown to the vendor
);
```

### reservations

```sql
CREATE TABLE reservations (
  id          SERIAL PRIMARY KEY,
  vendor_id   TEXT NOT NULL REFERENCES vendors(id),
  unit_code   TEXT NOT NULL REFERENCES units(code),
  fee         NUMERIC(10,2) NOT NULL CHECK (fee > 0),
  created_at  TIMESTAMP NOT NULL,
  hold_until  TIMESTAMPTZ NOT NULL,                -- unit is released after this unless a proof is accepted or in review
  status      TEXT NOT NULL CHECK (status IN ('holding','proof_in_review','confirmed','lapsed','cancelled')),
  closed_at   TIMESTAMPTZ
);
```

### payment_proofs

```sql
CREATE TABLE payment_proofs (
  id           SERIAL PRIMARY KEY,
  vendor_id    TEXT NOT NULL REFERENCES vendors(id),
  purpose      TEXT NOT NULL CHECK (purpose IN ('reservation_fee','rent','penalty','other')),
  reservation_id INT REFERENCES reservations(id),
  amount       NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  paid_on      DATE NOT NULL,
  reference    TEXT NOT NULL,
  file_key     TEXT NOT NULL,
  vendor_note  TEXT,
  status       TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected')),
  reject_reason TEXT REFERENCES rejection_reasons(code),
  staff_note   TEXT,
  reviewed_by  INT REFERENCES users(id),
  reviewed_at  TIMESTAMP,
  payment_id   INT,                              -- set when accepted and posted to payments
  submitted_at TIMESTAMPTZ NOT NULL
);
```

### charges

```sql
CREATE TABLE charges (
  id         SERIAL PRIMARY KEY,
  vendor_id  TEXT NOT NULL REFERENCES vendors(id),
  charge_type TEXT NOT NULL CHECK (charge_type IN ('base_rent','utilities','late_penalty','final_charge','other')),
  period     TEXT NOT NULL,                        -- YYYY-MM
  due_date   DATE NOT NULL,
  amount     NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  posted_by  INT REFERENCES users(id),
  posted_at  TIMESTAMP NOT NULL,
  UNIQUE (vendor_id, charge_type, period)
);
```

### payments

```sql
CREATE TABLE payments (
  id          SERIAL PRIMARY KEY,
  vendor_id   TEXT NOT NULL REFERENCES vendors(id),
  reference   TEXT NOT NULL UNIQUE,                -- official receipt or adjustment number
  kind        TEXT NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','reversal','waiver')),
  amount      NUMERIC(10,2) NOT NULL,              -- negative for reversals
  paid_on     DATE NOT NULL,
  reason      TEXT,                                -- required for reversal and waiver
  recorded_by INT REFERENCES users(id),
  recorded_at TIMESTAMP NOT NULL,
  CHECK (kind = 'payment' OR reason IS NOT NULL)
);
```

### violations

```sql
CREATE TABLE violations (
  id          SERIAL PRIMARY KEY,
  vendor_id   TEXT NOT NULL REFERENCES vendors(id),
  vtype       TEXT NOT NULL CHECK (vtype IN ('late_payment','expired_permit','missing_permit','conditional_permit_missed','space_misuse','subleasing','safety_rule','sanitation','other_rule')),
  description TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('active','under_dispute','removed','expired')),
  source      TEXT NOT NULL CHECK (source IN ('system','staff')),
  recorded_by INT REFERENCES users(id),
  recorded_at TIMESTAMP NOT NULL
);
```

### disputes

```sql
CREATE TABLE disputes (
  id           SERIAL PRIMARY KEY,
  violation_id INT NOT NULL REFERENCES violations(id),
  explanation  TEXT NOT NULL,
  decision     TEXT CHECK (decision IN ('upheld','removed')),
  decision_reason TEXT,
  decided_by   INT REFERENCES users(id),
  filed_at     TIMESTAMP NOT NULL,
  decided_at   TIMESTAMP
);
```

### bans

```sql
CREATE TABLE bans (
  id              SERIAL PRIMARY KEY,
  vendor_id       TEXT NOT NULL REFERENCES vendors(id),
  id_number       TEXT NOT NULL,
  tin             TEXT NOT NULL,
  registration_no TEXT NOT NULL,
  owner_name      TEXT NOT NULL,
  owner_birthdate DATE NOT NULL,
  email           TEXT,
  mobile          TEXT,
  reason          TEXT NOT NULL,
  banned_by       INT REFERENCES users(id),
  banned_at       TIMESTAMP NOT NULL,
  lifted_by       INT REFERENCES users(id),
  lifted_at       TIMESTAMP,
  lift_reason     TEXT
);
```

### notifications

```sql
CREATE TABLE notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id),
  category   TEXT NOT NULL CHECK (category IN ('payment','permit','violation','application','security','lease')),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL
);
```

### system_counters

```sql
CREATE TABLE system_counters (
  id         SERIAL PRIMARY KEY,
  counter    TEXT NOT NULL CHECK (counter IN ('failed_login','access_denied','rejected_permit','permit_upload','duplicate_payment','assignment_conflict','application_flagged','server_error')),
  subject    TEXT,                                 -- user email, vendor id, unit, or reference
  detail     TEXT,
  created_at TIMESTAMP NOT NULL
);
```

### audit_log

```sql
CREATE TABLE audit_log (
  id         SERIAL PRIMARY KEY,
  actor_id   INT REFERENCES users(id),             -- NULL = system job
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  ip_address TEXT,
  result     TEXT NOT NULL DEFAULT 'success',
  before_val JSONB,
  after_val  JSONB,
  created_at TIMESTAMP NOT NULL
);
```

### v_overdue

```sql
CREATE VIEW v_overdue AS
-- Payments are applied to the oldest charges first (FIFO by due date). A charge is overdue
-- when part of it is still unpaid after its due date. days_late is computed at read time.
WITH paid AS (
  SELECT v.id AS vendor_id, COALESCE((SELECT SUM(amount) FROM payments p WHERE p.vendor_id = v.id), 0) AS total_paid
  FROM vendors v
), running AS (
  SELECT c.*, SUM(c.amount) OVER (PARTITION BY c.vendor_id ORDER BY c.due_date, c.id) AS cum
  FROM charges c
)
SELECT r.vendor_id, r.id AS charge_id, r.charge_type, r.period, r.due_date, r.amount,
       LEAST(r.amount, GREATEST(r.cum - p.total_paid, 0)) AS unpaid,
       (now() AT TIME ZONE 'Asia/Manila')::date - r.due_date AS days_late
FROM running r JOIN paid p ON p.vendor_id = r.vendor_id
WHERE r.due_date < (now() AT TIME ZONE 'Asia/Manila')::date
  AND r.cum - p.total_paid > 0;
```

### v_holds_to_release

```sql
CREATE VIEW v_holds_to_release AS
SELECT r.* FROM reservations r
WHERE r.status = 'holding' AND r.hold_until <= now();
```

### v_permit_status

```sql
CREATE VIEW v_permit_status AS
SELECT p.*,
  CASE
    WHEN p.status IN ('pending_review','rejected','city_verification') THEN p.status
    WHEN p.expires_on < (now() AT TIME ZONE 'Asia/Manila')::date THEN 'expired'
    WHEN p.expires_on <= (now() AT TIME ZONE 'Asia/Manila')::date + 30 THEN 'expiring'
    ELSE 'approved'
  END AS live_status,
  p.expires_on - (now() AT TIME ZONE 'Asia/Manila')::date AS days_to_expiry
FROM permits p;
```

## Demo data at a glance

| Table | Rows in seed (counted after loading) |
|---|---|
| settings | 17 |
| users | 100 |
| vendors | 91 |
| applications | 6 |
| documents | 11 |
| rejection_reasons | 22 |
| document_matches | 14 |
| units | 10 |
| leases | 8 |
| permits | 86 |
| reservations | 2 |
| payment_proofs | 4 |
| charges | 23 |
| payments | 8 |
| violations | 10 |
| disputes | 1 |
| bans | 2 |
| notifications | 9 |
| system_counters | 14 |
| audit_log | 14 |

Demo accounts and what each one shows: `01-SETUP-GUIDE.md` section 4.4.

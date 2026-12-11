-- =====================================================================
-- RentTrack demo database: schema + synthetic records (PostgreSQL / Supabase)
-- ALL DATA IS FICTIONAL. Names, IDs, TINs, permit numbers, emails and
-- phone numbers are made up for the class demo. Do not use real people.
-- Demo "today" is 2026-12-10. Every demo password is: Demo@2026!
--   (stored as a bcrypt hash of that text; regenerate if your app uses
--    a different hashing library)
-- Run on an empty database:  psql -f renttrack_demo_seed.sql
-- =====================================================================

BEGIN;

DROP TABLE IF EXISTS payment_proofs, reservations, document_matches, rejection_reasons, audit_log, system_counters, notifications, disputes, violations, bans,
  payments, charges, permits, leases, units, documents, applications, vendors, users, settings CASCADE;

-- ---------- Settings ----------
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  description TEXT
);

-- ---------- Users (staff and vendor logins) ----------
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

-- ---------- Vendors (verified businesses) ----------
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

-- ---------- Applications (before a vendor is verified) ----------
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

-- ---------- Identity and business documents ----------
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

-- ---------- Preset reasons and automatic match results ----------
CREATE TABLE rejection_reasons (
  code      TEXT PRIMARY KEY,
  scope     TEXT NOT NULL CHECK (scope IN ('document','application','payment_proof')),
  label     TEXT NOT NULL,                         -- shown to the applicant word for word
  needs_note BOOLEAN NOT NULL DEFAULT FALSE
);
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

-- ---------- Units ----------
CREATE TABLE units (
  code       TEXT PRIMARY KEY,                     -- e.g. 103
  floor      INT NOT NULL,
  size_m2    NUMERIC(6,2) NOT NULL CHECK (size_m2 > 0),
  base_rent  NUMERIC(10,2) NOT NULL CHECK (base_rent > 0),
  unit_type  TEXT NOT NULL,
  location   TEXT,
  status     TEXT NOT NULL CHECK (status IN ('available','occupied','reserved','archived'))
);

-- ---------- Leases ----------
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

-- ---------- Business permits ----------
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

-- ---------- Reservations (unit holds) and payment proofs ----------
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

-- ---------- Ledger: charges and payments (append-only) ----------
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

-- ---------- Violations, disputes, bans ----------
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

-- ---------- Notifications, counters, audit ----------
CREATE TABLE notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id),
  category   TEXT NOT NULL CHECK (category IN ('payment','permit','violation','application','security','lease')),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL
);
CREATE TABLE system_counters (
  id         SERIAL PRIMARY KEY,
  counter    TEXT NOT NULL CHECK (counter IN ('failed_login','access_denied','rejected_permit','permit_upload','duplicate_payment','assignment_conflict','application_flagged','server_error')),
  subject    TEXT,                                 -- user email, vendor id, unit, or reference
  detail     TEXT,
  created_at TIMESTAMP NOT NULL
);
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

-- =====================================================================
-- DATA
-- =====================================================================

INSERT INTO settings (key, value, description) VALUES
('rent_due_day','5','Day of month rent is due'),
('grace_days','5','Days after due date before penalty'),
('late_penalty_pct','3','Penalty % of overdue amount'),
('penalty_repeat_days','30','Repeat penalty while unpaid'),
('final_warning_at','2','Violations for final warning'),
('suspension_at','3','Violations for suspension recommendation'),
('termination_at','4','Violations for termination recommendation'),
('termination_unpaid_days','90','Unpaid days for termination recommendation'),
('violation_window_months','12','How long a violation counts'),
('dispute_window_days','7','Days to dispute a violation'),
('expired_permit_grace_days','7','Days before an expired permit becomes a violation'),
('conditional_permit_days','30','Days to upload a permit after conditional assignment'),
('max_login_attempts','5','Failed logins before lockout'),
('lockout_minutes','15','Lockout length'),
('idle_timeout_minutes','15','Session idle timeout'),
('password_min_length','10','Minimum password length'),
('rejected_application_retention_days','90','Then documents are deleted');

-- bcrypt hash below = "Demo@2026!" (cost 12). Replace if your library differs.
INSERT INTO users (id, full_name, email, mobile, role, status, password_hash, email_verified, mobile_verified, failed_logins, last_login, created_at) VALUES
(1,'Andrea Reyes','admin@renttrack.demo','09170000001','system_admin','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 08:02','2026-08-01'),
(2,'Miguel Perez','pm@renttrack.demo','09170000002','property_manager','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 08:15','2026-08-01'),
(3,'Liza Garcia','finance@renttrack.demo','09170000003','finance_officer','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 08:30','2026-08-01'),
(4,'Carmen Ocampo','compliance@renttrack.demo','09170000004','compliance_officer','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 08:40','2026-08-01'),
(5,'Rafael Dizon','leasing@renttrack.demo','09170000005','leasing_officer','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-09 16:10','2026-08-01'),
(6,'Joy Bernal','frontdesk@renttrack.demo','09170000006','front_desk','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 07:55','2026-08-01'),
-- vendor logins
(10,'Rosa M. Santos','rosa@kusinanirosa.demo','09175550143','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 09:00','2026-11-18'),
(11,'Juan Dela Cruz','juan@johnscoffee.demo','09170004421','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-01 09:02','2026-08-20'),
(12,'Bea Villanueva','bea@boutique7.demo','09171230008','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 10:20','2026-01-20'),
(13,'Ramon Tan','ramon@techhaven.demo','09171230001','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-01 08:00','2025-12-15'),
(14,'Lito Mendoza','lito@kusinaexpress.demo','09171230005','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 11:04','2026-02-10'),
(15,'Carla M. Reyes','carla@nagaprints.demo','09171230012','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-11-30 14:00','2026-11-12'),
(18,'Mila Soriano','mila@sarisariexpress.demo','09171230111','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-10 19:40','2026-12-03'),
(19,'Rey Bonifacio','rey@bicolbrew.demo','09171230112','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-12-05 10:00','2026-12-01'),
(16,'Nilo Abad','owner@oldkiosk.demo','09171230090','vendor','banned','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,3,'2026-06-02 10:00','2025-03-01'),
(17,'Dante R. Velasco','dante@luckymobile-old.demo','09181112290','vendor','banned','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-03-10 09:00','2025-06-01'),
-- applicants (not yet verified)
(20,'Dante R. Velasco','dante.velasco@luckymobile.demo','09182222290','applicant','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-11-17 13:00','2026-11-17'),
(21,'Ana L. Bautista','ana@bicolpili.demo','09171230144','applicant','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-11-16 15:00','2026-11-16'),
(22,'Jose P. Cruz','jose@jcruztailoring.demo','09171230142','applicant','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-11-15 10:00','2026-11-15'),
(23,'Mark T. Lim','mark@quickbites.demo','09171230137','applicant','deactivated','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,'2026-11-10 09:00','2026-11-10');
SELECT setval('users_id_seq', 100);

INSERT INTO vendors (id, user_id, business_name, owner_name, owner_birthdate, business_type, registration, registration_no, tin, id_type, id_number, identity_status, standing, final_warning_ack, verified_by, verified_at, created_at) VALUES
('V-101',13,'Tech Haven','Ramon Tan','1985-07-02','retail','DTI','DTI-DEMO-0101','100-200-301-000','Driver''s license','DL-DEMO-0101','verified','good',NULL,4,'2025-12-20','2025-12-15'),
('V-103',10,'Kusina ni Rosa','Rosa M. Santos','1988-04-12','food','DTI','DTI-DEMO-0103','123-456-789-000','PhilSys National ID','PSN-DEMO-4471','verified','good',NULL,4,'2026-11-20 15:30','2026-11-18'),
('V-104',11,'John''s Coffee','Juan Dela Cruz','1990-02-14','food','DTI','DTI-DEMO-0104','100-200-304-000','UMID','UMID-DEMO-0104','verified','suspension_recommended',NULL,4,'2026-08-25','2026-08-20'),
('V-108',12,'Boutique 7','Bea Villanueva','1992-11-30','retail','DTI','DTI-DEMO-0108','100-200-308-000','Passport','P-DEMO-0108','verified','final_warning','2026-12-10 10:21',4,'2026-01-25','2026-01-20'),
('V-205',14,'Kusina Express','Lito Mendoza','1983-05-19','food','SEC','SEC-DEMO-0205','100-200-205-000','PRC ID','PRC-DEMO-0205','reverification_needed','warning',NULL,4,'2026-02-15','2026-02-10'),
('V-110',15,'Naga Prints Hub','Carla M. Reyes','1995-09-09','services','DTI','DTI-DEMO-0110','100-200-310-000','PhilSys National ID','PSN-DEMO-0110','verified','good',NULL,4,'2026-11-14','2026-11-12'),
('V-111',18,'Sari-Sari Express','Mila Soriano','1990-06-18','retail','DTI','DTI-DEMO-0111','100-200-311-000','PhilSys National ID','PSN-DEMO-0111','verified','good',NULL,4,'2026-12-08 11:00','2026-12-03'),
('V-112',19,'Bicol Brew','Rey Bonifacio','1986-02-27','food','DTI','DTI-DEMO-0112','100-200-312-000','UMID','UMID-DEMO-0112','verified','good',NULL,4,'2026-12-04 15:00','2026-12-01'),
-- V-097: a former vendor (no login, lease ended 2025) whose owner shares a name and birthdate with applicant APP-2026-0142.
-- Different ID and TIN, so the registry check flags a possible duplicate for staff, not a block.
('V-097',NULL,'Cruz Shoe Repair','Jose P. Cruz','1987-06-06','services','DTI','DTI-DEMO-0097','100-200-097-000','PhilSys National ID','PSN-DEMO-0097','verified','good',NULL,4,'2024-03-02 10:00','2024-03-01'),
('V-090',16,'Old Kiosk','Nilo Abad','1979-01-05','retail','DTI','DTI-DEMO-0090','100-200-090-000','Driver''s license','DL-DEMO-0090','banned','banned',NULL,4,'2025-03-05','2025-03-01'),
('V-066',17,'Lucky Mobile (old)','Dante R. Velasco','1979-08-22','retail','DTI','DTI-DEMO-0066','552-552-552-000','Driver''s license','DL-DEMO-7781','banned','banned',NULL,4,'2025-06-05','2025-06-01');

INSERT INTO applications (id, user_id, business_name, owner_name, owner_birthdate, business_type, registration, registration_no, tin, id_type, id_number, preferred_unit, status, check_result, check_detail, consent_at, submitted_at, decided_by, decided_at, decision_reason, vendor_id) VALUES
('APP-2026-0139',15,'Naga Prints Hub','Carla M. Reyes','1995-09-09','services','DTI','DTI-DEMO-0110','100-200-310-000','PhilSys National ID','PSN-DEMO-0110','102','verified','no_match',NULL,'2026-11-12 09:10','2026-11-12 09:10',4,'2026-11-14 11:00','All checks passed','V-110'),
('APP-2026-0137',23,'Quick Bites Express','Mark T. Lim','1991-03-03','food','DTI','DTI-DEMO-0137','100-200-137-000','Driver''s license','DL-DEMO-0137',NULL,'rejected','no_match',NULL,'2026-11-10 08:00','2026-11-10 08:00',4,'2026-11-12 10:00','DTI certificate business name does not match the Mayor''s Permit',NULL),
('APP-2026-0142',22,'J. Cruz Tailoring','Jose P. Cruz','1987-06-06','services','DTI','DTI-DEMO-0142','100-200-142-000','PhilSys National ID','PSN-DEMO-0142','202','pending_verification','possible_duplicate','Name and birthdate match former vendor V-097 (different ID and TIN); check ID photos','2026-11-15 10:05','2026-11-15 10:05',NULL,NULL,NULL,NULL),
('APP-2026-0144',21,'Bicol Pili Delights','Ana L. Bautista','1993-12-01','food','DTI','DTI-DEMO-0144','100-200-144-000','Passport','P-DEMO-0144','107','more_info_needed','no_match',NULL,'2026-11-16 15:20','2026-11-16 15:20',4,'2026-11-18 09:00','Sanitary Permit photo is cut off. Upload the whole page.',NULL),
('APP-2026-0145',20,'Lucky Mobile Accessories','Dante R. Velasco','1979-08-22','retail','DTI','DTI-DEMO-0145','552-552-552-000','Driver''s license','DL-DEMO-7781','201','blocked','matches_banned','Exact match with banned vendor V-066 on TIN and ID number','2026-11-17 13:30','2026-11-17 13:30',NULL,NULL,NULL,NULL),
('APP-2026-0147',10,'Kusina ni Rosa','Rosa M. Santos','1988-04-12','food','DTI','DTI-DEMO-0103','123-456-789-000','PhilSys National ID','PSN-DEMO-4471','103','verified','no_match',NULL,'2026-11-18 16:12','2026-11-18 16:12',4,'2026-11-20 15:30','All checks passed after Sanitary Permit re-upload','V-103');

INSERT INTO documents (application_id, vendor_id, doc_type, file_key, expires_on, review_status, checklist, reviewed_by, reviewed_at, uploaded_at, fix_reasons, staff_note) VALUES
('APP-2026-0147','V-103','government_id','f/7c1e9a0b.jpg',NULL,'accepted','{"clear":true,"name_dob_match":true,"not_expired":true}',4,'2026-11-19 10:00','2026-11-18 16:05',NULL,NULL),
('APP-2026-0147','V-103','selfie_with_id','f/2b8d4e11.jpg',NULL,'accepted','{"same_id":true,"face_match":true}',4,'2026-11-19 10:02','2026-11-18 16:06',NULL,NULL),
('APP-2026-0147','V-103','dti','f/9f3a2c77.pdf','2031-03-01','accepted','{"name_match":true,"owner_match":true,"valid":true}',4,'2026-11-19 10:04','2026-11-18 16:07',NULL,NULL),
('APP-2026-0147','V-103','bir_2303','f/4d6b1e20.pdf',NULL,'accepted','{"tin_match":true,"name_match":true}',4,'2026-11-19 10:05','2026-11-18 16:08',NULL,NULL),
('APP-2026-0147','V-103','barangay_clearance','f/a1c0de55.jpg','2026-12-31','accepted','{"current_year":true,"name_match":true}',4,'2026-11-19 10:06','2026-11-18 16:09',NULL,NULL),
('APP-2026-0147','V-103','business_permit','f/5e7f9012.pdf','2027-12-31','accepted','{"type":true,"issuer":true,"business":true,"place":true,"line":true,"valid":true,"authentic":true,"unique":true}',4,'2026-11-20 15:28','2026-11-18 16:10',NULL,NULL),
('APP-2026-0147','V-103','sanitary_permit','f/0b33c9d8.jpg','2026-12-31','replaced','{"clear":false}',4,'2026-11-19 10:10','2026-11-18 16:11',ARRAY['blurry_dark','cut_off'],'The expiration date at the bottom is cut off. Please upload a full, well-lit scan.'),
('APP-2026-0147','V-103','sanitary_permit','f/6c22aa41.pdf','2026-12-31','accepted','{"clear":true,"not_expired":true,"name_match":true}',4,'2026-11-20 15:25','2026-11-20 08:40',NULL,NULL),
('APP-2026-0145',NULL,'government_id','f/de11f0aa.jpg','2028-08-22','pending',NULL,NULL,NULL,'2026-11-17 13:20',NULL,NULL),
('APP-2026-0144',NULL,'sanitary_permit','f/c0ffee12.jpg','2026-12-31','more_info_needed','{"clear":false}',4,'2026-11-18 09:00','2026-11-16 15:10',ARRAY['cut_off'],'Upload the whole page.'),
(NULL,'V-205','sanitary_permit','f/1a2b3c4d.pdf','2026-12-01','pending',NULL,NULL,NULL,'2026-02-10 09:00',NULL,NULL);

INSERT INTO rejection_reasons (code, scope, label, needs_note) VALUES
('blurry_dark','document','Photo is blurry or too dark',FALSE),
('cut_off','document','Part of the document is cut off',FALSE),
('expired','document','Document is expired',FALSE),
('name_mismatch','document','Name doesn''t match your ID',FALSE),
('permit_not_owner','document','Permit is not issued to this business or owner',FALSE),
('business_mismatch','document','Business name doesn''t match your registration',FALSE),
('number_mismatch','document','Number doesn''t match what you typed',FALSE),
('wrong_document','document','Wrong document uploaded',FALSE),
('selfie_mismatch','document','Selfie doesn''t match the ID photo',FALSE),
('edited','document','Document appears edited',FALSE),
('other_doc','document','Other',TRUE),
('fake','application','Documents appear fake or edited',FALSE),
('identity','application','Identity could not be confirmed',FALSE),
('business_type','application','Business type not allowed in this property',FALSE),
('withdrew','application','Applicant withdrew',FALSE),
('proof_amount','payment_proof','Amount doesn''t match the receipt',FALSE),
('proof_unreadable','payment_proof','Receipt is blurry or cut off',FALSE),
('proof_ref_used','payment_proof','Reference already used',FALSE),
('proof_date','payment_proof','Date doesn''t match the receipt',FALSE),
('proof_not_ours','payment_proof','Not a receipt from the property office or its bank account',FALSE),
('proof_other','payment_proof','Other',TRUE),
('other_app','application','Other',TRUE);

INSERT INTO units (code, floor, size_m2, base_rent, unit_type, location, status) VALUES
('101',1,30,15000,'stall','East wing','occupied'),
('102',1,24,12000,'stall','East wing','occupied'),
('103',1,24,15000,'stall','East wing, near entrance','occupied'),
('104',1,24,15000,'stall','East wing, near entrance','occupied'),
('105',1,28,14000,'stall','Food court','occupied'),
('106',1,20,10000,'kiosk','Lobby','available'),
('107',1,20,10000,'kiosk','Lobby','reserved'),
('108',1,32,12000,'shop','West wing','occupied'),
('201',2,40,18000,'shop','Second floor','available'),
('202',2,40,18000,'shop','Second floor','available');

-- Automatic match results for APP-2026-0147 (document ids follow the insert order above: 1 = ID, 3 = DTI, 4 = BIR, 6 = permit, 7 = first sanitary upload, 8 = second sanitary upload)
INSERT INTO document_matches (document_id, field, typed_value, read_value, result, score, checked_at) VALUES
(1,'full_name','Rosa M. Santos','ROSA MENDOZA SANTOS','match',94,'2026-11-18 16:05'),
(1,'birthdate','1988-04-12','1988-04-12','match',100,'2026-11-18 16:05'),
(1,'id_number','PSN-DEMO-4471','PSN-DEMO-4471','match',100,'2026-11-18 16:05'),
(3,'business_name','Kusina ni Rosa','KUSINA NI ROSA','match',100,'2026-11-18 16:07'),
(3,'registration_no','DTI-DEMO-0103','DTI-DEMO-0103','match',100,'2026-11-18 16:07'),
(4,'tin','123-456-789-000','123456789000','match',100,'2026-11-18 16:08'),
(4,'address','Zone 3, Barangay Tinago, Naga City','BRGY. TINAGO, NAGA CITY','check',82,'2026-11-18 16:08'),
(6,'permit_no','NC-BP-DEMO-8812','NC-BP-DEMO-8812','match',100,'2026-11-18 16:10'),
(6,'expires_on','2027-12-31','2027-12-31','match',100,'2026-11-18 16:10'),
(6,'line_of_business','Food and beverage','FOOD SERVICE','match',91,'2026-11-18 16:10'),
(7,'business_name','Kusina ni Rosa',NULL,'unread',0,'2026-11-18 16:11'),
(7,'expires_on',NULL,NULL,'unread',0,'2026-11-18 16:11'),
(8,'business_name','Kusina ni Rosa','KUSINA NI ROSA','match',100,'2026-11-20 08:40'),
(8,'expires_on',NULL,'2026-12-31','match',100,'2026-11-20 08:40');

INSERT INTO reservations (vendor_id, unit_code, fee, created_at, hold_until, status, closed_at) VALUES
('V-111','107',10000,'2026-12-09 18:00','2026-12-12 18:00+08','proof_in_review',NULL),
('V-112','201',18000,'2026-12-05 18:00','2026-12-08 18:00+08','lapsed','2026-12-08 18:00+08');

INSERT INTO payment_proofs (vendor_id, purpose, reservation_id, amount, paid_on, reference, file_key, vendor_note, status, reject_reason, staff_note, reviewed_by, reviewed_at, payment_id, submitted_at) VALUES
('V-111','reservation_fee',1,1000,'2026-12-09','OR-RS-1209','f/rs1209.jpg',NULL,'rejected','proof_amount','The receipt shows ₱1,000.00, but the reservation fee is ₱10,000.00.',3,'2026-12-09 17:00',NULL,'2026-12-09 15:20+08'),
('V-111','reservation_fee',1,10000,'2026-12-10','OR-RS-1210','f/rs1210.jpg','Paid at the cashier this afternoon.','pending',NULL,NULL,NULL,NULL,NULL,'2026-12-10 19:42+08'),
('V-104','rent',NULL,15450,'2026-12-09','DS-880214','f/ds880214.pdf','Includes the ₱450 penalty.','pending',NULL,NULL,NULL,NULL,NULL,'2026-12-10 10:05+08'),
('V-205','rent',NULL,14900,'2026-12-09','OR-2026-0915','f/or0915.jpg',NULL,'pending',NULL,NULL,NULL,NULL,NULL,'2026-12-09 16:30+08');

INSERT INTO leases (vendor_id, unit_code, start_date, end_date, monthly_rent, deposit, status, permit_due, end_reason) VALUES
('V-101','101','2026-01-01','2026-12-31',15000,30000,'ending',NULL,NULL),
('V-110','102','2026-12-01','2027-11-30',12000,24000,'conditional','2026-12-21',NULL),
('V-103','103','2026-12-01','2027-11-30',15000,30000,'active',NULL,NULL),
('V-104','104','2026-09-01','2027-08-31',15000,30000,'active',NULL,NULL),
('V-205','105','2026-02-15','2027-02-14',14000,28000,'active',NULL,NULL),
('V-108','108','2026-02-01','2027-01-31',12000,24000,'ending',NULL,NULL),
('V-090','107','2025-03-05','2026-06-03',10000,20000,'terminated',NULL,'Terminated: 4 violations in 12 months'),
('V-066','106','2025-06-05','2026-03-14',10000,20000,'terminated',NULL,'Terminated: balance unpaid 90 days');

INSERT INTO permits (vendor_id, permit_type, permit_no, valid_from, expires_on, status, checklist, reviewed_by, reviewed_at, reject_reason, uploaded_at) VALUES
('V-101','renewal','NC-BP-DEMO-0101','2026-01-15','2026-12-31','expiring','{"all":true}',4,'2026-01-20',NULL,'2026-01-16'),
('V-103','new','NC-BP-DEMO-8812','2026-11-15','2027-12-31','approved','{"type":true,"issuer":true,"business":true,"place":true,"line":true,"valid":true,"authentic":true,"unique":true}',4,'2026-11-20 15:28',NULL,'2026-11-18'),
('V-104','renewal','NC-BP-DEMO-0104','2026-12-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-01 09:05'),
('V-108','new','NC-BP-DEMO-0108','2025-11-30','2026-11-30','expired','{"all":true}',4,'2025-11-25',NULL,'2025-11-21'),
('V-108','renewal','NC-BP-DEMO-0108R','2026-11-21','2027-11-20','rejected','{"authentic":false}',4,'2026-11-26','Upload failed midway; file is unreadable. Upload again.','2026-11-26'),
('V-205','renewal','NC-BP-DEMO-0205','2026-02-01','2027-01-31','approved','{"all":true}',4,'2026-02-15',NULL,'2026-02-10');

-- Charges: November and December rent + penalties
INSERT INTO charges (vendor_id, charge_type, period, due_date, amount, posted_by, posted_at) VALUES
('V-101','base_rent','2026-11','2026-11-05',15000,3,'2026-11-01'),
('V-101','base_rent','2026-12','2026-12-05',15000,3,'2026-12-01'),
('V-104','base_rent','2026-10','2026-10-05',15000,3,'2026-10-01'),
('V-104','late_penalty','2026-10','2026-10-11',450,NULL,'2026-10-11'),
('V-104','base_rent','2026-11','2026-11-05',15000,3,'2026-11-01'),
('V-104','late_penalty','2026-11','2026-11-11',450,NULL,'2026-11-11'),
('V-104','base_rent','2026-12','2026-12-05',15000,3,'2026-12-01'),
('V-108','base_rent','2026-11','2026-11-05',12000,3,'2026-11-01'),
('V-108','late_penalty','2026-11','2026-11-11',360,NULL,'2026-11-11'),
('V-205','base_rent','2026-09','2026-09-05',14000,3,'2026-09-01'),
('V-205','utilities','2026-09','2026-09-05',900,3,'2026-09-01'),
('V-205','base_rent','2026-11','2026-11-05',14000,3,'2026-11-01'),
('V-205','late_penalty','2026-11','2026-11-11',420,NULL,'2026-11-11'),
('V-205','utilities','2026-11','2026-11-05',900,3,'2026-11-01'),
('V-103','base_rent','2026-12','2026-12-05',15000,3,'2026-12-01'),
('V-110','base_rent','2026-12','2026-12-05',12000,3,'2026-12-01'),
('V-066','base_rent','2025-12','2025-12-05',10000,3,'2025-12-01'),
('V-066','late_penalty','2025-12','2025-12-11',300,NULL,'2025-12-11'),
('V-066','base_rent','2026-01','2026-01-05',10000,3,'2026-01-01'),
('V-066','late_penalty','2026-01','2026-01-11',300,NULL,'2026-01-11'),
('V-066','base_rent','2026-02','2026-02-05',10000,3,'2026-02-01'),
('V-066','late_penalty','2026-02','2026-02-11',300,NULL,'2026-02-11'),
('V-066','final_charge','2026-03','2026-03-14',300,3,'2026-03-14');

INSERT INTO payments (vendor_id, reference, kind, amount, paid_on, reason, recorded_by, recorded_at) VALUES
('V-101','OR-2026-1101','payment',15000,'2026-11-03',NULL,3,'2026-11-03 10:00'),
('V-101','OR-2026-1201','payment',15000,'2026-12-01',NULL,3,'2026-12-01 09:15'),
('V-104','OR-2026-1012','payment',15000,'2026-10-20',NULL,3,'2026-10-20 11:00'),
('V-104','OR-2026-1120','payment',15450,'2026-11-28',NULL,3,'2026-11-28 15:00'),
('V-205','OR-2026-0915','payment',14900,'2026-09-04',NULL,3,'2026-09-15 10:30'),
('V-205','OR-2026-1118','payment',500,'2026-11-18',NULL,3,'2026-11-18 14:00'),
('V-205','ADJ-0007','reversal',-500,'2026-11-18','Duplicate entry of OR-2026-1118',3,'2026-11-18 14:20'),
('V-110','OR-2026-1205','payment',12000,'2026-12-04',NULL,3,'2026-12-04 09:30');
-- NOTE: the seed is a snapshot of 2026-12-10 (Asia/Manila). Nothing is dated after that day.
-- V-103 (Kusina ni Rosa) owes December rent with the grace period ending 2026-12-10, so the
-- overdue job posts her 3% penalty and late-payment violation on its first run after that date.

INSERT INTO violations (vendor_id, vtype, description, status, source, recorded_by, recorded_at) VALUES
('V-104','late_payment','October rent unpaid after grace days; 3% penalty ₱450.00 posted','active','system',NULL,'2026-10-11'),
('V-104','late_payment','November rent unpaid after grace days; 3% penalty ₱450.00 posted','active','system',NULL,'2026-11-11'),
('V-104','space_misuse','Tables placed in the hallway outside Unit 104 after two verbal reminders; photo attached','active','staff',2,'2026-11-26'),
('V-108','late_payment','November rent unpaid after grace days; 3% penalty ₱360.00 posted','active','system',NULL,'2026-11-11'),
('V-108','expired_permit','Permit expired Nov 30, no renewed permit within 7 days','under_dispute','system',NULL,'2026-12-07'),
('V-205','late_payment','November rent unpaid after grace days','active','system',NULL,'2026-11-11'),
('V-090','late_payment','Recorded 2025-08','expired','system',NULL,'2025-08-11'),
('V-090','sanitation','Waste left outside the kiosk overnight','active','staff',2,'2026-02-10'),
('V-090','late_payment','March rent unpaid','active','system',NULL,'2026-03-11'),
('V-090','subleasing','Kiosk run by an unregistered third party','active','staff',2,'2026-05-28');

INSERT INTO disputes (violation_id, explanation, decision, decision_reason, decided_by, filed_at, decided_at) VALUES
(5,'I uploaded the renewed permit on Nov 26 but the upload failed. Attached the official receipt from the city.',NULL,NULL,NULL,'2026-12-08 09:00',NULL);

INSERT INTO bans (vendor_id, id_number, tin, registration_no, owner_name, owner_birthdate, email, mobile, reason, banned_by, banned_at) VALUES
('V-090','DL-DEMO-0090','100-200-090-000','DTI-DEMO-0090','Nilo Abad','1979-01-05','owner@oldkiosk.demo','09171230090','4 violations in 12 months',1,'2026-06-03 14:00'),
('V-066','DL-DEMO-7781','552-552-552-000','DTI-DEMO-0066','Dante R. Velasco','1979-08-22','dante@luckymobile-old.demo','09181112290','Balance unpaid for 90 days',1,'2026-03-14 10:00');

INSERT INTO notifications (user_id, category, title, body, is_read, created_at) VALUES
(2,'violation','Suspension recommended: John''s Coffee','3 active violations in 12 months',FALSE,'2026-11-26 15:00'),
(2,'violation','Dispute received: Boutique 7','Expired permit violation; decide by Dec 15',FALSE,'2026-12-08 09:00'),
(4,'application','Application blocked: APP-2026-0145','Matches banned vendor V-066 on TIN and ID number',FALSE,'2026-11-17 13:31'),
(4,'permit','Re-verification needed: Kusina Express','Sanitary Permit expired Dec 1',FALSE,'2026-12-02 02:00'),
(5,'lease','Conditional permit due: V-110','Mayor''s Permit for Unit 102 due Dec 21',FALSE,'2026-12-10 02:00'),
(1,'security','Security alert','V-205 denied access to admin pages 5 times today',FALSE,'2026-12-10 11:04'),
(11,'violation','Violation recorded','Space misuse; you now have 3 of 4 violations',FALSE,'2026-11-26 15:00'),
(12,'violation','Final warning','You have 2 violations. Please acknowledge.',TRUE,'2026-11-27 02:00'),
(10,'payment','Rent charge posted','December base rent ₱15,000.00 due Dec 5',TRUE,'2026-12-01 06:00');

INSERT INTO system_counters (counter, subject, detail, created_at) VALUES
('failed_login','owner@oldkiosk.demo','Banned account login attempt','2026-12-10 08:01'),
('failed_login','lito@kusinaexpress.demo','Wrong password','2026-12-10 08:20'),
('access_denied','V-205','/admin/users','2026-12-10 10:40'),
('access_denied','V-205','/admin/users','2026-12-10 10:45'),
('access_denied','V-205','/admin/ledger','2026-12-10 10:52'),
('access_denied','V-205','/admin/settings','2026-12-10 10:58'),
('access_denied','V-205','/admin/users','2026-12-10 11:04'),
('rejected_permit','V-108','NC-BP-DEMO-0108R','2026-11-26 16:00'),
('duplicate_payment','OR-2026-0915','Reference already recorded','2026-12-10 09:30'),
('assignment_conflict','Unit 103','Second assignment attempt blocked','2026-11-21 10:02'),
('assignment_conflict','Unit 103','Third assignment attempt blocked','2026-11-21 10:05'),
('application_flagged','APP-2026-0145','matches_banned','2026-11-17 13:30'),
('application_flagged','APP-2026-0142','possible_duplicate','2026-11-15 10:05'),
('server_error','RT-8F2A-91C4','Report export timeout','2026-12-10 11:10');

INSERT INTO audit_log (actor_id, action, entity, ip_address, result, before_val, after_val, created_at) VALUES
(NULL,'APPLICATION_SUBMITTED','APP-2026-0147','203.0.113.14','success',NULL,'{"status":"pending_verification"}','2026-11-18 16:12'),
(4,'DOCUMENT_VIEWED','APP-2026-0147/government_id','10.0.0.24','success',NULL,NULL,'2026-11-19 10:00'),
(4,'MORE_INFO_REQUESTED','APP-2026-0147','10.0.0.24','success','{"status":"pending_verification"}','{"status":"more_info_needed"}','2026-11-19 10:10'),
(4,'APPLICANT_VERIFIED','APP-2026-0147 -> V-103','10.0.0.24','success','{"status":"more_info_needed"}','{"status":"verified","vendor":"V-103"}','2026-11-20 15:30'),
(5,'UNIT_ASSIGNED','Unit 103 -> V-103','10.0.0.31','success','{"unit":"available"}','{"unit":"occupied"}','2026-11-21 10:00'),
(5,'ASSIGNMENT_CONFLICT','Unit 103','10.0.0.32','blocked',NULL,NULL,'2026-11-21 10:02'),
(NULL,'APPLICATION_BLOCKED','APP-2026-0145','198.51.100.7','blocked',NULL,'{"match":"V-066"}','2026-11-17 13:30'),
(2,'VIOLATION_RECORDED','V-104','10.0.0.12','success','{"count":2}','{"count":3}','2026-11-26 15:00'),
(3,'PAYMENT_RECORDED','V-101 OR-2026-1201','10.0.0.20','success','{"balance":15000}','{"balance":0}','2026-12-01 09:15'),
(3,'ADJUSTMENT','V-205 ADJ-0007','10.0.0.20','success','{"balance":14820}','{"balance":15320}','2026-11-18 14:20'),
(3,'DUPLICATE_PAYMENT_BLOCKED','OR-2026-0915','10.0.0.20','blocked',NULL,NULL,'2026-12-10 09:30'),
(1,'VENDOR_BANNED','V-066','10.0.0.5','success','{"standing":"termination_recommended"}','{"standing":"banned"}','2026-03-14 10:00'),
(14,'ACCESS_DENIED','/admin/users','112.198.0.40','denied',NULL,NULL,'2026-12-10 11:04'),
(16,'LOGIN_FAILED','owner@oldkiosk.demo','112.198.0.77','denied',NULL,'{"reason":"banned"}','2026-12-10 08:01');

-- =====================================================================
-- Synthetic permit dataset: 80 fictional vendors, 20 per permit type
-- (new, renewal, special, amended). Statuses cover every review path.
-- =====================================================================
INSERT INTO users (id, full_name, email, mobile, role, status, password_hash, email_verified, mobile_verified, failed_logins, last_login, created_at) VALUES
(101,'Joan V. Belen','joan.belen1001@newpermit.demo','09176983360','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-21'),
(102,'Trisha A. Flores','trisha.flores1002@newpermit.demo','09177690306','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-16'),
(103,'Edwin J. Santos','edwin.santos1003@newpermit.demo','09172720946','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-16'),
(104,'Nina V. Dizon','nina.dizon1004@newpermit.demo','09175513674','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-01-05'),
(105,'Dante B. Navarro','dante.navarro1005@newpermit.demo','09172650441','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-09'),
(106,'Elena C. Santos','elena.santos1006@newpermit.demo','09172393608','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-04-08'),
(107,'Ariel E. Morales','ariel.morales1007@newpermit.demo','09179467819','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-14'),
(108,'Carmen D. Santos','carmen.santos1008@newpermit.demo','09176929115','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-01-17'),
(109,'Liza N. Navarro','liza.navarro1009@newpermit.demo','09172166158','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-02'),
(110,'Bea A. Belen','bea.belen1010@newpermit.demo','09179671348','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-22'),
(111,'Elena S. Morales','elena.morales1011@newpermit.demo','09179087503','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-17'),
(112,'Rhea F. Belen','rhea.belen1012@newpermit.demo','09174632979','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-23'),
(113,'Rico D. Mendoza','rico.mendoza1013@newpermit.demo','09172783754','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-09'),
(114,'Jose J. Bautista','jose.bautista1014@newpermit.demo','09176877173','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-20'),
(115,'Jun L. Castillo','jun.castillo1015@newpermit.demo','09178327304','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-05-23'),
(116,'Jose D. Tan','jose.tan1016@newpermit.demo','09173108593','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-20'),
(117,'Rico J. Belen','rico.belen1017@newpermit.demo','09177658179','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-08'),
(118,'Rhea B. Mendoza','rhea.mendoza1018@newpermit.demo','09176326731','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-27'),
(119,'Ramon L. Soriano','ramon.soriano1019@newpermit.demo','09178676586','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-26'),
(120,'Rico F. Reyes','rico.reyes1020@newpermit.demo','09175446211','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-01'),
(121,'Liza A. Tan','liza.tan1021@renewalpermit.demo','09176966953','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-24'),
(122,'Maria C. Castillo','maria.castillo1022@renewalpermit.demo','09175163351','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-11'),
(123,'Juan J. Soriano','juan.soriano1023@renewalpermit.demo','09176790134','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-25'),
(124,'Joy V. Tan','joy.tan1024@renewalpermit.demo','09178767968','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-25'),
(125,'Rosa L. Navarro','rosa.navarro1025@renewalpermit.demo','09178456619','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-18'),
(126,'Maria N. Soriano','maria.soriano1026@renewalpermit.demo','09179299427','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-07'),
(127,'Trisha S. Abad','trisha.abad1027@renewalpermit.demo','09174688825','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-28'),
(128,'Alma D. Santos','alma.santos1028@renewalpermit.demo','09174462329','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-06'),
(129,'Arnel J. Tan','arnel.tan1029@renewalpermit.demo','09176828616','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-16'),
(130,'Elena P. Ramos','elena.ramos1030@renewalpermit.demo','09176101407','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-02'),
(131,'Joy N. Morales','joy.morales1031@renewalpermit.demo','09173925067','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-17'),
(132,'Liza V. Torres','liza.torres1032@renewalpermit.demo','09176465355','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-13'),
(133,'Edwin B. Belen','edwin.belen1033@renewalpermit.demo','09175488887','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-05'),
(134,'Mark C. Soriano','mark.soriano1034@renewalpermit.demo','09176444262','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-02'),
(135,'Rhea S. Cruz','rhea.cruz1035@renewalpermit.demo','09175045335','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-16'),
(136,'Elena V. Soriano','elena.soriano1036@renewalpermit.demo','09172322359','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-20'),
(137,'Carlo R. Castillo','carlo.castillo1037@renewalpermit.demo','09175581623','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-05'),
(138,'Alma C. Torres','alma.torres1038@renewalpermit.demo','09179814702','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-27'),
(139,'Edwin T. Pascual','edwin.pascual1039@renewalpermit.demo','09176342084','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-01-04'),
(140,'Bea M. Garcia','bea.garcia1040@renewalpermit.demo','09178862948','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-08'),
(141,'Trisha P. Santos','trisha.santos1041@specialpermit.demo','09173049618','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-26'),
(142,'Ramon B. Ramos','ramon.ramos1042@specialpermit.demo','09177278681','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-05-06'),
(143,'Mila B. Abad','mila.abad1043@specialpermit.demo','09171788770','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-06'),
(144,'Nina J. Dizon','nina.dizon1044@specialpermit.demo','09177593111','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-08'),
(145,'Liza N. Dizon','liza.dizon1045@specialpermit.demo','09178853573','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-01-12'),
(146,'Carmen V. Cruz','carmen.cruz1046@specialpermit.demo','09176972062','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-19'),
(147,'Pedro A. Flores','pedro.flores1047@specialpermit.demo','09178687042','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-08'),
(148,'Grace T. Santos','grace.santos1048@specialpermit.demo','09171084032','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-04'),
(149,'Paolo V. Navarro','paolo.navarro1049@specialpermit.demo','09171513978','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-04-23'),
(150,'Joy R. Abad','joy.abad1050@specialpermit.demo','09177342400','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-28'),
(151,'Rosa R. Ocampo','rosa.ocampo1051@specialpermit.demo','09171606694','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-11'),
(152,'Rhea R. Castillo','rhea.castillo1052@specialpermit.demo','09178201829','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-12'),
(153,'Dante S. Mendoza','dante.mendoza1053@specialpermit.demo','09172419005','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-07'),
(154,'Juan N. Cruz','juan.cruz1054@specialpermit.demo','09172769648','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-28'),
(155,'Ariel S. Soriano','ariel.soriano1055@specialpermit.demo','09178097493','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-16'),
(156,'Ramon D. Navarro','ramon.navarro1056@specialpermit.demo','09176159528','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-26'),
(157,'Leo M. Valdez','leo.valdez1057@specialpermit.demo','09174041389','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-09'),
(158,'Ariel T. Padilla','ariel.padilla1058@specialpermit.demo','09175453993','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-28'),
(159,'Joy S. Rivera','joy.rivera1059@specialpermit.demo','09172786848','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-25'),
(160,'Edwin V. Torres','edwin.torres1060@specialpermit.demo','09171388221','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-18'),
(161,'Bea D. Cruz','bea.cruz1061@amendedpermit.demo','09177512004','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-15'),
(162,'Pedro R. Valdez','pedro.valdez1062@amendedpermit.demo','09177922056','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-21'),
(163,'Joan G. Bautista','joan.bautista1063@amendedpermit.demo','09172253124','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-19'),
(164,'Mark F. Garcia','mark.garcia1064@amendedpermit.demo','09173008060','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-05-19'),
(165,'Mark L. Villanueva','mark.villanueva1065@amendedpermit.demo','09173547595','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-08-13'),
(166,'Jose M. Cruz','jose.cruz1066@amendedpermit.demo','09171190103','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-06-07'),
(167,'Dante V. Belen','dante.belen1067@amendedpermit.demo','09177091456','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-09'),
(168,'Jun R. Morales','jun.morales1068@amendedpermit.demo','09173041386','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-08'),
(169,'Liza M. Lim','liza.lim1069@amendedpermit.demo','09178090342','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-14'),
(170,'Joan N. Tan','joan.tan1070@amendedpermit.demo','09175496071','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-15'),
(171,'Edwin R. Cruz','edwin.cruz1071@amendedpermit.demo','09178028364','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-23'),
(172,'Trisha V. Torres','trisha.torres1072@amendedpermit.demo','09172247665','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-09'),
(173,'Joy E. Abad','joy.abad1073@amendedpermit.demo','09171296708','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-02-15'),
(174,'Bea D. Dizon','bea.dizon1074@amendedpermit.demo','09172763680','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-07-08'),
(175,'Liza T. Padilla','liza.padilla1075@amendedpermit.demo','09176896804','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-10-08'),
(176,'Paolo F. Tan','paolo.tan1076@amendedpermit.demo','09179528522','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-04-07'),
(177,'Ariel V. Flores','ariel.flores1077@amendedpermit.demo','09176717841','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-05-18'),
(178,'Grace T. Bautista','grace.bautista1078@amendedpermit.demo','09177823374','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-03-17'),
(179,'Ramon A. Ocampo','ramon.ocampo1079@amendedpermit.demo','09177410632','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-11-04'),
(180,'Joy R. Mendoza','joy.mendoza1080@amendedpermit.demo','09174264715','vendor','active','$2b$12$cOI1KQbEpcXnyoLPXVbWf.eSSZbTN.qjXrsDUFbNIggz1FHSu7Uj6',TRUE,TRUE,0,NULL,'2026-09-27');
SELECT setval('users_id_seq', 300);
INSERT INTO vendors (id, user_id, business_name, owner_name, owner_birthdate, business_type, registration, registration_no, tin, id_type, id_number, identity_status, standing, final_warning_ack, verified_by, verified_at, created_at) VALUES
('V-1001',101,'Aling Rhea''s Siomai Station','Joan V. Belen','1982-04-13','food','DTI','DTI-DEMO-1001','300-178-840-000','Driver''s license','ID-DEMO-1001','verified','good',NULL,4,'2026-09-23','2026-09-21'),
('V-1002',102,'Turon Express Station','Trisha A. Flores','1985-06-15','food','DTI','DTI-DEMO-1002','300-988-219-000','UMID','ID-DEMO-1002','verified','good',NULL,4,'2026-09-18','2026-09-16'),
('V-1003',103,'Panicuason Bag Shop','Edwin J. Santos','1970-01-23','retail','DTI','DTI-DEMO-1003','300-245-593-000','Passport','ID-DEMO-1003','verified','good',NULL,4,'2026-07-18','2026-07-16'),
('V-1004',104,'Triangulo Kape Corner','Nina V. Dizon','1987-07-07','food','DTI','DTI-DEMO-1004','300-771-711-000','UMID','ID-DEMO-1004','verified','good',NULL,4,'2026-01-07','2026-01-05'),
('V-1005',105,'Eyewear Hub','Dante B. Navarro','1980-06-15','retail','CDA','CDA-DEMO-1005','300-563-287-000','UMID','ID-DEMO-1005','verified','good',NULL,4,'2026-09-11','2026-09-09'),
('V-1006',106,'Kuya Rosa''s Turon Express','Elena C. Santos','1962-08-19','food','DTI','DTI-DEMO-1006','300-223-735-000','PhilSys National ID','ID-DEMO-1006','verified','good',NULL,4,'2026-04-10','2026-04-08'),
('V-1007',107,'Pili Treats Hub','Ariel E. Morales','1996-04-16','food','DTI','DTI-DEMO-1007','300-784-263-000','Passport','ID-DEMO-1007','verified','good',NULL,4,'2026-02-16','2026-02-14'),
('V-1008',108,'Eyewear Express','Carmen D. Santos','1986-02-02','retail','SEC','SEC-DEMO-1008','300-587-435-000','Driver''s license','ID-DEMO-1008','verified','good',NULL,4,'2026-01-19','2026-01-17'),
('V-1009',109,'Mila''s School Supplies','Liza N. Navarro','1991-10-08','retail','DTI','DTI-DEMO-1009','300-300-762-000','Passport','ID-DEMO-1009','verified','good',NULL,4,'2026-07-04','2026-07-02'),
('V-1010',110,'Laundry Drop-off Naga','Bea A. Belen','1970-11-17','services','DTI','DTI-DEMO-1010','300-964-290-000','UMID','ID-DEMO-1010','verified','good',NULL,4,'2026-03-24','2026-03-22'),
('V-1011',111,'Concepcion Pequeña Pancit House','Elena S. Morales','1980-08-06','food','DTI','DTI-DEMO-1011','300-915-637-000','Driver''s license','ID-DEMO-1011','verified','good',NULL,4,'2026-02-19','2026-02-17'),
('V-1012',112,'Triangulo Bag Shop','Rhea F. Belen','1963-06-28','retail','DTI','DTI-DEMO-1012','300-387-669-000','PRC ID','ID-DEMO-1012','verified','good',NULL,4,'2026-10-25','2026-10-23'),
('V-1013',113,'Ate Juan''s Ukay Finds','Rico D. Mendoza','1965-06-24','retail','SEC','SEC-DEMO-1013','300-702-957-000','PhilSys National ID','ID-DEMO-1013','verified','good',NULL,4,'2026-06-11','2026-06-09'),
('V-1014',114,'Abella Barbecue Grill','Jose J. Bautista','1963-05-04','food','DTI','DTI-DEMO-1014','300-740-770-000','PRC ID','ID-DEMO-1014','verified','good',NULL,4,'2026-08-22','2026-08-20'),
('V-1015',115,'Balatas Flower Stall','Jun L. Castillo','1986-05-27','retail','DTI','DTI-DEMO-1015','300-438-396-000','PhilSys National ID','ID-DEMO-1015','verified','good',NULL,4,'2026-05-25','2026-05-23'),
('V-1016',116,'Peñafrancia Sari-Sari Store','Jose D. Tan','1972-10-04','retail','DTI','DTI-DEMO-1016','300-763-771-000','Driver''s license','ID-DEMO-1016','verified','good',NULL,4,'2026-06-22','2026-06-20'),
('V-1017',117,'Tinago Bicol Express Corner','Rico J. Belen','1970-03-18','food','DTI','DTI-DEMO-1017','300-123-116-000','Driver''s license','ID-DEMO-1017','verified','good',NULL,4,'2026-03-10','2026-03-08'),
('V-1018',118,'Pili Treats Plus','Rhea B. Mendoza','1994-05-11','food','DTI','DTI-DEMO-1018','300-111-742-000','Passport','ID-DEMO-1018','verified','good',NULL,4,'2026-11-29','2026-11-27'),
('V-1019',119,'Triangulo Nail Salon','Ramon L. Soriano','1983-04-12','services','DTI','DTI-DEMO-1019','300-789-694-000','Driver''s license','ID-DEMO-1019','verified','good',NULL,4,'2026-08-28','2026-08-26'),
('V-1020',120,'Santa Cruz Computer Rental','Rico F. Reyes','1967-05-12','services','DTI','DTI-DEMO-1020','300-646-322-000','PRC ID','ID-DEMO-1020','verified','good',NULL,4,'2026-02-03','2026-02-01'),
('V-1021',121,'Lerma School Supplies','Liza A. Tan','2000-11-16','retail','CDA','CDA-DEMO-1021','300-628-130-000','Passport','ID-DEMO-1021','verified','good',NULL,4,'2026-03-26','2026-03-24'),
('V-1022',122,'Flower Stall Hub','Maria C. Castillo','1985-05-07','retail','DTI','DTI-DEMO-1022','300-596-209-000','PhilSys National ID','ID-DEMO-1022','verified','good',NULL,4,'2026-02-13','2026-02-11'),
('V-1023',123,'Pacol Tapsilog Stall','Juan J. Soriano','1984-11-27','food','DTI','DTI-DEMO-1023','300-189-927-000','UMID','ID-DEMO-1023','verified','good',NULL,4,'2026-02-27','2026-02-25'),
('V-1024',124,'Kape Corner ni Nanay','Joy V. Tan','1987-06-06','food','DTI','DTI-DEMO-1024','300-906-458-000','UMID','ID-DEMO-1024','verified','good',NULL,4,'2026-06-27','2026-06-25'),
('V-1025',125,'Bakeshop Station','Rosa L. Navarro','1983-02-11','food','DTI','DTI-DEMO-1025','300-741-374-000','Passport','ID-DEMO-1025','verified','good',NULL,4,'2026-03-20','2026-03-18'),
('V-1026',126,'Beauty Corner Naga','Maria N. Soriano','1988-06-04','retail','DTI','DTI-DEMO-1026','300-534-460-000','Driver''s license','ID-DEMO-1026','verified','good',NULL,4,'2026-09-09','2026-09-07'),
('V-1027',127,'Del Rosario School Supplies','Trisha S. Abad','1992-08-11','retail','DTI','DTI-DEMO-1027','300-375-434-000','PhilSys National ID','ID-DEMO-1027','verified','good',NULL,4,'2026-11-30','2026-11-28'),
('V-1028',128,'Mang Arnel''s Bag Shop','Alma D. Santos','1971-06-08','retail','CDA','CDA-DEMO-1028','300-822-416-000','PhilSys National ID','ID-DEMO-1028','verified','good',NULL,4,'2026-11-08','2026-11-06'),
('V-1029',129,'Cararayan Kusina','Arnel J. Tan','1992-11-22','food','DTI','DTI-DEMO-1029','300-361-600-000','Driver''s license','ID-DEMO-1029','verified','good',NULL,4,'2026-10-18','2026-10-16'),
('V-1030',130,'Tinago Shoe Stop','Elena P. Ramos','1979-09-27','retail','SEC','SEC-DEMO-1030','300-934-520-000','PhilSys National ID','ID-DEMO-1030','verified','good',NULL,4,'2026-10-04','2026-10-02'),
('V-1031',131,'Bag Shop Corner','Joy N. Morales','1983-06-06','retail','DTI','DTI-DEMO-1031','300-989-492-000','PhilSys National ID','ID-DEMO-1031','verified','good',NULL,4,'2026-09-19','2026-09-17'),
('V-1032',132,'Pancit House Corner','Liza V. Torres','1970-09-22','food','SEC','SEC-DEMO-1032','300-645-730-000','PRC ID','ID-DEMO-1032','verified','good',NULL,4,'2026-11-15','2026-11-13'),
('V-1033',133,'Jose''s Eyewear','Edwin B. Belen','1979-05-27','retail','DTI','DTI-DEMO-1033','300-568-272-000','Passport','ID-DEMO-1033','verified','good',NULL,4,'2026-06-07','2026-06-05'),
('V-1034',134,'Panicuason Laundry Drop-off','Mark C. Soriano','1991-11-24','services','DTI','DTI-DEMO-1034','300-582-107-000','PhilSys National ID','ID-DEMO-1034','verified','good',NULL,4,'2026-09-04','2026-09-02'),
('V-1035',135,'Mang Leo''s Bag Shop','Rhea S. Cruz','1989-04-27','retail','SEC','SEC-DEMO-1035','300-317-481-000','Passport','ID-DEMO-1035','verified','good',NULL,4,'2026-11-18','2026-11-16'),
('V-1036',136,'Tabuco Flower Stall','Elena V. Soriano','1967-04-24','retail','DTI','DTI-DEMO-1036','300-804-261-000','PhilSys National ID','ID-DEMO-1036','verified','good',NULL,4,'2026-11-22','2026-11-20'),
('V-1037',137,'Ate Noel''s Bakeshop','Carlo R. Castillo','1962-08-17','food','DTI','DTI-DEMO-1037','300-210-912-000','Passport','ID-DEMO-1037','verified','good',NULL,4,'2026-08-07','2026-08-05'),
('V-1038',138,'Joy''s Plant Shop','Alma C. Torres','1991-08-12','retail','DTI','DTI-DEMO-1038','300-382-403-000','PhilSys National ID','ID-DEMO-1038','verified','good',NULL,4,'2026-03-01','2026-02-27'),
('V-1039',139,'San Francisco Eyewear','Edwin T. Pascual','2001-08-18','retail','DTI','DTI-DEMO-1039','300-501-194-000','Passport','ID-DEMO-1039','verified','good',NULL,4,'2026-01-06','2026-01-04'),
('V-1040',140,'Textile Shop ni Nanay','Bea M. Garcia','1992-04-11','retail','DTI','DTI-DEMO-1040','300-626-981-000','Driver''s license','ID-DEMO-1040','verified','good',NULL,4,'2026-07-10','2026-07-08'),
('V-1041',141,'Tabuco Halo-Halo Spot','Trisha P. Santos','2000-09-06','food','CDA','CDA-DEMO-1041','300-322-700-000','PhilSys National ID','ID-DEMO-1041','verified','good',NULL,4,'2026-06-28','2026-06-26'),
('V-1042',142,'Abella Beauty Corner','Ramon B. Ramos','1978-03-17','retail','DTI','DTI-DEMO-1042','300-137-323-000','PRC ID','ID-DEMO-1042','verified','good',NULL,4,'2026-05-08','2026-05-06'),
('V-1043',143,'Key Duplication Hub','Mila B. Abad','1974-11-21','services','CDA','CDA-DEMO-1043','300-767-167-000','Driver''s license','ID-DEMO-1043','verified','good',NULL,4,'2026-02-08','2026-02-06'),
('V-1044',144,'Mang Arnel''s Computer Rental','Nina J. Dizon','1993-01-18','services','DTI','DTI-DEMO-1044','300-132-115-000','UMID','ID-DEMO-1044','verified','good',NULL,4,'2026-02-10','2026-02-08'),
('V-1045',145,'Mang Arnel''s Sari-Sari Store','Liza N. Dizon','1987-05-21','retail','DTI','DTI-DEMO-1045','300-176-865-000','Passport','ID-DEMO-1045','verified','good',NULL,4,'2026-01-14','2026-01-12'),
('V-1046',146,'Aling Rhea''s School Supplies','Carmen V. Cruz','1988-11-19','retail','DTI','DTI-DEMO-1046','300-121-765-000','Driver''s license','ID-DEMO-1046','verified','good',NULL,4,'2026-11-21','2026-11-19'),
('V-1047',147,'Flower Stall Corner','Pedro A. Flores','1963-06-24','retail','DTI','DTI-DEMO-1047','300-780-582-000','Passport','ID-DEMO-1047','verified','good',NULL,4,'2026-02-10','2026-02-08'),
('V-1048',148,'Liboton School Supplies','Grace T. Santos','2000-05-05','retail','DTI','DTI-DEMO-1048','300-198-332-000','Driver''s license','ID-DEMO-1048','verified','good',NULL,4,'2026-10-06','2026-10-04'),
('V-1049',149,'Tabuco Toy Box','Paolo V. Navarro','1980-06-27','retail','DTI','DTI-DEMO-1049','300-401-829-000','UMID','ID-DEMO-1049','verified','good',NULL,4,'2026-04-25','2026-04-23'),
('V-1050',150,'Mang Paolo''s Beauty Corner','Joy R. Abad','1975-10-18','retail','DTI','DTI-DEMO-1050','300-563-348-000','Passport','ID-DEMO-1050','verified','good',NULL,4,'2026-06-30','2026-06-28'),
('V-1051',151,'Sabang Bakeshop','Rosa R. Ocampo','1993-11-02','food','DTI','DTI-DEMO-1051','300-675-405-000','UMID','ID-DEMO-1051','verified','good',NULL,4,'2026-09-13','2026-09-11'),
('V-1052',152,'Bag Shop ni Nanay','Rhea R. Castillo','1995-04-01','retail','DTI','DTI-DEMO-1052','300-974-919-000','Passport','ID-DEMO-1052','verified','good',NULL,4,'2026-10-14','2026-10-12'),
('V-1053',153,'Carmen''s Siomai Station','Dante S. Mendoza','1994-04-12','food','DTI','DTI-DEMO-1053','300-507-226-000','UMID','ID-DEMO-1053','verified','good',NULL,4,'2026-02-09','2026-02-07'),
('V-1054',154,'Abella Tapsilog Stall','Juan N. Cruz','1971-08-21','food','DTI','DTI-DEMO-1054','300-597-449-000','PRC ID','ID-DEMO-1054','verified','good',NULL,4,'2026-09-30','2026-09-28'),
('V-1055',155,'Balatas Halo-Halo Spot','Ariel S. Soriano','1970-02-01','food','DTI','DTI-DEMO-1055','300-162-559-000','UMID','ID-DEMO-1055','verified','good',NULL,4,'2026-08-18','2026-08-16'),
('V-1056',156,'Mila''s Kakanin Stop','Ramon D. Navarro','1984-03-01','food','SEC','SEC-DEMO-1056','300-204-811-000','Passport','ID-DEMO-1056','verified','good',NULL,4,'2026-07-28','2026-07-26'),
('V-1057',157,'Liboton Gadget Repair','Leo M. Valdez','1976-12-27','retail','DTI','DTI-DEMO-1057','300-134-668-000','PRC ID','ID-DEMO-1057','verified','good',NULL,4,'2026-07-11','2026-07-09'),
('V-1058',158,'Santa Cruz Bicol Express Corner','Ariel T. Padilla','1972-06-27','food','DTI','DTI-DEMO-1058','300-720-352-000','PhilSys National ID','ID-DEMO-1058','verified','good',NULL,4,'2026-03-02','2026-02-28'),
('V-1059',159,'Lutong Bahay Station','Joy S. Rivera','2001-08-20','food','DTI','DTI-DEMO-1059','300-796-563-000','PRC ID','ID-DEMO-1059','verified','good',NULL,4,'2026-07-27','2026-07-25'),
('V-1060',160,'Dinaga Watch Repair','Edwin V. Torres','1962-06-14','retail','DTI','DTI-DEMO-1060','300-912-155-000','PhilSys National ID','ID-DEMO-1060','verified','good',NULL,4,'2026-09-20','2026-09-18'),
('V-1061',161,'Balatas Bicol Express Corner','Bea D. Cruz','1966-10-28','food','SEC','SEC-DEMO-1061','300-953-675-000','PhilSys National ID','ID-DEMO-1061','verified','good',NULL,4,'2026-03-17','2026-03-15'),
('V-1062',162,'Peñafrancia Bakeshop','Pedro R. Valdez','1965-02-15','food','CDA','CDA-DEMO-1062','300-751-250-000','PhilSys National ID','ID-DEMO-1062','verified','good',NULL,4,'2026-08-23','2026-08-21'),
('V-1063',163,'Ate Maria''s Lechon Manok','Joan G. Bautista','1991-07-03','food','DTI','DTI-DEMO-1063','300-786-194-000','Driver''s license','ID-DEMO-1063','verified','good',NULL,4,'2026-06-21','2026-06-19'),
('V-1064',164,'Kuya Arnel''s Laundry Drop-off','Mark F. Garcia','1971-04-18','services','DTI','DTI-DEMO-1064','300-762-582-000','Driver''s license','ID-DEMO-1064','verified','good',NULL,4,'2026-05-21','2026-05-19'),
('V-1065',165,'Phone Accessories Corner','Mark L. Villanueva','1992-11-02','retail','CDA','CDA-DEMO-1065','300-908-830-000','PhilSys National ID','ID-DEMO-1065','verified','good',NULL,4,'2026-08-15','2026-08-13'),
('V-1066',166,'Tapsilog Stall Hub','Jose M. Cruz','1989-02-07','food','DTI','DTI-DEMO-1066','300-128-741-000','Driver''s license','ID-DEMO-1066','verified','good',NULL,4,'2026-06-09','2026-06-07'),
('V-1067',167,'Pili Treats Station','Dante V. Belen','1989-01-21','food','DTI','DTI-DEMO-1067','300-668-749-000','PRC ID','ID-DEMO-1067','verified','good',NULL,4,'2026-09-11','2026-09-09'),
('V-1068',168,'Mang Leo''s Toy Box','Jun R. Morales','1969-12-21','retail','SEC','SEC-DEMO-1068','300-532-330-000','Passport','ID-DEMO-1068','verified','good',NULL,4,'2026-02-10','2026-02-08'),
('V-1069',169,'Pancit House Hub','Liza M. Lim','1973-05-25','food','DTI','DTI-DEMO-1069','300-305-191-000','UMID','ID-DEMO-1069','verified','good',NULL,4,'2026-09-16','2026-09-14'),
('V-1070',170,'Sari-Sari Store Station','Joan N. Tan','1997-02-28','retail','DTI','DTI-DEMO-1070','300-280-325-000','Passport','ID-DEMO-1070','verified','good',NULL,4,'2026-02-17','2026-02-15'),
('V-1071',171,'Santa Cruz Milk Tea Hub','Edwin R. Cruz','1995-09-14','food','SEC','SEC-DEMO-1071','300-802-386-000','PhilSys National ID','ID-DEMO-1071','verified','good',NULL,4,'2026-02-25','2026-02-23'),
('V-1072',172,'Cararayan Tapsilog Stall','Trisha V. Torres','1979-08-17','food','SEC','SEC-DEMO-1072','300-923-372-000','UMID','ID-DEMO-1072','verified','good',NULL,4,'2026-03-11','2026-03-09'),
('V-1073',173,'Aling Nina''s Turon Express','Joy E. Abad','1963-01-16','food','DTI','DTI-DEMO-1073','300-886-152-000','Passport','ID-DEMO-1073','verified','good',NULL,4,'2026-02-17','2026-02-15'),
('V-1074',174,'Toy Box Naga','Bea D. Dizon','1988-12-13','retail','SEC','SEC-DEMO-1074','300-464-185-000','PhilSys National ID','ID-DEMO-1074','verified','good',NULL,4,'2026-07-10','2026-07-08'),
('V-1075',175,'Lerma Barbershop','Liza T. Padilla','1967-07-16','services','DTI','DTI-DEMO-1075','300-145-183-000','Passport','ID-DEMO-1075','verified','good',NULL,4,'2026-10-10','2026-10-08'),
('V-1076',176,'Pacol Lechon Manok','Paolo F. Tan','1999-12-20','food','DTI','DTI-DEMO-1076','300-603-162-000','Passport','ID-DEMO-1076','verified','good',NULL,4,'2026-04-09','2026-04-07'),
('V-1077',177,'Pasalubong Center Plus','Ariel V. Flores','1963-11-13','retail','DTI','DTI-DEMO-1077','300-421-157-000','UMID','ID-DEMO-1077','verified','good',NULL,4,'2026-05-20','2026-05-18'),
('V-1078',178,'Lutong Bahay Express','Grace T. Bautista','1972-07-09','food','DTI','DTI-DEMO-1078','300-931-274-000','PRC ID','ID-DEMO-1078','verified','good',NULL,4,'2026-03-19','2026-03-17'),
('V-1079',179,'Mang Mila''s Beauty Corner','Ramon A. Ocampo','2000-11-23','retail','DTI','DTI-DEMO-1079','300-655-633-000','PRC ID','ID-DEMO-1079','verified','good',NULL,4,'2026-11-06','2026-11-04'),
('V-1080',180,'Bakeshop Express','Joy R. Mendoza','1999-06-24','food','DTI','DTI-DEMO-1080','300-923-243-000','UMID','ID-DEMO-1080','verified','good',NULL,4,'2026-09-29','2026-09-27');
INSERT INTO permits (vendor_id, permit_type, permit_no, valid_from, expires_on, status, checklist, reviewed_by, reviewed_at, reject_reason, uploaded_at, line_of_business, address_on_permit, issuer, event_name, amendment_note, review_note) VALUES
('V-1001','new','NC-BP-DEMO-2026-01001','2026-03-01','2027-02-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-03-20 14:30:00',NULL,'2026-03-18 12:30:00','Food service','Unit K-03, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1002','new','NC-BP-DEMO-2026-01002','2026-09-29','2027-09-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-10-16 16:30:00',NULL,'2026-10-14 14:30:00','Food service','Unit S-14, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1003','new','NC-BP-DEMO-2026-01003','2026-03-01','2027-02-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-03-18 17:30:00',NULL,'2026-03-15 15:30:00','Retail trade','Unit S-15, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1004','new','NC-BP-DEMO-2027-01004','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 13:30:00',NULL,'2026-12-06 11:30:00','Food service','Unit 101, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1005','new','NC-BP-DEMO-2027-01005','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-05 12:45:00','Retail trade','Unit K-05, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1006','new','NC-BP-DEMO-2027-01006','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 15:15:00',NULL,'2026-12-08 13:15:00','Food service','Unit S-15, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1007','new','NC-BP-DEMO-2027-01007','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-06 14:45:00','Food service','Unit 202, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1008','new','NC-BP-DEMO-2027-01008','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 17:45:00',NULL,'2026-12-06 15:45:00','Retail trade','Unit 101, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1009','new','NC-BP-DEMO-2026-01009','2026-01-29','2027-01-28','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-02-16 08:45:00',NULL,'2026-02-15 08:45:00','Retail trade','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1010','new','NC-BP-DEMO-2027-01010','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:00:00',NULL,'2026-12-07 14:00:00','Personal and business services','Unit 105, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1011','new','NC-BP-DEMO-2027-01011','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 10:00:00',NULL,'2026-12-08 08:00:00','Food service','Unit K-05, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1012','new','NC-BP-DEMO-2026-01012','2026-04-29','2027-04-28','pending_review',NULL,NULL,NULL,NULL,'2026-12-08 17:30:00','Retail trade','Unit 104, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1013','new','NC-BP-DEMO-2027-01013','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 14:30:00',NULL,'2026-12-08 12:30:00','Retail trade','Unit S-12, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1014','new','NC-BP-DEMO-2027-01014','2027-01-01','2027-12-31','rejected','{"type": true, "issuer": true, "business": true, "place": false, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 20:15:00','business_mismatch','2026-12-08 17:15:00','Food service','Unit K-01, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,'Address on the permit is not this property.'),
('V-1015','new','NC-BP-DEMO-2027-01015','2027-01-01','2027-12-31','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-12-09 20:00:00','blurry_dark','2026-12-08 17:00:00','Retail trade','Unit 101, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,'Permit number and seal cannot be read.'),
('V-1016','new','NC-BP-DEMO-2025-01016','2025-12-07','2026-12-06','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2025-12-22 19:15:00',NULL,'2025-12-20 17:15:00','Retail trade','Unit S-12, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1017','new','NC-BP-DEMO-2027-01017','2027-01-01','2027-12-31','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-12-09 12:30:00',NULL,'2026-12-08 12:30:00','Food service','Unit 201, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1018','new','NC-BP-DEMO-2027-01018','2027-01-01','2027-12-31','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-12-09 19:15:00','name_mismatch','2026-12-08 16:15:00','Food service','Unit 102, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,'Owner on the permit does not match the verified ID.'),
('V-1019','new','NC-BP-DEMO-2027-01019','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:15:00',NULL,'2026-12-07 14:15:00','Personal and business services','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1020','new','NC-BP-DEMO-2026-01020','2026-05-29','2027-05-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-06-02 16:45:00',NULL,'2026-05-30 14:45:00','Personal and business services','Unit 105, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1021','renewal','NC-BP-DEMO-2026-01021-R','2026-06-29','2027-06-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-07-04 12:00:00',NULL,'2026-07-03 10:00:00','Retail trade','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1022','renewal','NC-BP-DEMO-2025-01022-R','2025-11-14','2026-11-13','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2025-11-25 19:30:00',NULL,'2025-11-22 17:30:00','Retail trade','Unit 105, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1023','renewal','NC-BP-DEMO-2027-01023-R','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-04 11:15:00','Food service','Unit 103, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1024','renewal','NC-BP-DEMO-2026-01024-R','2026-01-09','2027-01-08','expiring','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-01-28 16:15:00',NULL,'2026-01-27 14:15:00','Food service','Unit 108, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1025','renewal','NC-BP-DEMO-2027-01025-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 11:30:00',NULL,'2026-12-08 09:30:00','Food service','Unit 201, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1026','renewal','NC-BP-DEMO-2025-01026-R','2025-12-15','2026-12-14','expiring','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2025-12-29 12:00:00',NULL,'2025-12-27 10:00:00','Retail trade','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1027','renewal','NC-BP-DEMO-2026-01027-R','2026-01-07','2027-01-06','expiring','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-01-16 17:30:00',NULL,'2026-01-13 15:30:00','Retail trade','Unit 104, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1028','renewal','NC-BP-DEMO-2027-01028-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 19:15:00',NULL,'2026-12-08 17:15:00','Retail trade','Unit S-15, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1029','renewal','NC-BP-DEMO-2027-01029-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 17:15:00',NULL,'2026-12-08 15:15:00','Food service','Unit K-01, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1030','renewal','NC-BP-DEMO-2026-01030-R','2026-11-29','2027-11-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 18:30:00',NULL,'2026-12-07 16:30:00','Retail trade','Unit 107, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1031','renewal','NC-BP-DEMO-2027-01031-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 17:15:00',NULL,'2026-12-08 15:15:00','Retail trade','Unit 201, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1032','renewal','NC-BP-DEMO-2027-01032-R','2027-01-01','2027-12-31','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-12-09 19:15:00','expired','2026-12-08 16:15:00','Food service','Unit K-02, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,'The uploaded file is last year''s permit, not the renewal.'),
('V-1033','renewal','NC-BP-DEMO-2027-01033-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:45:00',NULL,'2026-12-06 14:45:00','Retail trade','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1034','renewal','NC-BP-DEMO-2025-01034-R','2025-12-17','2026-12-16','expiring','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2025-12-30 19:30:00',NULL,'2025-12-28 17:30:00','Personal and business services','Unit 105, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1035','renewal','NC-BP-DEMO-2025-01035-R','2025-11-04','2026-11-03','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2025-11-19 16:45:00',NULL,'2025-11-17 14:45:00','Retail trade','Unit 108, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1036','renewal','NC-BP-DEMO-2027-01036-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:15:00',NULL,'2026-12-07 14:15:00','Retail trade','Unit K-02, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1037','renewal','NC-BP-DEMO-2027-01037-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 17:45:00',NULL,'2026-12-06 15:45:00','Food service','Unit K-02, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1038','renewal','NC-BP-DEMO-2026-01038-R','2026-03-01','2027-02-28','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-03-03 12:45:00','cut_off','2026-03-02 09:45:00','Retail trade','Unit S-12, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,'Expiration date at the bottom is cut off.'),
('V-1039','renewal','NC-BP-DEMO-2027-01039-R','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 10:00:00',NULL,'2026-12-07 08:00:00','Retail trade','Unit 105, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1040','renewal','NC-BP-DEMO-2027-01040-R','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-07 11:15:00','Retail trade','Unit 108, [Property name], Naga City','City Government of Naga · BPLO',NULL,NULL,NULL),
('V-1041','special','NC-SP-DEMO-2026-01041','2026-09-05','2026-09-20','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-09-20 16:00:00',NULL,'2026-09-19 14:00:00','Food service','Peñafrancia Festival Bazaar 2026 grounds, Naga City','City Government of Naga · BPLO','Peñafrancia Festival Bazaar 2026',NULL,NULL),
('V-1042','special','NC-SP-DEMO-2026-01042','2026-09-05','2026-09-20','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-09-21 18:00:00',NULL,'2026-09-19 16:00:00','Retail trade','Peñafrancia Festival Bazaar 2026 grounds, Naga City','City Government of Naga · BPLO','Peñafrancia Festival Bazaar 2026',NULL,NULL),
('V-1043','special','NC-SP-DEMO-2027-01043','2027-03-06','2027-05-30','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 14:00:00',NULL,'2026-12-07 12:00:00','Personal and business services','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,NULL),
('V-1044','special','NC-SP-DEMO-2027-01044','2027-03-22','2027-03-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 11:45:00',NULL,'2026-12-07 09:45:00','Personal and business services','Holy Week Food Fair 2027 grounds, Naga City','City Government of Naga · BPLO','Holy Week Food Fair 2027',NULL,NULL),
('V-1045','special','NC-SP-DEMO-2027-01045','2027-03-06','2027-05-30','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 12:30:00',NULL,'2026-12-08 10:30:00','Retail trade','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,NULL),
('V-1046','special','NC-SP-DEMO-2027-01046','2027-03-06','2027-05-30','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:15:00',NULL,'2026-12-07 14:15:00','Retail trade','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,NULL),
('V-1047','special','NC-SP-DEMO-2026-01047','2026-06-01','2026-06-30','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-06-05 11:15:00',NULL,'2026-06-04 09:15:00','Retail trade','Back-to-School Fair 2026 grounds, Naga City','City Government of Naga · BPLO','Back-to-School Fair 2026',NULL,NULL),
('V-1048','special','NC-SP-DEMO-2026-01048','2026-06-01','2026-06-30','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-06-05 16:30:00',NULL,'2026-06-03 14:30:00','Retail trade','Back-to-School Fair 2026 grounds, Naga City','City Government of Naga · BPLO','Back-to-School Fair 2026',NULL,NULL),
('V-1049','special','NC-SP-DEMO-2027-01049','2027-03-06','2027-05-30','pending_review',NULL,NULL,NULL,NULL,'2026-12-04 13:15:00','Retail trade','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,NULL),
('V-1050','special','NC-SP-DEMO-2027-01050','2027-02-07','2027-02-15','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-12-09 20:15:00','wrong_document','2026-12-08 17:15:00','Retail trade','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,'This is a barangay clearance, not a special permit.'),
('V-1051','special','NC-SP-DEMO-2027-01051','2027-03-06','2027-05-30','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-12-09 19:30:00','number_mismatch','2026-12-08 16:30:00','Food service','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,'Permit number typed does not match the document.'),
('V-1052','special','NC-SP-DEMO-2027-01052','2027-03-22','2027-03-28','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-12-10 08:00:00',NULL,'2026-12-09 08:00:00','Retail trade','Holy Week Food Fair 2027 grounds, Naga City','City Government of Naga · BPLO','Holy Week Food Fair 2027',NULL,NULL),
('V-1053','special','NC-SP-DEMO-2027-01053','2027-02-07','2027-02-15','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 18:00:00',NULL,'2026-12-07 16:00:00','Food service','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,NULL),
('V-1054','special','NC-SP-DEMO-2026-01054','2026-09-05','2026-09-20','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-09-09 11:30:00',NULL,'2026-09-08 09:30:00','Food service','Peñafrancia Festival Bazaar 2026 grounds, Naga City','City Government of Naga · BPLO','Peñafrancia Festival Bazaar 2026',NULL,NULL),
('V-1055','special','NC-SP-DEMO-2027-01055','2027-02-07','2027-02-15','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 10:45:00',NULL,'2026-12-09 08:45:00','Food service','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,NULL),
('V-1056','special','NC-SP-DEMO-2026-01056','2026-06-01','2026-06-30','expired','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-06-06 16:00:00',NULL,'2026-06-03 14:00:00','Food service','Back-to-School Fair 2026 grounds, Naga City','City Government of Naga · BPLO','Back-to-School Fair 2026',NULL,NULL),
('V-1057','special','NC-SP-DEMO-2027-01057','2027-02-07','2027-02-15','pending_review',NULL,NULL,NULL,NULL,'2026-12-06 15:30:00','Retail trade','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,NULL),
('V-1058','special','NC-SP-DEMO-2027-01058','2027-03-06','2027-05-30','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 19:30:00',NULL,'2026-12-06 17:30:00','Food service','Summer Weekend Market 2027 grounds, Naga City','City Government of Naga · BPLO','Summer Weekend Market 2027',NULL,NULL),
('V-1059','special','NC-SP-DEMO-2027-01059','2027-02-07','2027-02-15','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 16:30:00',NULL,'2026-12-08 14:30:00','Food service','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,NULL),
('V-1060','special','NC-SP-DEMO-2027-01060','2027-02-07','2027-02-15','pending_review',NULL,NULL,NULL,NULL,'2026-12-07 12:45:00','Retail trade','Valentine Flower Market 2027 grounds, Naga City','City Government of Naga · BPLO','Valentine Flower Market 2027',NULL,NULL),
('V-1061','amended','NC-BP-DEMO-2027-01061-A','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-09 08:45:00','Food service','Unit 102, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Added line of business: Retail trade',NULL),
('V-1062','amended','NC-BP-DEMO-2027-01062-A','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-07 16:15:00','Food service','Unit S-11, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Pedro R. Valdez',NULL),
('V-1063','amended','NC-BP-DEMO-2027-01063-A','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-06 16:00:00','Food service','Unit 101, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Joan G. Bautista',NULL),
('V-1064','amended','NC-BP-DEMO-2027-01064-A','2027-01-01','2027-12-31','rejected','{"type": true, "issuer": true, "business": true, "place": false, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 13:30:00','business_mismatch','2026-12-08 10:30:00','Personal and business services','Unit K-03, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Mark F. Garcia','New business name is not yet on the DTI certificate. Upload the amended DTI first.'),
('V-1065','amended','NC-BP-DEMO-2027-01065-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 15:30:00',NULL,'2026-12-07 13:30:00','Retail trade','Unit 201, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Liboton Flower Stall" to "Phone Accessories Corner"',NULL),
('V-1066','amended','NC-BP-DEMO-2027-01066-A','2027-01-01','2027-12-31','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-12-09 16:15:00',NULL,'2026-12-08 16:15:00','Food service','Unit 101, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit 101, [Property name], Naga City',NULL),
('V-1067','amended','NC-BP-DEMO-2027-01067-A','2027-01-01','2027-12-31','pending_review',NULL,NULL,NULL,NULL,'2026-12-07 15:00:00','Food service','Unit 107, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Bakeshop Hub" to "Pili Treats Station"',NULL),
('V-1068','amended','NC-BP-DEMO-2027-01068-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 17:30:00',NULL,'2026-12-08 15:30:00','Retail trade','Unit 201, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit 201, [Property name], Naga City',NULL),
('V-1069','amended','NC-BP-DEMO-2027-01069-A','2027-01-01','2027-12-31','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-12-09 15:30:00',NULL,'2026-12-08 15:30:00','Food service','Unit K-04, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Liza M. Lim',NULL),
('V-1070','amended','NC-BP-DEMO-2026-01070-A','2026-05-29','2027-05-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-06-09 14:00:00',NULL,'2026-06-06 12:00:00','Retail trade','Unit 106, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit 106, [Property name], Naga City',NULL),
('V-1071','amended','NC-BP-DEMO-2026-01071-A','2026-01-29','2027-01-28','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-02-06 15:30:00','edited','2026-02-05 12:30:00','Food service','Unit 103, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Edwin R. Cruz','The business name area appears edited.'),
('V-1072','amended','NC-BP-DEMO-2027-01072-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 18:00:00',NULL,'2026-12-08 16:00:00','Food service','Unit S-13, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit S-13, [Property name], Naga City',NULL),
('V-1073','amended','NC-BP-DEMO-2027-01073-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 13:00:00',NULL,'2026-12-07 11:00:00','Food service','Unit S-14, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit S-14, [Property name], Naga City',NULL),
('V-1074','amended','NC-BP-DEMO-2027-01074-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-10 10:15:00',NULL,'2026-12-09 08:15:00','Retail trade','Unit 202, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Mang Jose''s Bag Shop" to "Toy Box Naga"',NULL),
('V-1075','amended','NC-BP-DEMO-2027-01075-A','2027-01-01','2027-12-31','city_verification','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": null, "unique": true}',4,'2026-12-09 15:45:00',NULL,'2026-12-08 15:45:00','Personal and business services','Unit 106, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Tailoring Hub" to "Lerma Barbershop"',NULL),
('V-1076','amended','NC-BP-DEMO-2026-01076-A','2026-08-29','2027-08-28','rejected','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": false, "unique": true}',4,'2026-09-16 12:15:00','other_doc','2026-09-15 09:15:00','Food service','Unit 103, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Barbecue Grill Plus" to "Pacol Lechon Manok"','Amendment date is after the upload date. Please check the document.'),
('V-1077','amended','NC-BP-DEMO-2027-01077-A','2027-01-01','2027-12-31','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 15:45:00',NULL,'2026-12-08 13:45:00','Retail trade','Unit K-01, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Added line of business: Personal and business services',NULL),
('V-1078','amended','NC-BP-DEMO-2026-01078-A','2026-01-29','2027-01-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-02-08 12:15:00',NULL,'2026-02-07 10:15:00','Food service','Unit K-03, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of owner after transfer of business to Grace T. Bautista',NULL),
('V-1079','amended','NC-BP-DEMO-2026-01079-A','2026-11-29','2027-11-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-12-09 18:00:00',NULL,'2026-12-08 16:00:00','Retail trade','Unit 102, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of address to Unit 102, [Property name], Naga City',NULL),
('V-1080','amended','NC-BP-DEMO-2026-01080-A','2026-07-29','2027-07-28','approved','{"type": true, "issuer": true, "business": true, "place": true, "line": true, "valid": true, "authentic": true, "unique": true}',4,'2026-08-17 16:00:00',NULL,'2026-08-16 14:00:00','Food service','Unit S-11, [Property name], Naga City','City Government of Naga · BPLO',NULL,'Change of business name from "Kape Corner Express" to "Bakeshop Express"',NULL);

COMMIT;

-- Live day counts: never store "days late" or "days ago". Compute them at read time.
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

-- Holds that should be released now (run by the job every few minutes):
CREATE VIEW v_holds_to_release AS
SELECT r.* FROM reservations r
WHERE r.status = 'holding' AND r.hold_until <= now();
-- Release: UPDATE reservations SET status='lapsed', closed_at=now() WHERE id IN (SELECT id FROM v_holds_to_release);
--          UPDATE units SET status='available' WHERE code IN (SELECT unit_code FROM reservations WHERE status='lapsed' AND closed_at >= now() - interval '1 minute');

-- Live permit status (never trust a stored "expiring" flag; compute it):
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

-- Quick checks for the demo:
-- Vendor balances:
--   SELECT v.id, v.business_name,
--     COALESCE((SELECT SUM(amount) FROM charges c WHERE c.vendor_id=v.id),0)
--   - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.vendor_id=v.id),0) AS balance
--   FROM vendors v ORDER BY v.id;
-- Active violation count (last 12 months):
--   SELECT vendor_id, COUNT(*) FROM violations
--   WHERE status='active' AND recorded_at > DATE '2026-12-10' - INTERVAL '12 months'
--   GROUP BY vendor_id ORDER BY 2 DESC;

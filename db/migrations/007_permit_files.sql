-- M5: permits (03 5.1 to 5.5, 5.11, 5.12, 10.9, 10.12).

-- The permit upload (screen H) keeps the file and the names typed "as printed on the permit"; the seed has no columns
-- for them. Seeded permits have no file.
ALTER TABLE permits ADD COLUMN IF NOT EXISTS file_key           TEXT REFERENCES stored_files(key);
ALTER TABLE permits ADD COLUMN IF NOT EXISTS file_name          TEXT;
ALTER TABLE permits ADD COLUMN IF NOT EXISTS business_on_permit TEXT;
ALTER TABLE permits ADD COLUMN IF NOT EXISTS owner_on_permit    TEXT;

-- Three rejected permits in a row flag the vendor for an in-person check at the office (03 10.9). Cleared when a
-- permit is approved.
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS in_person_check_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS permits_vendor_idx ON permits (vendor_id, uploaded_at);

-- v_permit_status was created with p.*, which Postgres expands once; recreate it (same definition) so it carries the
-- new columns.
DROP VIEW IF EXISTS v_permit_status;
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
